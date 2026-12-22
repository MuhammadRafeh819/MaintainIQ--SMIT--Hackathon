import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, ClipboardList, HeartPulse, Pencil, TriangleAlert } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  formatDate,
  formatMoney,
  labelize,
  pluralize,
  timeAgo,
} from '../../lib/constants.js';
import StatusPill from '../../components/shared/StatusPill.jsx';
import QrCard from '../../components/shared/QrCard.jsx';
import MaintenanceDrawer from '../maintenance/MaintenanceDrawer.jsx';
import { ConfirmDialog } from '../../components/ui/dialog.jsx';
import { toast } from 'sonner';
import PriorityPill, { HealthBar } from '../../components/shared/PriorityPill.jsx';
import { AppSelect } from '../../components/ui/select.jsx';

function DetailRow({ label, value, mono }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border/60 py-2.5 last:border-0">
      <span className="text-sm text-muted">{label}</span>
      <span className={`text-sm font-medium ${mono ? 'font-mono' : ''}`}>
        {value || '—'}
      </span>
    </div>
  );
}

export default function AssetDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [aiDismissed, setAiDismissed] = useState(false);
  const [aiAdded, setAiAdded] = useState(false);
  const [retireOpen, setRetireOpen] = useState(false);
  const [maintenanceOpen, setMaintenanceOpen] = useState(false);

  const assetQuery = useQuery({
    queryKey: ['asset', id],
    queryFn: () => api.get(`/assets/${id}`),
  });
  const issuesQuery = useQuery({
    queryKey: ['asset-issues', id],
    queryFn: () => api.get(`/issues?assetId=${id}&limit=20`),
  });
  const maintenanceQuery = useQuery({
    queryKey: ['maintenance', id],
    queryFn: () => api.get(`/maintenance?assetId=${id}&limit=20`),
  });
  const historyQuery = useQuery({
    queryKey: ['asset-history', id],
    queryFn: () => api.get(`/assets/${id}/history`),
  });

  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api.get('/users/technicians'),
    enabled: user?.role === 'ADMIN',
  });
  const assign = useMutation({
    mutationFn: ({ issueId, assignedToId }) =>
      api.patch(`/issues/${issueId}/assign`, { assignedToId }),
    onSuccess: () => {
      toast.success('Technician assigned');
      for (const key of [
        ['issues'],
        ['dashboard-summary'],
        ['asset-issues', id],
        ['asset', id],
        ['my-work'],
        ['users'],
      ]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: (err) => toast.error(err.message),
  });
  const retire = useMutation({
    mutationFn: () => api.post(`/assets/${id}/retire`),
    onSuccess: () => {
      toast.success('Asset retired — history preserved');
      setRetireOpen(false);
      for (const key of [
        ['assets'],
        ['asset', id],
        ['asset-history', id],
        ['dashboard-summary'],
        ['schedule'],
      ]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });

  if (assetQuery.isPending) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="h-40 animate-pulse rounded-xl bg-card" />
      </div>
    );
  }

  if (assetQuery.isError) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-center">
        <p className="text-lg font-semibold">Asset not found</p>
        <Link to="/assets" className="mt-3 inline-block text-sm font-medium text-brand-700">
          ← Back to Assets
        </Link>
      </div>
    );
  }

  const asset = assetQuery.data.asset;
  const stats = assetQuery.data.stats || {};
  const openIssuesList = (issuesQuery.data?.issues || []).filter(
    (i) => !['RESOLVED', 'CLOSED'].includes(i.status),
  );
  const history = historyQuery.data?.history || [];

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <Link
        to="/assets"
        className="flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-brand-700"
      >
        <ArrowLeft size={16} /> Assets
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">{asset.name}</h1>
            <StatusPill status={asset.status} />
          </div>
          <p className="mt-1 font-mono text-sm text-muted">
            {asset.code} · {asset.category} · {asset.location}
          </p>
        </div>
        <div className="flex gap-2">
          {asset.status !== 'RETIRED' && (
            <Link
              to={`/a/${asset.publicId}/report`}
              className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
            >
              <TriangleAlert size={15} /> Report issue
            </Link>
          )}
          {user?.role === 'ADMIN' && (
            <>
              <Link
                to={`/assets/${asset.id}/edit`}
                className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium transition hover:border-brand-700 hover:text-brand-700"
              >
                <Pencil size={15} /> Edit
              </Link>
              {asset.status !== 'RETIRED' && (
                <button
                  onClick={() => setRetireOpen(true)}
                  className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium transition hover:border-red-300 hover:text-danger"
                >
                  Retire
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            icon: HeartPulse,
            label: 'Health score',
            value:
              stats.health !== undefined ? `${stats.health}%` : '—',
            hint: `${stats.healthLabel || ''} · ${labelize(asset.condition)} condition`,
          },
          {
            icon: ClipboardList,
            label: 'Open issues',
            value: stats.openIssues ?? openIssuesList.length,
            hint: stats.openHigh
              ? `${stats.openHigh} high priority`
              : 'None high priority',
          },
          {
            icon: CalendarClock,
            label: 'Last service',
            value: formatDate(asset.lastServiceDate) || '—',
            hint: (maintenanceQuery.data?.records || [])[0]?.title || 'No service recorded',
          },
          {
            icon: CalendarClock,
            label: 'Next service',
            value: formatDate(asset.nextServiceDate) || '—',
            hint: asset.nextServiceDate
              ? new Date(asset.nextServiceDate) < new Date()
                ? `Overdue by ${pluralize(Math.abs(Math.floor((new Date(asset.nextServiceDate) - Date.now()) / 86400000)), 'day')}`
                : `In ${pluralize(Math.ceil((new Date(asset.nextServiceDate) - Date.now()) / 86400000), 'day')}`
              : 'Not scheduled',
          },
        ].map(({ icon: Icon, label, value, hint }) => (
          <div
            key={label}
            className="rounded-xl border border-border bg-card p-5"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted">{label}</p>
              <Icon size={18} className="text-brand-700" />
            </div>
            <p className="mt-2 text-2xl font-bold">{value}</p>
            <p className="mt-1 text-xs text-muted">{hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          {openIssuesList.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-card p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Open issue</h3>
                <Link to="/issues" className="text-xs font-medium text-brand-700">
                  All issues →
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {openIssuesList.slice(0, 3).map((issue) => (
                  <div
                    key={issue.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5"
                  >
                    <Link to={`/issues/${issue.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{issue.title}</p>
                      <p className="text-xs text-muted">
                        <span className="font-mono">{issue.issueNumber}</span> ·
                        reported {timeAgo(issue.createdAt)}
                        {issue.reporterName ? ` by ${issue.reporterName}` : ''}
                        {issue.assignedTo
                          ? ` · assigned to ${issue.assignedTo.name}`
                          : ' · unassigned'}
                      </p>
                    </Link>
                    <PriorityPill priority={issue.priority} />
                    {user?.role === 'ADMIN' && !issue.assignedTo && (
                      <div className="w-48">
                        <AppSelect
                          value=""
                          placeholder={assign.isPending ? 'Assigning…' : 'Assign technician'}
                          disabled={assign.isPending}
                          onValueChange={(assignedToId) =>
                            assign.mutate({ issueId: issue.id, assignedToId })
                          }
                          options={(technicians.data?.technicians || []).map(
                            (t) => ({ value: t.id, label: t.name }),
                          )}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {stats.repeatCategory && !aiDismissed && (
            <div className="rounded-xl border border-violet-200 bg-violet-50 p-5">
              <h3 className="font-semibold text-violet-900">
                AI preventive recommendation
              </h3>
              <p className="mt-2 text-sm text-violet-900">
                This asset has had{' '}
                <strong>
                  {pluralize(
                    stats.repeatCategory.count,
                    `${stats.repeatCategory.category} issue`,
                  )}
                </strong>{' '}
                recorded. The pattern suggests a root-cause check at the next
                service instead of another temporary fix.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => {
                    setAiAdded(true);
                    toast.success('Added to next service checklist');
                  }}
                  disabled={aiAdded}
                  className="rounded-lg bg-violet-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
                >
                  {aiAdded ? 'Added ✓' : 'Add to next service'}
                </button>
                <button
                  onClick={() => setAiDismissed(true)}
                  className="rounded-lg border border-violet-300 bg-white px-3.5 py-2 text-xs font-medium text-violet-800"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Permanent history</h3>
              <span className="text-xs text-muted">
                Not editable
                {historyQuery.isSuccess
                  ? ` · ${pluralize(history.length, 'event')}`
                  : ''}
              </span>
            </div>
            {historyQuery.isPending ? (
              <div className="mt-4 space-y-3" aria-label="Loading history">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-8 animate-pulse rounded-lg bg-surface" />
                ))}
              </div>
            ) : historyQuery.isError ? (
              <div className="mt-4">
                <p className="text-sm text-danger">Could not load history.</p>
                <button
                  onClick={() => historyQuery.refetch()}
                  className="mt-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-surface"
                >
                  Retry
                </button>
              </div>
            ) : history.length === 0 ? (
              <p className="mt-4 text-sm text-muted">No history recorded yet.</p>
            ) : (
              <ol className="mt-4 space-y-0">
                {history.map((event, i) => (
                  <li key={event.id} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < history.length - 1 && (
                      <span className="absolute top-3 left-[5px] h-full w-px bg-border" />
                    )}
                    <span className="relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-brand-700 bg-card" />
                    <div>
                      <p className="text-sm font-medium">
                        {labelize(event.action)}
                        <span className="ml-2 text-xs font-normal text-muted">
                          {timeAgo(event.createdAt)}
                        </span>
                      </p>
                      {event.details && (
                        <p className="mt-0.5 text-sm text-muted">{event.details}</p>
                      )}
                      <p className="mt-0.5 text-xs text-muted">by {event.actorName}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="font-semibold">Issues for this Asset</h3>
            {(issuesQuery.data?.issues || []).length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                No issues reported for this asset.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {issuesQuery.data.issues.map((issue) => (
                  <Link
                    key={issue.id}
                    to={`/issues/${issue.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5 transition hover:border-brand-700"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{issue.title}</p>
                      <p className="font-mono text-xs text-muted">
                        {issue.issueNumber}
                      </p>
                    </div>
                    <StatusPill status={issue.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Maintenance Records</h3>
              <button
                onClick={() => setMaintenanceOpen(true)}
                className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-800"
              >
                Record
              </button>
            </div>
            {(maintenanceQuery.data?.records || []).length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                No maintenance recorded yet.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {maintenanceQuery.data.records.map((record) => (
                  <div
                    key={record.id}
                    className="border-b border-border/60 pb-3 last:border-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{record.title}</p>
                      <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap">
                        {labelize(record.type)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatDate(record.performedAt)}
                      {(record.performedBy || record.technician?.name) &&
                        ` · ${record.performedBy || record.technician.name}`}
                      {record.cost != null &&
                        Number(record.cost) > 0 &&
                        ` · ${formatMoney(record.cost)}`}
                      {record.partsUsed && ` · Parts: ${record.partsUsed}`}
                    </p>
                    {record.description && (
                      <p className="mt-1 text-sm text-muted">
                        {record.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <QrCard asset={asset} compact />
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="font-semibold">Overview</h3>
            <div className="mt-2">
              <DetailRow label="Location" value={asset.location} />
              <DetailRow label="Model" value={asset.model} />
              <DetailRow label="Serial Number" value={asset.serialNumber} mono />
              <DetailRow label="Condition" value={labelize(asset.condition)} />
              <DetailRow
                label="Assigned To"
                value={asset.assignedTechnician?.name || 'Unassigned'}
              />
              <DetailRow label="Last Service" value={formatDate(asset.lastServiceDate)} />
              <DetailRow label="Next Service" value={formatDate(asset.nextServiceDate)} />
              <DetailRow label="Registered" value={formatDate(asset.createdAt)} />
              <DetailRow label="Last Updated" value={timeAgo(asset.updatedAt)} />
              <DetailRow
                label="Total maintenance cost"
                value={
                  stats.totalMaintenanceCost !== undefined
                    ? formatMoney(stats.totalMaintenanceCost)
                    : '—'
                }
              />
              <DetailRow
                label="Issues all-time"
                value={
                  stats.totalIssues !== undefined
                    ? `${stats.totalIssues} · ${stats.resolvedIssues} resolved`
                    : '—'
                }
              />
              <DetailRow
                label="Avg. resolution"
                value={
                  stats.avgResolutionDays !== null &&
                  stats.avgResolutionDays !== undefined
                    ? pluralize(stats.avgResolutionDays, 'day')
                    : '—'
                }
              />
            </div>
            {asset.notes && (
              <div className="mt-4">
                <p className="text-sm text-muted">Internal Notes</p>
                <p className="mt-1 text-sm">{asset.notes}</p>
              </div>
            )}
          </div>

        </div>
      </div>

      {maintenanceOpen && (
        <MaintenanceDrawer
          asset={asset}
          onClose={() => setMaintenanceOpen(false)}
        />
      )}
      <ConfirmDialog
        open={retireOpen}
        onOpenChange={setRetireOpen}
        title={`Retire ${asset.name}?`}
        description="History is preserved and the public page stays readable. New reports will be rejected."
        confirmLabel="Retire asset"
        danger
        loading={retire.isPending}
        onConfirm={() => retire.mutateAsync()}
      />
    </div>
  );
}