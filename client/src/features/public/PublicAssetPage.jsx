import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CalendarClock, MapPin, TriangleAlert, Wrench } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDate, labelize } from '../../lib/constants.js';
import StatusPill from '../../components/shared/StatusPill.jsx';

// The QR landing page: mobile-first, no login, safe information only.
export default function PublicAssetPage() {
  const { publicId } = useParams();

  const query = useQuery({
    queryKey: ['public-asset', publicId],
    queryFn: () => api.get(`/public/assets/${publicId}`),
    retry: false,
  });

  if (query.isPending) {
    return (
      <div className="mx-auto max-w-md px-5 py-10">
        <div className="h-64 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-5 text-center">
        <TriangleAlert size={40} className="text-warning" />
        <h1 className="mt-4 text-xl font-bold">Asset not found</h1>
        <p className="mt-2 text-sm text-muted">
          This QR code does not match any registered asset. Please check the
          label or contact the facility team.
        </p>
      </div>
    );
  }

  const asset = query.data.asset;
  const retired = asset.status === 'RETIRED';
  const outOfService = asset.status === 'OUT_OF_SERVICE';

  return (
    <div className="mx-auto min-h-screen max-w-md px-5 pt-8 pb-28">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-950 text-white">
          <Wrench size={18} />
        </span>
        <div>
          <p className="leading-tight font-semibold">MaintainIQ</p>
          <p className="text-[11px] tracking-widest text-muted uppercase">
            Asset Page
          </p>
        </div>
      </div>

      {(retired || outOfService) && (
        <div
          className={`mt-6 rounded-xl px-4 py-3 text-sm font-medium ${
            retired ? 'bg-gray-100 text-gray-600' : 'bg-red-50 text-danger'
          }`}
        >
          {retired
            ? 'This asset has been retired and is no longer in service.'
            : 'This asset is currently out of service. Please do not use it.'}
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-border bg-card p-6">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl leading-tight font-bold">{asset.name}</h1>
          <StatusPill status={asset.status} />
        </div>
        <p className="mt-2 font-mono text-sm font-semibold">{asset.code}</p>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-muted">
          <MapPin size={15} />
          {asset.location} · {asset.category} · Condition:{' '}
          {labelize(asset.condition)}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-surface p-4">
            <CalendarCheck size={18} className="text-brand-700" />
            <p className="mt-2 text-xs text-muted">Last Service</p>
            <p className="text-sm font-semibold">
              {formatDate(asset.lastServiceDate)}
            </p>
          </div>
          <div className="rounded-xl bg-surface p-4">
            <CalendarClock size={18} className="text-brand-700" />
            <p className="mt-2 text-xs text-muted">Next Service</p>
            <p className="text-sm font-semibold">
              {formatDate(asset.nextServiceDate)}
            </p>
          </div>
        </div>

        {asset.history?.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold">Recent Activity</h2>
            <ul className="mt-2 space-y-1.5">
              {asset.history.map((event, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between text-sm text-muted"
                >
                  <span>{labelize(event.action)}</span>
                  <span>{formatDate(event.createdAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="mt-4 text-center text-xs text-muted">
        {asset._count?.issues > 0
          ? `${asset._count.issues} open report${asset._count.issues === 1 ? '' : 's'} for this asset — the team may already be on it.`
          : 'Something wrong with this asset? Report it and the maintenance team will be notified.'}
      </p>

      {/* Sticky report CTA */}
      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-surface via-surface to-transparent px-5 pt-6 pb-5">
        <div className="mx-auto max-w-md">
          {retired ? (
            <button
              disabled
              className="w-full rounded-xl bg-gray-200 px-4 py-3.5 text-sm font-semibold text-gray-500"
            >
              Reporting disabled — asset retired
            </button>
          ) : (
            <Link
              to={`/a/${asset.publicId}/report`}
              className="block w-full rounded-xl bg-brand-700 px-4 py-3.5 text-center text-sm font-semibold text-white transition hover:bg-brand-800"
            >
              Report Issue
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
