import type { Material, Rack, StorLoc } from '../types/invora';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[-_/.,()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1).fill(0);

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j];
    }
  }
  return prev[b.length];
}

function scoreTokenAgainstWord(token: string, word: string): number {
  if (word === token) return 100;
  if (word.startsWith(token)) return 85;
  if (word.includes(token)) return 70;
  if (token.length >= 3 && word.length >= 3) {
    const maxDist = token.length >= 6 ? 2 : 1;
    const dist = levenshtein(token, word);
    if (dist <= maxDist) return 55 - dist * 12;
  }
  return 0;
}

export interface MaterialSearchContext {
  material: Material;
  rackCodes: string[];
  storlocNames: string[];
}

export function scoreMaterialMatch(query: string, ctx: MaterialSearchContext): number {
  const cleanQuery = normalizeText(query);
  if (!cleanQuery) return 1;

  const { material, rackCodes, storlocNames } = ctx;
  const codeNorm = normalizeText(material.code);
  const nameNorm = normalizeText(material.name);
  const aliasesNorm = material.aliases.map(normalizeText);
  const compactQuery = cleanQuery.replace(/\s+/g, '');
  const compactCode = codeNorm.replace(/\s+/g, '');

  // Kecocokan langsung / parsial frasa penuh
  if (compactCode === compactQuery) return 220;
  if (compactCode.includes(compactQuery)) return 170;
  if (nameNorm.includes(cleanQuery)) return 150;
  if (aliasesNorm.some((a) => a.includes(cleanQuery))) return 140;

  const haystackWords = [
    ...codeNorm.split(' '),
    ...nameNorm.split(' '),
    ...aliasesNorm.flatMap((a) => a.split(' ')),
    ...rackCodes.map(normalizeText).flatMap((r) => r.split(' ')),
    ...storlocNames.map(normalizeText).flatMap((s) => s.split(' ')),
  ].filter(Boolean);

  const tokens = cleanQuery.split(' ').filter(Boolean);
  let totalScore = 0;

  for (const token of tokens) {
    let best = 0;
    for (const word of haystackWords) {
      const s = scoreTokenAgainstWord(token, word);
      if (s > best) best = s;
      if (best >= 100) break;
    }
    if (best === 0) return 0;
    totalScore += best;
  }

  return Math.round(totalScore / tokens.length);
}

export function searchMaterialsFuzzy(
  query: string,
  materials: Material[],
  racksByMaterial: Map<string, Rack[]>,
  storlocsById: Map<string, StorLoc>
): Material[] {
  const clean = query.trim();
  if (!clean) return materials;

  const scored: { material: Material; score: number }[] = [];
  for (const m of materials) {
    const racks = racksByMaterial.get(m.id) ?? [];
    const rackCodes = racks.map((r) => r.code);
    const storlocNames = [
      storlocsById.get(m.default_storloc_id)?.name ?? '',
      storlocsById.get(m.default_storloc_id)?.code ?? '',
      ...racks.map((r) => storlocsById.get(r.storloc_id)?.name ?? ''),
    ];
    const score = scoreMaterialMatch(clean, { material: m, rackCodes, storlocNames });
    if (score > 0) {
      scored.push({ material: m, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.material.code.localeCompare(b.material.code));
  return scored.map((s) => s.material);
}
