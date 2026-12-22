import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { api } from '../../lib/api.js';
import { publicAssetUrl, useQrDataUrl } from '../../components/shared/QrCard.jsx';

function Label({ asset, orgName, large }) {
  const qr = useQrDataUrl(publicAssetUrl(asset.publicId), 320);
  return (
    <div
      className={`grid grid-cols-[1fr_auto] gap-4 rounded-lg border border-dashed border-gray-300 bg-white ${large ? 'p-8' : 'p-4'}`}
    >
      <div>
        <p className="text-[11px] font-bold tracking-[2px] text-brand-700 uppercase">
          {orgName}
        </p>
        <p className={`mt-1 leading-snug font-bold ${large ? 'text-3xl' : 'text-lg'}`}>
          {asset.name}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Code:{' '}
          <span className="font-mono font-semibold text-ink">{asset.code}</span>
          <br />
          Location: {asset.location}
          <br />
          Category: {asset.category}
        </p>
      </div>
      <div className="text-center">
        {qr && (
          <img
            src={qr}
            alt={`QR for ${asset.code}`}
            className={large ? 'h-48 w-48' : 'h-28 w-28'}
          />
        )}
        <p className="mt-1 text-[11px] font-medium text-muted">
          Scan to report an issue
        </p>
      </div>
    </div>
  );
}

export default function LabelsPage() {
  const [params] = useSearchParams();
  const ids = params.get('ids') || '';
  const [perPage, setPerPage] = useState(6);

  const query = useQuery({
    queryKey: ['asset-labels', ids],
    queryFn: () =>
      api.get(ids ? `/assets?ids=${ids}&limit=100` : '/assets?limit=100'),
  });
  const org = useQuery({
    queryKey: ['settings-public'],
    queryFn: () => api.get('/settings/public'),
  });
  const assets = query.data?.assets || [];
  const orgName = org.data?.organisationName || 'SMIT Campus, Karachi';

  return (
    <div className="mx-auto max-w-5xl px-6 py-8 print:p-0">
      <style>{`@media print { aside, nav { display: none !important; } main { padding-left: 0 !important; } }`}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to="/assets"
          className="flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-brand-700"
        >
          <ArrowLeft size={16} /> Assets
        </Link>
        <div className="flex gap-2">
          {[
            { value: 6, label: '6 per A4 page' },
            { value: 12, label: '12 per A4 page' },
            { value: 1, label: 'Single large label' },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => setPerPage(option.value)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                perPage === option.value
                  ? 'border-brand-700 bg-brand-700 text-white'
                  : 'border-border bg-card hover:border-brand-700'
              }`}
            >
              {option.label}
            </button>
          ))}
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
          >
            <Printer size={16} /> Print / Download PDF
          </button>
        </div>
      </div>

      <h1 className="mt-4 text-2xl font-bold print:hidden">QR Label Print Sheet</h1>
      <p className="mt-1 text-sm text-muted print:hidden">
        Bulk labels — print on A4 sticker paper, cut, stick. Sheet 1 of{' '}
        {Math.max(1, Math.ceil(assets.length / perPage))} · {assets.length}{' '}
        labels
      </p>

      <div className="mt-6 rounded-xl border border-border bg-card p-5 print:border-0 print:p-0">
        <p className="font-semibold">{orgName} — Asset QR Labels</p>
        <p className="mt-1 text-sm text-muted">
          Print, cut along the dashed lines, stick on the asset where people
          can reach it with a phone.
        </p>

        {query.isPending && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-lg bg-surface" />
            ))}
          </div>
        )}
        {query.isSuccess && assets.length === 0 && (
          <p className="mt-8 text-sm text-muted">
            No assets yet. Register an asset first, then print its label.
          </p>
        )}

        <div
          className={`mt-6 grid gap-4 ${
            perPage === 1
              ? 'grid-cols-1'
              : perPage === 12
                ? 'sm:grid-cols-3'
                : 'sm:grid-cols-2'
          }`}
        >
          {(perPage === 1 ? assets.slice(0, 1) : assets).map((asset) => (
            <Label
              key={asset.id}
              asset={asset}
              orgName={orgName}
              large={perPage === 1}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
