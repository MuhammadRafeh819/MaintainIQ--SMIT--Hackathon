import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { api } from '../../lib/api.js';
import { publicAssetUrl, useQrDataUrl } from '../../components/shared/QrCard.jsx';

function Label({ asset }) {
  const qr = useQrDataUrl(publicAssetUrl(asset.publicId), 256);
  return (
    <div className="grid grid-cols-[1fr_auto] gap-4 rounded-lg border border-border bg-white p-4">
      <div>
        <p className="text-[11px] font-bold tracking-[2px] text-brand-700">
          MAINTAINIQ
        </p>
        <p className="mt-1 text-lg leading-snug font-bold">{asset.name}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Code: <span className="font-mono font-semibold text-ink">{asset.code}</span>
          <br />
          Location: {asset.location}
          <br />
          Category: {asset.category}
        </p>
      </div>
      <div className="text-center">
        {qr && <img src={qr} alt={`QR for ${asset.code}`} className="h-28 w-28" />}
        <p className="mt-1 text-[11px] text-muted">
          Scan to report
          <br />a problem
        </p>
      </div>
    </div>
  );
}

export default function LabelsPage() {
  const [params] = useSearchParams();
  const ids = params.get('ids') || '';

  const query = useQuery({
    queryKey: ['asset-labels', ids],
    queryFn: () => api.get(`/assets?ids=${ids}&limit=100`),
    enabled: Boolean(ids),
  });
  const assets = query.data?.assets || [];

  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex items-center justify-between print:hidden">
        <Link
          to="/assets"
          className="flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-brand-700"
        >
          <ArrowLeft size={16} /> Assets
        </Link>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
        >
          <Printer size={16} /> Print Labels
        </button>
      </div>

      <h1 className="mt-4 text-2xl font-bold print:hidden">QR Label Sheet</h1>
      <p className="mt-1 text-sm text-muted print:hidden">
        {assets.length} label{assets.length === 1 ? '' : 's'} — print and stick
        one on each asset.
      </p>

      {query.isPending && <p className="mt-8 text-sm text-muted">Loading…</p>}
      {query.isSuccess && assets.length === 0 && (
        <p className="mt-8 text-sm text-muted">
          No assets selected. Go back and tick assets in the registry.
        </p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {assets.map((asset) => (
          <Label key={asset.id} asset={asset} />
        ))}
      </div>
    </div>
  );
}
