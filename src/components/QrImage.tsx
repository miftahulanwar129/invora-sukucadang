import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrImageProps {
  value: string;
  size?: number;
  color?: string;
  className?: string;
}

export const QrImage: React.FC<QrImageProps> = ({ value, size = 148, color = '#0B5E3B', className = '' }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const qrColor = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#0B5E3B';

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      color: {
        dark: qrColor,
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size, qrColor]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size, color: qrColor, borderColor: qrColor }}
        className={`flex items-center justify-center rounded-2xl border bg-white text-xs font-bold ${className}`}
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR Code ${value}`}
      width={size}
      height={size}
      style={{ borderColor: qrColor }}
      className={`rounded-2xl border-[1.5px] bg-white p-1.5 ${className}`}
    />
  );
};
