import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { pluralize, timeAgo } from '../../lib/constants.js';
import StatusPill from '../../components/shared/StatusPill.jsx';
import PriorityPill from '../../components/shared/PriorityPill.jsx';

// Technician's whole day (prototype screen 10): only assigned jobs,
// urgency order, one big next action per job.
const NEXT_ACTION = {
  REPORTED: { label: 'Start inspection', status: 'INSPECTION_STARTED' },
  ASSIGNED: { label: 'Start inspection', status: 'INSPECTION_STARTED' },
  REOPENED: { label: 'Start inspection', status: 'INSPECTION_STARTED' },
  INSPECTION_STARTED: {
    label: 'Start maintenance',
    status: 'MAINTENANCE_IN_PROGRESS',
  },
  MAINTENANCE_IN_PROGRESS: { label: 'Open issue to resolve', status: null },
  WAITING_FOR_PARTS: { label: 'Parts arrived — resume', status: 'MAINTENANCE_IN_PROGRESS' },
};

export default function MyWorkPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['my-work'],
    queryFn: () => api.get('/issues/my-work'),
  });
  const transition = useMutation({
    mutationFn: ({ id, status }) =>
      api.post(`/issues/${id}/transition`, { status }),
    onSuccess: (_data, { id }) => {
      toast.success('Status updated');
      for (const key of [
        ['my-work'],
        ['issues'],
        ['issue', id],
        ['dashboard-summary'],
        ['assets'],
        ['asset'],
        ['asset-history'],
        ['maintenance'],
        ['schedule'],
        ['analytics'],
      ]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const issues = query.data?.issues || [];
  const stats = query.data?.stats || {};
  const firstName = user?.name?.split(' ')[0] || '';
  const today = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });

  const kpis = [
    {
      label: 'Critical today',
      value: stats.critical ?? 0,
      hint: issues.find((i) => i.priority === 'CRITICAL')
        ? `${issues.find((i) => i.priority === 'CRITICAL').asset.name} — ${issues.find((i) => i.priority === 'CRITICAL').asset.location}`
        : 'None critical',
      tone: 'text-red-600',
    },
    {
      label: 'Assigned to me',
      value: query.data?.total ?? issues.length,
      hint: `${stats.notStarted ?? 0} not started`,
    },
    {
      label: 'Resolved this week',
      value: stats.resolvedThisWeek ?? 0,
      hint:
        stats.avgResolutionDays !== null &&
        stats.avgResolutionDays !== undefined
          ? `Avg. ${pluralize(stats.avgResolutionDays, 'day')}`
          : 'No resolutions yet',
    },
    {
      label: 'Waiting for parts',
      value: stats.waitingParts ?? 0,
      hint: 'Jobs paused on parts',
      tone: 'text-amber-600',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-6 py-8">
      <h1 className="text-2xl font-bold">Assalam-o-Alaikum, {firstName}</h1>
      <p className="mt-1 text-sm text-muted">
        {today} · {pluralize(issues.length, 'job')} assigned ·{' '}
        {stats.critical ?? 0} critical
      </p>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-border bg-card p-5"
          >
            <p className="text-sm text-muted">{kpi.label}</p>
            <p className={`mt-2 text-3xl font-bold ${kpi.tone || ''}`}>
              {kpi.value}
            </p>
            <p className="mt-1 truncate text-xs text-muted">{kpi.hint}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-8 font-semibold">Today’s queue</h2>

      {query.isPending && (
        <div className="mt-4 space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-card" />
          ))}
        </div>
      )}

      {query.isError && (
        <div className="mt-4 rounded-xl border border-border bg-card px-5 py-10 text-center">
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
        <div className="mt-4 rounded-xl border border-border bg-card px-5 py-12 text-center">
          <CircleCheck size={36} className="mx-auto text-brand-700" />
          <p className="mt-3 font-medium">All clear — nothing assigned</p>
          <p className="mt-1 text-sm text-muted">
            New assignments will appear here.
          </p>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {issues.map((issue) => {
          const next = NEXT_ACTION[issue.status];
          return (
            <div
              key={issue.id}
              className={`rounded-xl border bg-card p-5 ${
                issue.priority === 'CRITICAL'
                  ? 'border-red-300'
                  : 'border-border'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{issue.title}</p>
                  <p className="mt-1 text-sm text-muted">
                    <span className="font-mono">{issue.issueNumber}</span> ·{' '}
                    {issue.asset.name} · {issue.asset.location} · reported{' '}
                    {timeAgo(issue.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <PriorityPill priority={issue.priority} />
                  <StatusPill status={issue.status} />
                </div>
              </div>

              {issue.aiSafetyWarning && (
                <p className="mt-3 flex gap-2 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                  <ShieldAlert size={17} className="mt-0.5 shrink-0" />
                  <span>
                    <strong>Safety first.</strong> {issue.aiSafetyWarning}
                  </span>
                </p>
              )}
              {issue.status === 'WAITING_FOR_PARTS' && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
                  <strong>Part status.</strong> No action needed until the
                  part arrives — job stays visible so it is not forgotten.
                </p>
              )}
              {issue.aiSummary && (
                <p className="mt-3 rounded-lg bg-violet-50 px-3.5 py-2.5 text-sm text-violet-800">
                  <strong>AI</strong> · {issue.aiSummary}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {next?.status ? (
                  <button
                    onClick={() =>
                      transition.mutate({ id: issue.id, status: next.status })
                    }
                    disabled={transition.isPending}
                    className="rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
                  >
                    {next.label}
                  </button>
                ) : (
                  <Link
                    to={`/issues/${issue.id}`}
                    className="rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
                  >
                    {next?.label || 'Open issue'}
                  </Link>
                )}
                <Link
                  to={`/issues/${issue.id}`}
                  className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium hover:border-brand-700 hover:text-brand-700"
                >
                  Open issue
                </Link>
                <Link
                  to={`/assets/${issue.asset.id}`}
                  className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium hover:border-brand-700 hover:text-brand-700"
                >
                  Asset history
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
