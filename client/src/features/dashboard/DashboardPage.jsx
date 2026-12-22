import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  CircleAlert,
  ClipboardList,
  OctagonAlert,
  Package,
  TriangleAlert,
} from 'lucide-react';
import { Skeleton } from '../../components/ui/skeleton.jsx';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatDate, labelize, timeAgo } from '../../lib/constants.js';
import StatusPill from '../../components/shared/StatusPill.jsx';

function Kpi({ icon: Icon, label, value, hint, tone = 'text-brand-700', to }) {
  const body = (
    <div className="rounded-xl border border-border bg-card p-5 transition hover:border-brand-700">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{label}</p>
        <Icon size={18} className={tone} />
      </div>
      <p className="mt-2 text-3xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function BarRow({ label, count, max }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-36 shrink-0 truncate text-muted">{label}</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface">
        <div
          className="h-full rounded-full bg-brand-700"
          style={{ width: `${max ? Math.max(4, (count / max) * 100) : 0}%` }}
        />
      </div>
      <span className="w-8 text-right font-semibold">{count}</span>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => api.get('/dashboard/summary'),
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
  const categoryMax = Math.max(0, ...Object.values(data.issuesByCategory));

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-2xl font-bold">
        {user?.role === 'ADMIN'
          ? 'Operations Dashboard'
          : `Assalam-o-Alaikum, ${firstName}`}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {user?.role === 'ADMIN'
          ? 'What needs attention right now, across every asset.'
          : 'Your assigned work and what is due.'}
      </p>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          icon={Package}
          label="Total Assets"
          value={kpis.totalAssets}
          hint={`${kpis.operational} operational`}
          to="/assets"
        />
        <Kpi
          icon={TriangleAlert}
          label="Open Issues"
          value={kpis.openIssues}
          hint={`${kpis.unassigned} unassigned`}
          tone="text-amber-600"
          to="/issues"
        />
        <Kpi
          icon={CalendarClock}
          label="Overdue Service"
          value={kpis.overdueService}
          hint={`${kpis.dueSoonService} due in 7 days`}
          tone="text-red-600"
          to="/schedule"
        />
        {user?.role === 'ADMIN' ? (
          <Kpi
            icon={OctagonAlert}
            label="Out of Service"
            value={kpis.outOfService}
            hint={
              kpis.avgResolutionHours !== null
                ? `Avg resolution ${kpis.avgResolutionHours}h`
                : 'No resolutions yet'
            }
            tone="text-red-600"
            to="/assets"
          />
        ) : (
          <Kpi
            icon={ClipboardList}
            label="My Open Issues"
            value={kpis.myOpenIssues}
            hint="Assigned to you"
            to="/my-work"
          />
        )}
      </div>

      {(data.criticalUnassigned.length > 0 || data.overdueAssets.length > 0) && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {data.criticalUnassigned.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-card p-5">
              <h2 className="flex items-center gap-2 font-semibold text-red-700">
                <CircleAlert size={18} /> High priority, unassigned
              </h2>
              <div className="mt-3 space-y-2">
                {data.criticalUnassigned.map((issue) => (
                  <Link
                    key={issue.id}
                    to={`/issues/${issue.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5 transition hover:border-red-300"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{issue.title}</p>
                      <p className="text-xs text-muted">
                        {issue.asset.name} · {issue.asset.location} ·{' '}
                        {timeAgo(issue.createdAt)}
                      </p>
                    </div>
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                      {labelize(issue.priority)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {data.overdueAssets.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-card p-5">
              <h2 className="flex items-center gap-2 font-semibold text-amber-700">
                <CalendarClock size={18} /> Overdue for service
              </h2>
              <div className="mt-3 space-y-2">
                {data.overdueAssets.map((asset) => (
                  <Link
                    key={asset.id}
                    to={`/assets/${asset.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5 transition hover:border-amber-300"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{asset.name}</p>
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
          )}
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Issues reported — last 14 days</h2>
            <div className="mt-4 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.issuesPerDay.map((d) => ({
                    ...d,
                    label: formatDate(d.date),
                  }))}
                  margin={{ top: 6, right: 6, bottom: 0, left: -22 }}
                >
                  <defs>
                    <linearGradient id="issuesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0f766e" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#0f766e" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                    tickLine={false}
                    axisLine={false}
                    interval={2}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [value, 'Issues']}
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #e5e7eb',
                      fontSize: 13,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#0f766e"
                    strokeWidth={2.5}
                    fill="url(#issuesFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Issues by category</h2>
            <div className="mt-4 space-y-2.5">
              {Object.entries(data.issuesByCategory)
                .sort((a, b) => b[1] - a[1])
                .map(([category, count]) => (
                  <BarRow
                    key={category}
                    label={category}
                    count={count}
                    max={categoryMax}
                  />
                ))}
              {categoryMax === 0 && (
                <p className="text-sm text-muted">No issues reported yet.</p>
              )}
            </div>
            <p className="mt-4 border-t border-border pt-3 text-sm text-muted">
              Total maintenance cost recorded:{' '}
              <strong className="text-ink">
                PKR {kpis.maintenanceCostTotal.toLocaleString()}
              </strong>
            </p>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Recent Issues</h2>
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

          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Recent Activity</h2>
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
          </div>
        </div>
      </div>
    </div>
  );
}
