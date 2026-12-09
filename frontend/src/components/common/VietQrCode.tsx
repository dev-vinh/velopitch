import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface VietQrCodeProps {
  payload?: string | null;
  codeLabel: string;
  caption?: string;
}

export function VietQrCode({
  payload,
  codeLabel,
  caption = 'PayOS · VeloPitch Escrow',
}: Readonly<VietQrCodeProps>) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!payload) {
      setDataUrl(null);
      setError(false);
      return;
    }
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) {
          setDataUrl(url);
          setError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDataUrl(null);
          setError(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [payload]);

  const placeholderText = error ? 'Không thể tạo hình mã QR.' : 'Đang tạo mã VietQR...';

  return (
    <div className="w-56 rounded-xl border-2 border-slate-200 bg-white p-3 flex flex-col items-center gap-2 shadow-inner">
      <div className="w-full flex items-center justify-between text-[10px] font-bold">
        <span className="text-emerald-700 tracking-wide">VietQR</span>
        <span className="text-slate-400 font-mono truncate max-w-[130px]">{codeLabel}</span>
      </div>
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`Mã VietQR ${codeLabel}`}
          className="w-44 h-44 rounded-md object-contain"
        />
      ) : (
        <div className="w-44 h-44 rounded-md bg-slate-50 border border-slate-200 flex items-center justify-center text-xs text-slate-500 text-center px-3">
          {placeholderText}
        </div>
      )}
      <span className="text-[11px] font-bold text-emerald-700">{caption}</span>
    </div>
  );
}
