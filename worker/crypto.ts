import type { StaffRole } from '../src/types/invora';

const encoder = new TextEncoder();

export async function sha256Hex(value: string): Promise<string> {
  const bytes = encoder.encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

const PBKDF2_ITERATIONS = 100000;

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derived))}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<{ ok: boolean; needsRehash: boolean }> {
  if (!storedHash) return { ok: false, needsRehash: false };
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return { ok: false, needsRehash: false };
    const iterations = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(iterations) || iterations < 10000 || iterations > 500000) {
      return { ok: false, needsRehash: false };
    }
    const salt = hexToBytes(parts[2]);
    const expectedHex = parts[3];
    const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const derived = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    const derivedHex = bytesToHex(new Uint8Array(derived));
    return { ok: timingSafeEqual(derivedHex, expectedHex), needsRehash: iterations < PBKDF2_ITERATIONS };
  }
  // Legacy unsalted SHA-256 fallback (auto-upgraded to PBKDF2 upon successful login)
  const legacyHash = await sha256Hex(password);
  const ok = timingSafeEqual(legacyHash, storedHash);
  return { ok, needsRehash: ok };
}

export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) {
    let diff = aBytes.length ^ bBytes.length;
    for (let i = 0; i < aBytes.length; i += 1) {
      diff |= aBytes[i] ^ (bBytes[i % Math.max(1, bBytes.length)] ?? 0);
    }
    return diff === 0;
  }
  let diff = 0;
  for (let i = 0; i < aBytes.length; i += 1) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

const DEV_ONLY_SESSION_SECRET = 'invora-local-dev-only-session-secret-do-not-use-in-prod';

export function isStrongPassword(password: string): boolean {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return undefined;
}

async function getHmacKey(secret: string | undefined, allowDevFallback: boolean): Promise<CryptoKey> {
  const effective = (secret ?? '').trim();
  if (!effective) {
    if (!allowDevFallback) {
      throw new Error('SESSION_SECRET wajib dikonfigurasi di Cloudflare Secrets untuk production.');
    }
    return crypto.subtle.importKey(
      'raw',
      encoder.encode(DEV_ONLY_SESSION_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign', 'verify']
    );
  }
  return crypto.subtle.importKey('raw', encoder.encode(effective), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

function toBase64Url(bytes: Uint8Array): string {
  let str = '';
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export interface SessionUser {
  nik: string;
  name: string;
  role: StaffRole;
  ver?: number;
}

export async function createSessionToken(
  user: SessionUser,
  secret?: string,
  allowDevFallback = false
): Promise<string> {
  const payload = JSON.stringify({
    nik: user.nik,
    name: user.name,
    role: user.role,
    ver: user.ver ?? 1,
    iat: Date.now(),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });
  const payloadB64 = toBase64Url(encoder.encode(payload));
  const key = await getHmacKey(secret, allowDevFallback);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(sig));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string | undefined,
  secret?: string,
  allowDevFallback = false
): Promise<SessionUser | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  try {
    const key = await getHmacKey(secret, allowDevFallback);
    const sigBytes = fromBase64Url(sigB64);
    const ok = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(payloadB64));
    if (!ok) return null;
    const json = new TextDecoder().decode(fromBase64Url(payloadB64));
    const parsed = JSON.parse(json) as SessionUser & { exp: number };
    if (
      parsed.exp < Date.now() ||
      !parsed.nik ||
      !['operator', 'admin', 'pengawas'].includes(parsed.role)
    ) {
      return null;
    }
    return { nik: parsed.nik, name: parsed.name, role: parsed.role, ver: parsed.ver ?? 1 };
  } catch {
    return null;
  }
}
