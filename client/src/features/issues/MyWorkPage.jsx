import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, MapPin } from 'lucide-react';
import { api } from '../../lib/api.js';
import { labelize, timeAgo } from '../../lib/constants.js';
import StatusPill from '../../components/shared/StatusPill.jsx';

const PRIORITY_STYLES = {
  LOW: 'bg-gray-100 text-gray-600',
  MEDIUM: 'bg-blue-50 text-blue-700',
  HIGH: 'bg-amber-50 text-amber-700',
  CRITICAL: 'bg-red-50 text-red-700',
};

export default function MyWorkPage() {
  const query = useQuery({
    queryKey: ['my-work'],
    queryFn: () => api.get('/issues/my-work'),
  });
  const issues = query.data?.issues || [];
  const counts = query.data?.counts || {};

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <h1 className="text-2xl font-bold">My Work</h1>
      <p className="mt-1 text-sm text-muted">
        Open issues assigned to you, highest priority first.
      </p>

      {Object.keys(counts).length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {Object.entries(counts).map(([status, count]) => (
            <span
              key={status}
              className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium"
            >
              {labelize(status)}: <strong>{count}</strong>
            </span>
          ))}
        </div>
      )}

      {query.isPending && (
        <div className="mt-6 space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-card" />
          ))}
        </div>
      )}

      {query.isError && (
        <div className="mt-6 rounded-xl border border-border bg-card px-5 py-10 text-center">
          <p className="font-medium text-danger">Could not load your work</p>
          <button
            onClick={() => query.refetch()}
            className="mt-3 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
          >
            Retry
          </button>
        </div>
      )}

      {query.isSuccess && issues.length === 0 && (
        <div className="mt-6 rounded-xl border border-border bg-card px-5 py-12 text-center">
          <CircleCheck size={36} className="mx-auto text-brand-700" />
          <p className="mt-3 font-medium">All clear — nothing assigned</p>
          <p className="mt-1 text-sm text-muted">
            New assignments will appear here.
          </p>
        </div>
      )}

      <div className="mt-5 space-y-3">
        {issues.map((issue) => (
          <Link
            key={issue.id}
            to={`/issues/${issue.id}`}
            className="block rounded-xl border border-border bg-card p-5 transition hover:border-brand-700"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{issue.title}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                  <MapPin size={14} />
                  {issue.asset.name} · {issue.asset.location} ·{' '}
                  <span className="font-mono">{issue.issueNumber}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PRIORITY_STYLES[issue.priority]}`}
                >
                  {labelize(issue.priority)}
                </span>
                <StatusPill status={issue.status} />
              </div>
            </div>
            <p className="mt-2 text-xs text-muted">
              {issue.category} · Reported {timeAgo(issue.createdAt)}
              {issue.evidenceUrls?.length > 0 &&
                ` · ${issue.evidenceUrls.length} photo${issue.evidenceUrls.length === 1 ? '' : 's'}`}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
