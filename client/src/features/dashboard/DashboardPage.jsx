import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  CircleAlert,
  ClipboardList,
  OctagonAlert,
  Plus,
  Printer,
  TriangleAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatDate, labelize, timeAgo } from '../../lib/constants.js';
import StatusPill from '../../components/shared/StatusPill.jsx';
import PriorityPill, { HealthBar, ageLabel } from '../../components/shared/PriorityPill.jsx';
import { AppSelect } from '../../components/ui/select.jsx';
import { AnimatedNumber } from '../../components/ui/animated-number.jsx';

// Action-first dashboard (prototype screen 03): every number is a
// queue with a next action. No decorative charts — analytics live
// on their own screen later.
function Kpi({ icon: Icon, label, value, suffix = '', hint, tone = 'text-brand-700', to }) {
  const body = (
    <div className="rounded-xl border border-border bg-card p-5 transition hover:border-brand-700">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{label}</p>
        <Icon size={18} className={tone} />
      </div>
      <p className="mt-2 text-3xl font-bold"><AnimatedNumber value={value} suffix={suffix} /></p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const query = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => api.get('/dashboard/summary'),
  });
  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api.get('/users/technicians'),
    enabled: isAdmin,
  });
  const assign = useMutation({
    mutationFn: ({ issueId, assignedToId }) =>
      api.patch(`/issues/${issueId}/assign`, { assignedToId }),
    onSuccess: () => {
      toast.success('Technician assigned');
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['issues'] });
    },
    onError: (err) => toast.error(err.message),
  });

  if (query.isPending) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-card" />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-center">
        <p className="font-medium text-danger">Could not load the dashboard</p>
        <button
          onClick={() => query.refetch()}
          className="mt-3 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-surface"
        >
          Retry
        </button>
      </div>
    );
  }

  const data = query.data;
  const { kpis } = data;
  const firstName = user?.name?.split(' ')[0] || '';
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const operationalPct = kpis.totalAssets
    ? Math.round((kpis.operational / kpis.totalAssets) * 100)
    : 0;
  const needsDecision =
    data.criticalUnassigned.length > 0 || data.overdueAssets.length > 0;

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {today} · SMIT Campus, Karachi
          </p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Link
              to="/assets/labels"
              className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium transition hover:border-brand-700 hover:text-brand-700"
            >
              <Printer size={15} /> QR labels
            </Link>
            <Link
              to="/assets/new"
              className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
            >
              <Plus size={15} /> New asset
            </Link>
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          icon={CircleAlert}
          label="Critical & unassigned"
          value={kpis.criticalUnassigned ?? data.criticalUnassigned.length}
          hint={
            data.criticalUnassigned[0]
              ? `Oldest waiting ${ageLabel(data.criticalUnassigned[0].createdAt)}`
              : 'Nobody waiting — boring is good'
          }
          tone="text-red-600"
          to="/issues"
        />
        <Kpi
          icon={CalendarClock}
          label="Service overdue"
          value={kpis.overdueService}
          hint={`${kpis.dueSoonService} due in 7 days`}
          tone="text-amber-600"
          to="/schedule"
        />
        <Kpi
          icon={TriangleAlert}
          label="Open issues"
          value={kpis.openIssues}
