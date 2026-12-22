import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, LoaderCircle, MapPin, Sparkles, TriangleAlert } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_TRANSITIONS,
  formatDate,
  labelize,
  timeAgo,
} from '../../lib/constants.js';
import { AppSelect } from '../../components/ui/select.jsx';
import { toast } from 'sonner';
import StatusPill from '../../components/shared/StatusPill.jsx';

const FLOW = [
  'REPORTED',
  'ASSIGNED',
  'INSPECTION_STARTED',
  'MAINTENANCE_IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
];
const TECHNICIAN_TARGETS = [
  'INSPECTION_STARTED',
  'MAINTENANCE_IN_PROGRESS',
  'WAITING_FOR_PARTS',
  'RESOLVED',
];

const selectCls =
  'w-full rounded-lg border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-brand-700';

export default function IssueDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [actionError, setActionError] = useState('');

  const issueQuery = useQuery({
    queryKey: ['issue', id],
    queryFn: () => api.get(`/issues/${id}`),
  });
  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api.get('/users/technicians'),
    enabled: user?.role === 'ADMIN',
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['issue', id] });
    queryClient.invalidateQueries({ queryKey: ['issues'] });
    queryClient.invalidateQueries({ queryKey: ['my-work'] });
    queryClient.invalidateQueries({ queryKey: ['assets'] });
    setNote('');
    setResolutionNotes('');
    setActionError('');
  };
  const onError = (err) =>
    setActionError(
      err.fields ? Object.values(err.fields).join(' ') : err.message,
    );

  const assign = useMutation({
    mutationFn: (assignedToId) =>
      api.patch(`/issues/${id}/assign`, { assignedToId }),
    onSuccess: () => { invalidate(); toast.success('Issue assigned'); },
    onError,
  });
  const transition = useMutation({
    mutationFn: (status) =>
      api.post(`/issues/${id}/transition`, {
        status,
        note: note || undefined,
        resolutionNotes:
          status === 'RESOLVED' ? resolutionNotes : undefined,
      }),
    onSuccess: () => { invalidate(); toast.success('Status updated'); },
    onError,
  });
  const aiTriage = useMutation({
    mutationFn: () => api.post(`/issues/${id}/ai-triage`),
    onSuccess: () => { invalidate(); toast.success('Triage updated'); },
    onError,
  });
  const triage = useMutation({
    mutationFn: (data) => api.patch(`/issues/${id}`, data),
    onSuccess: () => { invalidate(); toast.success('AI triage complete'); },
    onError,
  });

  if (issueQuery.isPending) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="h-40 animate-pulse rounded-xl bg-card" />
      </div>
    );
  }
  if (issueQuery.isError) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-center">
        <p className="text-lg font-semibold">Issue not found</p>
        <Link to="/issues" className="mt-3 inline-block text-sm font-medium text-brand-700">
          ← Back to Issues
        </Link>
      </div>
    );
  }

  const issue = issueQuery.data.issue;
  const isAdmin = user?.role === 'ADMIN';
  const isAssignee = issue.assignedToId === user?.id;
  const allowed = (ISSUE_TRANSITIONS[issue.status] || []).filter((target) => {
    if (target === 'ASSIGNED') return false; // assignment uses the dropdown
    if (isAdmin) return true;
    return isAssignee && TECHNICIAN_TARGETS.includes(target);
  });
  const flowIndex =
    issue.status === 'WAITING_FOR_PARTS'
      ? FLOW.indexOf('MAINTENANCE_IN_PROGRESS')
      : issue.status === 'REOPENED'
        ? FLOW.indexOf('REPORTED')
        : FLOW.indexOf(issue.status);
  const busy = assign.isPending || transition.isPending || triage.isPending || aiTriage.isPending;

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <Link
        to="/issues"
        className="flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-brand-700"
      >
        <ArrowLeft size={16} /> Issues
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">{issue.title}</h1>
            <StatusPill status={issue.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            <span className="font-mono font-semibold">{issue.issueNumber}</span>{' '}
            · {issue.category} · Priority {labelize(issue.priority)} ·
            Reported {timeAgo(issue.createdAt)}
          </p>
        </div>
      </div>

      {/* Workflow stepper */}
      <div className="mt-6 rounded-xl border border-border bg-card px-5 py-4">
        <div className="flex items-center">
          {FLOW.map((status, i) => (
            <div key={status} className="flex flex-1 items-center last:flex-none">
              <div className="flex flex-col items-center">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                    i <= flowIndex
                      ? 'bg-brand-700 text-white'
                      : 'bg-surface text-muted'
                  }`}
                >
                  {i + 1}
                </span>
                <span
                  className={`mt-1.5 hidden text-center text-[11px] whitespace-nowrap sm:block ${
                    i === flowIndex ? 'font-semibold text-brand-700' : 'text-muted'
                  }`}
                >
                  {labelize(status)}
                </span>
              </div>
              {i < FLOW.length - 1 && (
                <div
                  className={`mx-2 mb-0 h-0.5 flex-1 sm:mb-5 ${
                    i < flowIndex ? 'bg-brand-700' : 'bg-border'
                  }`}
                />
              )}
            </div>
          ))}
        </div>
        {issue.status === 'WAITING_FOR_PARTS' && (
          <p className="mt-2 text-sm font-medium text-orange-600">
            Waiting for parts
          </p>
        )}
        {issue.status === 'REOPENED' && (
          <p className="mt-2 text-sm font-medium text-danger">Reopened</p>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="font-semibold">Report</h3>
            <p className="mt-2 text-sm leading-relaxed">{issue.description}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-muted">Reporter</p>
                <p className="font-medium">{issue.reporterName || 'Anonymous'}</p>
                {issue.reporterContact && (
                  <p className="text-muted">{issue.reporterContact}</p>
                )}
              </div>
              <div>
                <p className="text-muted">Asset</p>
                <Link
                  to={`/assets/${issue.asset.id}`}
                  className="font-medium text-brand-700 hover:underline"
                >
                  {issue.asset.name}
                </Link>
                <p className="flex items-center gap-1 text-muted">
                  <MapPin size={13} /> {issue.asset.location} ·{' '}
                  <span className="font-mono">{issue.asset.code}</span>
                </p>
              </div>
            </div>
            {issue.evidenceUrls?.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-3">
                {issue.evidenceUrls.map((url) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer">
                    <img
                      src={url}
                      alt="Evidence"
                      className="h-28 w-full rounded-xl object-cover"
                    />
                  </a>
                ))}
              </div>
            )}
            {issue.resolutionNotes && (
              <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3">
                <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
                  Resolution
                </p>
                <p className="mt-1 text-sm">{issue.resolutionNotes}</p>
                {issue.resolvedAt && (
                  <p className="mt-1 text-xs text-muted">
                    Resolved {formatDate(issue.resolvedAt)}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="font-semibold">Timeline</h3>
            <ol className="mt-4">
              {(issue.history || []).map((event, i, arr) => (
                <li key={event.id} className="relative flex gap-4 pb-5 last:pb-0">
                  {i < arr.length - 1 && (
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
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-semibold text-violet-800">
                <Sparkles size={17} /> AI Triage
              </h3>
              {isAdmin && (
                <button
                  onClick={() => aiTriage.mutate()}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-lg border border-violet-300 bg-white px-3 py-1.5 text-xs font-semibold text-violet-800 transition hover:border-violet-500 disabled:opacity-60"
                >
                  {aiTriage.isPending && (
                    <LoaderCircle size={13} className="animate-spin" />
                  )}
                  {issue.aiSummary ? 'Re-run AI' : 'Run AI'}
                </button>
              )}
            </div>
            {issue.aiSummary ? (
              <>
                <p className="mt-2 text-sm">{issue.aiSummary}</p>
                {issue.aiSafetyWarning && (
                  <p className="mt-2 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-danger">
                    <TriangleAlert size={16} className="mt-0.5 shrink-0" />
                    {issue.aiSafetyWarning}
                  </p>
                )}
                <p className="mt-3 text-sm">
                  Suggests{' '}
                  <strong>{issue.aiCategory}</strong> ·{' '}
                  <strong>{labelize(issue.aiPriority)}</strong> priority
                </p>
                {issue.aiPossibleCauses?.length > 0 && (
                  <>
                    <p className="mt-3 text-xs font-semibold tracking-wide text-muted uppercase">
                      Possible causes
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
                      {issue.aiPossibleCauses.map((cause) => (
                        <li key={cause}>{cause}</li>
                      ))}
                    </ul>
                  </>
                )}
                {isAdmin &&
                  (issue.aiCategory !== issue.category ||
                    issue.aiPriority !== issue.priority) && (
                    <button
                      onClick={() =>
                        triage.mutate({
                          category: issue.aiCategory,
                          priority: issue.aiPriority,
                        })
                      }
                      disabled={busy}
                      className="mt-3 w-full rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:opacity-60"
                    >
                      Apply AI suggestion
                    </button>
                  )}
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">
                No AI triage yet for this issue.
                {isAdmin ? ' Run it to get category, priority and causes.' : ''}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="font-semibold">Assignment</h3>
            <p className="mt-1 text-sm text-muted">
              {issue.assignedTo
                ? `Assigned to ${issue.assignedTo.name}`
                : 'Not assigned yet'}
            </p>
            {isAdmin && !['RESOLVED', 'CLOSED'].includes(issue.status) && (
              <AppSelect
                className="mt-3"
                value={issue.assignedToId || ''}
                disabled={busy}
                onValueChange={(v) => assign.mutate(v || null)}
                options={[
                  { value: '', label: '— Unassigned —' },
                  ...(technicians.data?.technicians || []).map((t) => ({
                    value: t.id,
                    label: `${t.name} (${t.email})`,
                  })),
                ]}
              />
            )}
          </div>

          {isAdmin && (
            <div className="rounded-xl border border-border bg-card p-5">
              <h3 className="font-semibold">Triage</h3>
              <p className="mt-1 text-xs text-muted">
                Human decision stays authoritative over AI suggestions.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted">Priority</label>
                  <AppSelect
                    className="mt-1"
                    value={issue.priority}
                    disabled={busy}
                    onValueChange={(v) => triage.mutate({ priority: v })}
                    options={ISSUE_PRIORITIES.map((p) => ({
                      value: p,
                      label: labelize(p),
                    }))}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted">Category</label>
                  <AppSelect
                    className="mt-1"
                    value={issue.category}
                    disabled={busy}
                    onValueChange={(v) => triage.mutate({ category: v })}
                    options={ISSUE_CATEGORIES.map((c) => ({
                      value: c,
                      label: c,
                    }))}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="font-semibold">Workflow</h3>
            {allowed.length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                {isAdmin
                  ? 'No further transitions from this status.'
                  : 'Only the assigned technician or an admin can move this issue.'}
              </p>
            ) : (
              <>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Note for the timeline (optional)"
                  className="mt-3 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
                />
                {allowed.includes('RESOLVED') && (
                  <textarea
                    rows={3}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Resolution notes — what was done to fix it? (required to resolve)"
                    className="mt-2 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
                  />
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {allowed.map((target) => (
                    <button
                      key={target}
                      disabled={busy}
                      onClick={() => transition.mutate(target)}
                      className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${
                        target === 'RESOLVED'
                          ? 'bg-brand-700 text-white hover:bg-brand-800'
                          : target === 'REOPENED' || target === 'CLOSED'
                            ? 'border border-border hover:border-red-300 hover:text-danger'
                            : 'border border-border hover:border-brand-700 hover:text-brand-700'
                      }`}
                    >
                      {transition.isPending && (
                        <LoaderCircle size={14} className="animate-spin" />
                      )}
                      {target === 'RESOLVED'
                        ? 'Mark Resolved'
                        : labelize(target)}
                    </button>
                  ))}
                </div>
              </>
            )}
            {actionError && (
              <p className="mt-3 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
                {actionError}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
