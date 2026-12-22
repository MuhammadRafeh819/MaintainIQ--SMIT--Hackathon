import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { api } from '../../lib/api.js';
import { pluralize } from '../../lib/constants.js';
import { usePublicSettings } from '../../lib/useSettings.js';
import { publicAssetUrl, useQrDataUrl } from '../../components/shared/QrCard.jsx';
import { Segmented } from '../../components/ui/segmented.jsx';

function Label({ asset, orgName, large, dense }) {
  const qr = useQrDataUrl(publicAssetUrl(asset.publicId), 320);
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 rounded-lg border border-dashed border-gray-300 bg-white ${large ? 'p-8' : dense ? 'p-3' : 'p-4'}`}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-bold tracking-[2px] text-brand-700 uppercase">
          {orgName}
        </p>
        <p
          className={`mt-1 leading-snug font-bold break-words ${large ? 'text-3xl' : dense ? 'text-base' : 'text-lg'}`}
        >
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
      <div className="shrink-0 text-center">
        {qr && (
          // QR must stay perfectly square or scanners struggle. Fixed
          // h+w distorted at 12/page: preflight max-width:100% squeezed
          // the width while h-28 held the height. Width + aspect-square
          // + h-auto scales both sides together; object-contain is a
          // second guard. (LabelsPage renders its own QR img, so this
          // is fixable here without touching QrCard.jsx.)
          <img
            src={qr}
            alt={`QR for ${asset.code}`}
            className={`mx-auto aspect-square h-auto max-w-full object-contain ${
              large ? 'w-48' : dense ? 'w-20 sm:w-24' : 'w-28'
            }`}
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
  const org = usePublicSettings();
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
          <Segmented
            ariaLabel="Labels per page"
            value={perPage}
            onChange={setPerPage}
            options={[
              { value: 6, label: '6 / A4' },
              { value: 12, label: '12 / A4' },
              { value: 1, label: 'Single large' },
            ]}
          />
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
        {Math.max(1, Math.ceil(assets.length / perPage))} ·{' '}
        {pluralize(assets.length, 'label')}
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
              dense={perPage === 12}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
