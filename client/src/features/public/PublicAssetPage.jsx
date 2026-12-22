import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CalendarClock, MapPin, TriangleAlert, Wrench } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDate, labelize, pluralize } from '../../lib/constants.js';
import { usePublicSettings } from '../../lib/useSettings.js';
import StatusPill from '../../components/shared/StatusPill.jsx';

// The QR landing page: mobile-first, no login, safe information only.
export default function PublicAssetPage() {
  const { publicId } = useParams();

  const query = useQuery({
    queryKey: ['public-asset', publicId],
    queryFn: () => api.get(`/public/assets/${publicId}`),
    retry: false,
  });
  // ALL hooks must run before any early return. This settings query
  // used to sit after the pending/error returns: on a cold QR scan
  // (pending first) React saw fewer hooks than on the success render
  // and crashed to a blank page. Cached in-app navigation skipped
  // pending, which is why it only broke on cold load.
  const org = usePublicSettings();

  if (query.isPending) {
    return (
      <div className="mx-auto max-w-md px-5 py-10">
        <div className="h-64 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }

  // Invalid/unknown publicId (404) or an empty payload both land on
  // the same not-found state — never a crash or blank page.
  if (query.isError || !query.data?.asset) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-5 text-center">
        <TriangleAlert size={40} className="text-warning" />
        <h1 className="mt-4 text-xl font-bold">Asset not found</h1>
        <p className="mt-2 text-sm text-muted">
          This QR code does not match any asset. It may be damaged or from
          another organisation. Ye QR kisi asset se match nahi karta.
        </p>
      </div>
    );
  }

  const asset = query.data.asset;
  const retired = asset.status === 'RETIRED';
  const outOfService = asset.status === 'OUT_OF_SERVICE';

  return (
    // pb-40 clears the fixed sticky Report bar (gradient + button)
    // so the open-report text below the card is never hidden.
    <div className="mx-auto min-h-screen max-w-md px-5 pt-8 pb-40">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-950 text-white">
          <Wrench size={18} />
        </span>
        <div>
          <p className="leading-tight font-semibold">MaintainIQ</p>
          <p className="text-[11px] tracking-wide text-muted">
            {org.data?.organisationName || 'SMIT Campus, Karachi'}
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
        <p className="mt-3 rounded-lg bg-surface px-3.5 py-2.5 text-sm">
          {asset.status === 'OPERATIONAL' &&
            'Ye asset theek chal raha hai. Masla ho to neeche report karein.'}
          {asset.status === 'ISSUE_REPORTED' &&
            'Issue reported — team notified. Masla report ho chuka hai, team ko khabar mil gayi hai.'}
          {asset.status === 'UNDER_INSPECTION' &&
            'Technician is asset ko check kar raha hai.'}
          {asset.status === 'UNDER_MAINTENANCE' &&
            'Is asset par kaam chal raha hai — repair in progress.'}
          {asset.status === 'OUT_OF_SERVICE' &&
            'Ye asset abhi istemal ke qabil nahi hai. Baraye meharbani istemal na karein.'}
          {asset.status === 'RETIRED' &&
            'Ye asset retire ho chuka hai aur service me nahi hai.'}
        </p>
        {org.data?.publicMessage && (
          <p className="mt-2 text-sm text-muted">{org.data.publicMessage}</p>
        )}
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
          ? `${pluralize(asset._count.issues, 'open report')} for this asset — the team may already be on it.`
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
              Report an issue
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
