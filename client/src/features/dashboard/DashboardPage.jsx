import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  OctagonAlert,
  Package,
  Plus,
  Printer,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  formatDate,
  formatMoney,
  getAppTimezone,
  labelize,
  pluralize,
  timeAgo,
} from '../../lib/constants.js';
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

const PRIORITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

// Critical first, then oldest waiting — applied client-side so the
// order is right whatever order the API returns.
const sortByUrgency = (issues) =>
  [...issues].sort(
    (a, b) =>
      (PRIORITY_RANK[a.priority] ?? 4) - (PRIORITY_RANK[b.priority] ?? 4) ||
      new Date(a.createdAt) - new Date(b.createdAt),
  );

function greetingParts(user) {
  const firstName = user?.name?.split(' ')[0] || '';
  let hour = new Date().getHours();
  let today;
  try {
    const timeZone = getAppTimezone();
    hour = Number(
      new Intl.DateTimeFormat('en-GB', {
        hour: 'numeric',
        hour12: false,
        timeZone,
      }).format(new Date()),
    );
    today = new Date().toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone,
    });
  } catch {
    today = new Date().toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return { firstName, greeting, today };
}

// Technician dashboard: only their own work (GET /issues/my-work).
// No needs-decision / health-watch / assign UI — that is admin work.
// Stats fields are used when present, with fallbacks computed from
// the issues list so this works against either response shape.
function TechnicianDashboard({ user, query }) {
  const { firstName, greeting, today } = greetingParts(user);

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
        <p className="font-medium text-danger">Could not load your work</p>
        <button
          onClick={() => query.refetch()}
          className="mt-3 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-surface"
        >
          Retry
        </button>
      </div>
    );
  }

  const issues = query.data?.issues || [];
  const stats = query.data?.stats || {};
  const counts = query.data?.counts || {};
  const countByStatus = (...statuses) =>
    issues.filter((i) => statuses.includes(i.status)).length;

  const assigned =
    stats.assignedToMe ?? stats.assigned ?? query.data?.total ?? issues.length;
  const inProgress =
    stats.inProgress ??
    (counts.INSPECTION_STARTED !== undefined ||
    counts.MAINTENANCE_IN_PROGRESS !== undefined
      ? (counts.INSPECTION_STARTED || 0) +
        (counts.MAINTENANCE_IN_PROGRESS || 0)
      : countByStatus('INSPECTION_STARTED', 'MAINTENANCE_IN_PROGRESS'));
  const waitingParts =
    stats.waitingParts ??
    stats.waitingForParts ??
    counts.WAITING_FOR_PARTS ??
    countByStatus('WAITING_FOR_PARTS');
  const weekAgo = Date.now() - 7 * 86400000;
  const resolvedThisWeek =
    stats.resolvedThisWeek ??
    issues.filter(
      (i) => i.resolvedAt && new Date(i.resolvedAt).getTime() >= weekAgo,
    ).length;
  const notStarted =
    stats.notStarted ?? countByStatus('REPORTED', 'ASSIGNED', 'REOPENED');
  const queue = sortByUrgency(issues).slice(0, 5);

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {today} · {pluralize(assigned, 'job')} assigned to you
          </p>
        </div>
        <Link
          to="/my-work"
          className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
        >
          <ClipboardList size={15} /> Open My Work
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          icon={ClipboardList}
          label="Assigned to me"
          value={assigned}
          hint={`${pluralize(notStarted, 'job')} not started`}
          to="/my-work"
        />
        <Kpi
          icon={Wrench}
          label="In progress"
          value={inProgress}
          hint="Inspection or repair under way"
          to="/my-work"
        />
        <Kpi
          icon={Package}
          label="Waiting for parts"
          value={waitingParts}
          hint="Jobs paused on parts"
          tone="text-amber-600"
          to="/my-work"
        />
        <Kpi
          icon={CircleCheck}
          label="Resolved this week"
          value={resolvedThisWeek}
          hint={
            stats.avgResolutionDays !== null &&
            stats.avgResolutionDays !== undefined
              ? `Avg. ${pluralize(stats.avgResolutionDays, 'day')}`
              : 'Last 7 days'
          }
          to="/my-work"
        />
      </div>

      <div className="mt-4 rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Today’s queue</h2>
          <Link to="/my-work" className="text-xs font-medium text-brand-700">
            Open My Work →
          </Link>
        </div>
        {queue.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            All clear — nothing assigned to you right now. New assignments
            will appear here.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {queue.map((issue) => (
              <Link
                key={issue.id}
                to={`/issues/${issue.id}`}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 transition hover:border-brand-700 ${
                  issue.priority === 'CRITICAL'
                    ? 'border-red-200'
                    : 'border-border'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{issue.title}</p>
                  <p className="text-xs text-muted">
                    {issue.asset?.name} · {issue.asset?.location} · reported{' '}
                    {timeAgo(issue.createdAt)}
                  </p>
                </div>
                <PriorityPill priority={issue.priority} />
                <StatusPill status={issue.status} />
              </Link>
            ))}
          </div>
        )}
        {issues.length > queue.length && (
          <Link
            to="/my-work"
            className="mt-3 inline-block text-xs font-medium text-brand-700"
          >
            + {pluralize(issues.length - queue.length, 'more job')} in My Work
          </Link>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';
  const isTechnician = user?.role === 'TECHNICIAN';

  // All hooks above every early return / role branch.
  const query = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => api.get('/dashboard/summary'),
    enabled: isAdmin,
  });
  const myWork = useQuery({
    queryKey: ['my-work'],
    queryFn: () => api.get('/issues/my-work'),
    enabled: isTechnician,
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
      // Assignment changes the dashboard queue, issue lists, asset
      // status and the technician's My Work — refresh all of them.
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['my-work'] });
    },
    onError: (err) => toast.error(err.message),
  });

  if (isTechnician) {
    return <TechnicianDashboard user={user} query={myWork} />;
  }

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
  const kpis = data.kpis || {};
  const { firstName, greeting, today } = greetingParts(user);
  const operationalPct = kpis.totalAssets
    ? Math.round((kpis.operational / kpis.totalAssets) * 100)
    : 0;
  // ALL unassigned open issues belong in Needs your decision (not
  // only HIGH/CRITICAL). Accept whichever field the API sends, then
  // sort critical-first / oldest-first client-side.
  const unassignedIssues = sortByUrgency(
    data.needsDecision ||
      data.unassignedIssues ||
      data.unassignedOpenIssues ||
      data.criticalUnassigned ||
      [],
  );
  const unassignedTotal = data.needsDecisionTotal ?? unassignedIssues.length;
  const overdueAssets = data.overdueAssets || [];
  const needsDecision = unassignedIssues.length > 0 || overdueAssets.length > 0;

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
          value={
            kpis.criticalUnassigned ??
            unassignedIssues.filter((i) => i.priority === 'CRITICAL').length
          }
          hint={
            unassignedIssues[0]
              ? `Oldest waiting ${ageLabel(unassignedIssues[0].createdAt)}`
              : 'Nobody waiting — boring is good'
          }
          tone="text-red-600"
          to="/issues"
        />
        <Kpi
          icon={CalendarClock}
          label="Service overdue"
          value={kpis.overdueService}
          hint={`${pluralize(kpis.dueSoonService ?? 0, 'service')} due in 7 days`}
          tone="text-amber-600"
          to="/schedule"
        />
        <Kpi
          icon={TriangleAlert}
          label="Open issues"
          value={kpis.openIssues}
          hint={`${pluralize(kpis.reportedToday ?? 0, 'issue')} reported today`}
          tone="text-amber-600"
          to="/issues"
        />
        <Kpi
          icon={ClipboardList}
          label="Assets operational"
          value={operationalPct}
          suffix="%"
          hint={`${kpis.operational ?? 0} of ${pluralize(kpis.totalAssets ?? 0, 'asset')}`}
          to="/assets"
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Needs your decision</h2>
            {!needsDecision && (
              <p className="mt-3 text-sm text-muted">
                All clear — no unassigned open issues and no overdue
                service.
              </p>
            )}
            <div className="mt-3 space-y-2">
              {unassignedIssues.map((issue) => {
                const reporterUrgency =
                  issue.reporterUrgency ??
                  issue.reporterSeverity ??
                  issue.severity ??
                  issue.urgency;
                return (
                  <div
                    key={issue.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 ${
                      issue.priority === 'CRITICAL'
                        ? 'border-red-200'
                        : issue.priority === 'HIGH'
                          ? 'border-amber-200'
                          : 'border-border'
                    }`}
                  >
                    <Link to={`/issues/${issue.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{issue.title}</p>
                      <p className="text-xs text-muted">
                        {issue.asset?.name} · {issue.asset?.location} ·{' '}
                        {timeAgo(issue.createdAt)}
                      </p>
                      {reporterUrgency && (
                        <p className="text-xs text-muted">
                          Reporter urgency: {labelize(reporterUrgency)} ·
                          Priority: {labelize(issue.priority)}
                          {issue.reporterName
                            ? ` · Reported by ${issue.reporterName}`
                            : ''}
                        </p>
                      )}
                    </Link>
                    <PriorityPill priority={issue.priority} />
                    <div className="w-44">
                      <AppSelect
                        value=""
                        placeholder="Assign technician"
                        disabled={assign.isPending}
                        onValueChange={(assignedToId) => {
                          if (!assignedToId) return;
                          assign.mutate({ issueId: issue.id, assignedToId });
                        }}
                        options={[
                          // AppSelect maps value '' to a sentinel, so
                          // Radix shows this item's label instead of
                          // the placeholder. Including it makes the
                          // closed dropdown read "Assign technician".
                          {
                            value: '',
                            label: assign.isPending
                              ? 'Assigning…'
                              : 'Assign technician',
                          },
                          ...(technicians.data?.technicians || []).map(
                            (t) => ({ value: t.id, label: t.name }),
                          ),
                        ]}
                      />
                    </div>
                  </div>
                );
              })}
              {unassignedTotal > unassignedIssues.length && (
                <Link
                  to="/issues"
                  className="block px-1 pt-1 text-xs font-medium text-brand-700"
                >
                  + {pluralize(unassignedTotal - unassignedIssues.length, 'more unassigned issue', 'more unassigned issues')} — view all
                </Link>
              )}
              {overdueAssets.map((asset) => (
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
                        ` · ${pluralize(asset.recentIssues, 'issue')} in 90 days`}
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
              {(data.recentIssues || []).map((issue) => (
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
              {(data.recentIssues || []).length === 0 && (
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
              {(data.recentActivity || []).map((event, i, arr) => (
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
              {(data.recentActivity || []).length === 0 && (
                <p className="text-sm text-muted">Nothing yet.</p>
              )}
            </ol>
            <p className="mt-4 border-t border-border pt-3 text-sm text-muted">
              Maintenance cost recorded:{' '}
              <strong className="text-ink">
                {formatMoney(kpis.maintenanceCostTotal)}
              </strong>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