hint={`${kpis.reportedToday ?? 0} reported today`}
          tone="text-amber-600"
          to="/issues"
        />
        {isAdmin ? (
          <Kpi
            icon={ClipboardList}
            label="Assets operational"
            value={operationalPct}
            suffix="%"
            hint={`${kpis.operational} of ${kpis.totalAssets} assets`}
            to="/assets"
          />
        ) : (
          <Kpi
            icon={ClipboardList}
            label="My open issues"
            value={kpis.myOpenIssues}
            hint="Assigned to you"
            to="/my-work"
          />
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Needs your decision</h2>
            {!needsDecision && (
              <p className="mt-3 text-sm text-muted">
                All clear — no critical unassigned issues and no overdue
                service.
              </p>
            )}
            <div className="mt-3 space-y-2">
              {data.criticalUnassigned.map((issue) => (
                <div
                  key={issue.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 px-3.5 py-2.5"
                >
                  <Link to={`/issues/${issue.id}`} className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{issue.title}</p>
                    <p className="text-xs text-muted">
                      {issue.asset.name} · {issue.asset.location} ·{' '}
                      {timeAgo(issue.createdAt)}
                    </p>
                  </Link>
                  <PriorityPill priority={issue.priority} />
                  {isAdmin && (
                    <div className="w-44">
                      <AppSelect
                        value=""
                        placeholder={assign.isPending ? 'Assigning…' : 'Assign technician'}
                        disabled={assign.isPending}
                        onValueChange={(assignedToId) =>
                          assign.mutate({ issueId: issue.id, assignedToId })
                        }
                        options={(
                          technicians.data?.technicians || []
                        ).map((t) => ({ value: t.id, label: t.name }))}
                      />
                    </div>
                  )}
                </div>
              ))}
              {data.overdueAssets.map((asset) => (
                <Link
                  key={asset.id}
                  to={`/assets/${asset.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 px-3.5 py-2.5 transition hover:border-amber-300"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {asset.name} — service overdue
                    </p>
                    <p className="text-xs text-muted">
                      <span className="font-mono">{asset.code}</span> ·{' '}
                      {asset.location}
                    </p>
                  </div>
                  <span className="text-xs font-semibold whitespace-nowrap text-red-600">
                    Due {formatDate(asset.nextServiceDate)}
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Asset health — watch list</h2>
              {isAdmin && (
                <Link to="/analytics" className="text-xs font-medium text-brand-700">
                  Reports →
                </Link>
              )}
            </div>
            <div className="mt-3 space-y-2">
              {(data.healthWatch || []).map((asset) => (
                <Link
                  key={asset.id}
                  to={`/assets/${asset.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition hover:bg-surface"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{asset.name}</p>
                    <p className="text-xs text-muted">
                      {asset.location} · {asset.healthLabel}
                      {asset.recentIssues > 0 &&
                        ` · ${asset.recentIssues} issues in 90 days`}
                    </p>
                  </div>
                  <HealthBar score={asset.health} />
                </Link>
              ))}
              {(data.healthWatch || []).length === 0 && (
                <p className="text-sm text-muted">No assets yet.</p>
              )}
            </div>
            <p className="mt-3 text-xs text-muted">
              Health = condition, status, repeat failures, overdue service
              and open critical issues.
            </p>
            {data.aiInsight && (
              <p className="mt-3 rounded-lg bg-violet-50 px-3.5 py-2.5 text-sm text-violet-800">
                <strong>AI</strong> · {data.aiInsight}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Recent issues</h2>
              <Link to="/issues" className="text-xs font-medium text-brand-700">
                View all
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {data.recentIssues.map((issue) => (
                <Link
                  key={issue.id}
                  to={`/issues/${issue.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition hover:bg-surface"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{issue.title}</p>
                    <p className="text-xs text-muted">
                      {issue.asset.name} · {timeAgo(issue.createdAt)}
                    </p>
                  </div>
                  <StatusPill status={issue.status} />
                </Link>
              ))}
              {data.recentIssues.length === 0 && (
                <p className="text-sm text-muted">No issues yet.</p>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <OctagonAlert size={18} className="text-red-600" /> Out of service
            </h2>
            <p className="mt-2 text-3xl font-bold">{kpis.outOfService}</p>
            <p className="mt-1 text-xs text-muted">
              {kpis.outOfService === 0
                ? 'Every asset is in service.'
                : 'Assets currently not usable.'}
            </p>
            <div className="mt-3 space-y-2">
              {(data.outOfServiceAssets || []).map((asset) => (
                <Link
                  key={asset.id}
                  to={`/assets/${asset.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 transition hover:border-red-300"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{asset.name}</p>
                    <p className="font-mono text-xs text-muted">{asset.code}</p>
                  </div>
                  <StatusPill status="OUT_OF_SERVICE" />
                </Link>
              ))}
            </div>
            <Link
              to="/assets"
              className="mt-3 inline-block text-xs font-medium text-brand-700"
            >
              Open asset registry
            </Link>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Recent activity</h2>
            <ol className="mt-3">
              {data.recentActivity.map((event, i, arr) => (
                <li key={event.id} className="relative flex gap-3.5 pb-4 last:pb-0">
                  {i < arr.length - 1 && (
                    <span className="absolute top-3 left-[5px] h-full w-px bg-border" />
                  )}
                  <span className="relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-brand-700 bg-card" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {labelize(event.action)}
                      <span className="ml-2 text-xs font-normal text-muted">
                        {timeAgo(event.createdAt)}
                      </span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      {event.asset.name} · by {event.actorName}
                    </p>
                  </div>
                </li>
              ))}
              {data.recentActivity.length === 0 && (
                <p className="text-sm text-muted">Nothing yet.</p>
              )}
            </ol>
            <p className="mt-4 border-t border-border pt-3 text-sm text-muted">
              Maintenance cost recorded:{' '}
              <strong className="text-ink">
                PKR {kpis.maintenanceCostTotal.toLocaleString()}
              </strong>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
