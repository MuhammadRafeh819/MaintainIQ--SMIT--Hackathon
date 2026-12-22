import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, Printer } from 'lucide-react';

// QR encodes ONLY the public URL — never serials, notes, or user data.
export const publicAssetUrl = (publicId) =>
  `${window.location.origin}/a/${publicId}`;

export function useQrDataUrl(text, size = 320) {
  const [dataUrl, setDataUrl] = useState('');
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(text, { width: size, margin: 1 })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => setDataUrl(''));
    return () => {
      cancelled = true;
    };
  }, [text, size]);
  return dataUrl;
}

export default function QrCard({ asset, compact = false }) {
  const url = publicAssetUrl(asset.publicId);
  const qr = useQrDataUrl(url);
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadQr = () => {
    const link = document.createElement('a');
    link.href = qr;
    link.download = `${asset.code}-qr.png`;
    link.click();
  };

  const printLabel = () => {
    const w = window.open('', '_blank', 'width=600,height=450');
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>Label ${asset.code}</title>
      <style>body{font-family:Inter,Arial,sans-serif;margin:0;padding:16px}
      .label{width:100mm;height:60mm;border:1px solid #ccc;border-radius:8px;padding:5mm 6mm;display:grid;grid-template-columns:1fr auto;gap:4mm;box-sizing:border-box}
      .org{font-size:11px;letter-spacing:2px;color:#0f766e;font-weight:700}
      .name{font-size:18px;font-weight:700;margin:4px 0}
      .meta{font-size:12px;color:#444;line-height:1.7}
      .code{font-family:monospace;font-weight:700}
      img{width:32mm;height:32mm;object-fit:contain}
      .hint{font-size:11px;color:#666;text-align:center}</style></head>
      <body><div class="label"><div>
      <div class="org">MAINTAINIQ</div>
      <div class="name">${asset.name}</div>
      <div class="meta">Code: <span class="code">${asset.code}</span><br>
      Location: ${asset.location}<br>Category: ${asset.category}</div></div>
      <div><img src="${qr}"><div class="hint">Scan to report<br>a problem</div></div>
      </div><script>setTimeout(()=>window.print(),300)</script></body></html>`);
    w.document.close();
  };

  const btn =
    'flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium transition hover:border-brand-700 hover:text-brand-700';

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">QR Code & Public Link</h3>
        <span className="text-xs text-muted">Encodes the public URL only</span>
      </div>

      <div className="mt-4 flex flex-col items-center">
        {qr ? (
          <img src={qr} alt={`QR code for ${asset.code}`} className={`aspect-square object-contain ${compact ? "h-32 w-32" : "h-44 w-44"}`} />
        ) : (
          <div className="flex h-44 w-44 items-center justify-center text-sm text-muted">
            Generating QR…
          </div>
        )}
        <p className="mt-2 font-mono text-sm font-semibold">{asset.code}</p>
      </div>

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-800"
        >
          <ExternalLink size={14} /> Open Public Page
        </a>
        <button onClick={copyLink} className={btn}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy Link'}
        </button>
        <button onClick={downloadQr} className={btn}>
          <Download size={14} /> Download QR
        </button>
        <button onClick={printLabel} className={btn}>
          <Printer size={14} /> Print Label
        </button>
      </div>

      <p className="mt-4 rounded-lg bg-surface px-3 py-2 font-mono text-[11px] break-all text-muted">
        {url}
      </p>
    </div>
  );
}
