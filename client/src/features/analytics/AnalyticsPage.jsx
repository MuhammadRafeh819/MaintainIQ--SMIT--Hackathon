import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { Segmented } from '../../components/ui/segmented.jsx';
import { AnimatedNumber } from '../../components/ui/animated-number.jsx';
import { toast } from 'sonner';
import { formatMoney, labelize, pluralize } from '../../lib/constants.js';

const fmtHours = (hours) => {
  if (hours === null || hours === undefined) return '—';
  if (hours < 48) return pluralize(hours, 'hr');
  return pluralize(Math.round((hours / 24) * 10) / 10, 'day');
};

function Bar({ label, value, max, display }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-36 shrink-0 truncate text-muted">{label}</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface">
        <div
          className="h-full rounded-full bg-brand-700"
          style={{ width: `${max ? Math.max(4, (value / max) * 100) : 0}%` }}
        />
      </div>
      <span className="w-24 text-right font-semibold">{display}</span>
    </div>
  );
}

export default function AnalyticsPage() {
  const [days, setDays] = useState('90');
  const query = useQuery({
    queryKey: ['analytics', days],
    queryFn: () => api.get(`/analytics/summary?days=${days}`),
  });
  const data = query.data;

  const exportCsv = () => {
    if (!data) {
      toast.error('Nothing to export yet');
      return;
    }
    try {
      const rows = [
        ['Metric', 'Value'],
        ['Range days', data.days],
        ['Avg resolution hours', data.avgResolutionHours ?? ''],
        ['Reopen rate %', data.reopenRate],
        ['Maintenance cost PKR', data.maintenanceCost],
        ...data.costByCategory.map((c) => [`Cost ${c.category}`, c.cost]),
        ...data.repeatFailures.map((a) => [
          `Repeat ${a.name} (${a.code})`,
          a.count,
        ]),
      ];
      const escape = (cell) => {
        const text = String(cell ?? '');
        return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
      };
      const blob = new Blob(
        [rows.map((r) => r.map(escape).join(',')).join('\n')],
        { type: 'text/csv;charset=utf-8' },
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `maintainiq-analytics-${days}d.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('Report exported');
    } catch {
      toast.error('Could not export the report');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Analytics</h1>
          <p className="mt-1 text-sm text-muted">
            Last {pluralize(Number(days), 'day')} · SMIT Campus — what keeps breaking, how fast we
            fix it, what it costs.
          </p>
        </div>
        <div className="flex gap-2">
          <Segmented
            ariaLabel="Analytics range"
            value={days}
            onChange={setDays}
            options={[
              { value: '30', label: '30 days' },
              { value: '90', label: '90 days' },
              { value: '365', label: 'This year' },
            ]}
          />
          <button
            onClick={exportCsv}
            className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium hover:border-brand-700 hover:text-brand-700"
          >
            Export
          </button>
        </div>
      </div>

      {query.isPending && (
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-card" />
          ))}
        </div>
      )}
      {query.isError && (
        <div className="mt-6 rounded-xl border border-border bg-card px-5 py-10 text-center">
          <p className="font-medium text-danger">Could not load analytics</p>
          <button
            onClick={() => query.refetch()}
            className="mt-3 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
          >
            Retry
          </button>
        </div>
      )}

      {data && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              {
                label: 'Avg. resolution',
                value: fmtHours(data.avgResolutionHours),
                hint: `Critical: ${fmtHours(data.criticalMedianHours)}`,
              },
              {
                label: 'Reopen rate',
                value: data.reopenRate,
                suffix: '%',
                hint: 'Target: under 10%',
              },
              {
                label: 'Maintenance cost',
                value: data.maintenanceCost,
                prefix: 'PKR ',
                hint: `${pluralize(Number(days), 'day')}, all categories`,
              },
              {
                label: 'Repeat failures',
                value: data.repeatFailureCount,
                hint: 'Assets failing 3+ times',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-border bg-card p-5"
              >
                <p className="text-sm text-muted">{kpi.label}</p>
                <p className="mt-2 text-3xl font-bold">
                  <AnimatedNumber value={kpi.value} prefix={kpi.prefix || ''} suffix={kpi.suffix || ''} />
                </p>
                <p className="mt-1 text-xs text-muted">{kpi.hint}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-semibold">
                Repeat failures — replace or root-cause
              </h2>
              <p className="mt-1 text-xs text-muted">
                Assets with the most issues in {pluralize(Number(days), 'day')}.
              </p>
              <div className="mt-4 space-y-2.5">
                {data.repeatFailures.map((asset) => (
                  <Bar
                    key={asset.assetId}
                    label={asset.name}
                    value={asset.count}
                    max={data.repeatFailures[0]?.count || 1}
                    display={pluralize(asset.count, 'issue')}
                  />
                ))}
                {data.repeatFailures.length === 0 && (
                  <p className="text-sm text-muted">
                    No repeat failures in this range.
                  </p>
                )}
              </div>
              {data.repeatFailures[0]?.count >= 3 && (
                <p className="mt-4 rounded-lg bg-violet-50 px-3.5 py-2.5 text-sm text-violet-800">
                  <strong>AI insight</strong> · {data.repeatFailures[0].name}{' '}
                  failed {pluralize(data.repeatFailures[0].count, 'time')} in{' '}
                  {pluralize(Number(days), 'day')} —
                  replacement / root-cause review recommended.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-semibold">
                Cost by category ({pluralize(Number(days), 'day')})
              </h2>
              <p className="mt-1 text-xs text-muted">
                Where the maintenance budget actually goes.
              </p>
              <div className="mt-4 space-y-2.5">
                {data.costByCategory.map((row) => (
                  <Bar
                    key={row.category}
                    label={row.category}
                    value={row.cost}
                    max={data.costByCategory[0]?.cost || 1}
                    display={formatMoney(row.cost)}
                  />
                ))}
                {data.costByCategory.length === 0 && (
                  <p className="text-sm text-muted">
                    No maintenance costs recorded in this range.
                  </p>
                )}
              </div>
              <p className="mt-4 text-xs text-muted">
                Costs come from maintenance records — never typed into a
                separate spreadsheet.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-semibold">Resolution time by priority</h2>
              <p className="mt-1 text-xs text-muted">
                Reported → Resolved, median.
              </p>
              <div className="mt-4 space-y-2.5">
                {Object.entries(data.resolutionByPriority).map(
                  ([priority, hours]) => (
                    <Bar
                      key={priority}
                      label={labelize(priority)}
                      value={hours || 0}
                      max={
                        Math.max(
                          1,
                          ...Object.values(data.resolutionByPriority).map(
                            (v) => v || 0,
                          ),
                        )
                      }
                      display={fmtHours(hours)}
                    />
                  ),
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-semibold">Technician load</h2>
              <p className="mt-1 text-xs text-muted">
                Open jobs right now — rebalance before someone burns out.
              </p>
              <div className="mt-4 space-y-2.5">
                {data.technicianLoad.map((tech) => (
                  <Bar
                    key={tech.id}
                    label={
                      tech.speciality
                        ? `${tech.name} (${tech.speciality})`
                        : tech.name
                    }
                    value={tech.openJobs}
                    max={
                      Math.max(
                        1,
                        ...data.technicianLoad.map((t) => t.openJobs),
                      )
                    }
                    display={`${pluralize(tech.openJobs, 'job')} open`}
                  />
                ))}
                {data.technicianLoad.length === 0 && (
                  <p className="text-sm text-muted">No technicians yet.</p>
                )}
              </div>
              <Link
                to="/issues"
                className="mt-4 inline-block text-xs font-medium text-brand-700"
              >
                Rebalance on Issues board
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
