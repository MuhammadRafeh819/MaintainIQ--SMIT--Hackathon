import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin, SearchX, Wrench } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDate, labelize, timeAgo } from '../../lib/constants.js';
import StatusPill from '../../components/shared/StatusPill.jsx';

const STATUS_MESSAGE = {
  REPORTED: 'Your report is received and waiting for assignment.',
  ASSIGNED: 'A technician has been assigned to this issue.',
  INSPECTION_STARTED: 'The technician is inspecting the asset.',
  MAINTENANCE_IN_PROGRESS: 'Maintenance work is in progress.',
  WAITING_FOR_PARTS: 'Work is paused while parts are arranged.',
  RESOLVED: 'This issue has been resolved. Thank you for reporting it.',
  CLOSED: 'This issue is closed.',
  REOPENED: 'This issue was reopened and is being looked at again.',
};

export default function TrackingPage() {
  const { issueNumber } = useParams();

  const query = useQuery({
    queryKey: ['track', issueNumber],
    queryFn: () => api.get(`/public/track/${issueNumber}`),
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
        <SearchX size={40} className="text-muted" />
        <h1 className="mt-4 text-xl font-bold">Tracking number not found</h1>
        <p className="mt-2 text-sm text-muted">
          Check the number on your report confirmation and try again.
        </p>
      </div>
    );
  }

  const issue = query.data.issue;

  return (
    <div className="mx-auto min-h-screen max-w-md px-5 pt-8 pb-10">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-950 text-white">
          <Wrench size={18} />
        </span>
        <div>
          <p className="leading-tight font-semibold">MaintainIQ</p>
          <p className="text-[11px] tracking-widest text-muted uppercase">
            Issue Tracking
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-card p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-sm font-bold">{issue.issueNumber}</p>
            <h1 className="mt-1 text-xl leading-tight font-bold">
              {issue.title}
            </h1>
          </div>
          <StatusPill status={issue.status} />
        </div>

        <p className="mt-3 rounded-lg bg-surface px-3.5 py-2.5 text-sm">
          {STATUS_MESSAGE[issue.status]}
        </p>

        <div className="mt-5 space-y-2 text-sm">
          <p className="flex items-center gap-1.5 text-muted">
            <MapPin size={15} />
            {issue.asset.name} · {issue.asset.location} ·{' '}
            <span className="font-mono">{issue.asset.code}</span>
          </p>
          <p className="text-muted">
            Category: {issue.category} · Priority: {labelize(issue.priority)}
          </p>
          <p className="text-muted">
            Reported {formatDate(issue.createdAt)} · Updated{' '}
            {timeAgo(issue.updatedAt)}
          </p>
        </div>

        {issue.history?.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold">Timeline</h2>
            <ol className="mt-3">
              {issue.history.map((event, i) => (
                <li
                  key={i}
                  className="relative flex gap-4 pb-4 last:pb-0"
                >
                  {i < issue.history.length - 1 && (
                    <span className="absolute top-3 left-[5px] h-full w-px bg-border" />
                  )}
                  <span className="relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-brand-700 bg-card" />
                  <div className="flex w-full items-center justify-between gap-3">
                    <span className="text-sm font-medium">
                      {labelize(event.action)}
                    </span>
                    <span className="text-xs text-muted">
                      {formatDate(event.createdAt)}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <Link
        to={`/a/${issue.asset.publicId}`}
        className="mt-5 block text-center text-sm font-medium text-brand-700"
      >
        View asset page
      </Link>
    </div>
  );
}
