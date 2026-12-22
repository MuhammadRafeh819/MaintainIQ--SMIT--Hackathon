import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  Copy,
  LoaderCircle,
  MapPin,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_TRANSITIONS,
  formatDate,
  formatMoney,
  labelize,
  pluralize,
  timeAgo,
} from '../../lib/constants.js';
import { AppSelect } from '../../components/ui/select.jsx';
import { Button } from '../../components/ui/button.jsx';
import { toast } from 'sonner';
import StatusPill from '../../components/shared/StatusPill.jsx';
import PriorityPill from '../../components/shared/PriorityPill.jsx';
import { ASSET_CONDITIONS } from '../../lib/constants.js';

// Main linear flow only. WAITING_FOR_PARTS is a paused branch on the
// Maintenance step, and REOPENED loops back to Reported — neither is a
// step of its own.
const FLOW = [
  'REPORTED',
  'ASSIGNED',
  'INSPECTION_STARTED',
  'MAINTENANCE_IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
];
const FLOW_LABELS = {
  REPORTED: 'Reported',
  ASSIGNED: 'Assigned',
  INSPECTION_STARTED: 'Inspection',
  MAINTENANCE_IN_PROGRESS: 'Maintenance',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};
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
  const [record, setRecord] = useState({
    findings: '',
    workPerformed: '',
    partsUsed: '',
    cost: '',
    timeSpentMinutes: '',
    finalCondition: 'GOOD',
    performedAt: new Date().toISOString().slice(0, 10),
    nextServiceDate: '',
  });
  const [recordErrors, setRecordErrors] = useState({});
  const [actionError, setActionError] = useState('');
  const [maintenanceSummary, setMaintenanceSummary] = useState(null);
  const [summaryCopied, setSummaryCopied] = useState(false);

  const issueQuery = useQuery({
    queryKey: ['issue', id],
    queryFn: () => api.get(`/issues/${id}`),
  });
  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api.get('/users/technicians'),
    enabled: user?.role === 'ADMIN',
  });
  const publicSettings = useQuery({
    queryKey: ['settings-public'],
    queryFn: () => api.get('/settings/public'),
  });

  const invalidate = (keys) => {
    for (const key of keys) {
      queryClient.invalidateQueries({ queryKey: key });
    }
    setNote('');
    setResolutionNotes('');
    setActionError('');
  };
  const invalidateAssign = () =>
    invalidate([
      ['issue', id],
      ['issues'],
      ['dashboard-summary'],
      ['asset-issues'],
      ['asset'],
      ['my-work'],
      ['users'],
    ]);
  const invalidateTransition = () =>
    invalidate([
      ['issue', id],
      ['issues'],
      ['my-work'],
      ['dashboard-summary'],
      ['assets'],
      ['asset'],
      ['asset-history'],
      ['maintenance'],
      ['schedule'],
      ['analytics'],
    ]);
  const onError = (err) =>
    setActionError(
      err.fields ? Object.values(err.fields).join(' ') : err.message,
    );

  const assign = useMutation({
    mutationFn: (assignedToId) =>
      api.patch(`/issues/${id}/assign`, { assignedToId }),
    onSuccess: () => { invalidateAssign(); toast.success('Issue assigned'); },
    onError,
  });
  const transition = useMutation({
    mutationFn: (status) =>
      api.post(`/issues/${id}/transition`, {
        status,
        note: note || undefined,
        resolutionNotes:
          status === 'RESOLVED'
            ? resolutionNotes || record.workPerformed
            : undefined,
        maintenance:
          status === 'RESOLVED'
            ? {
                findings: record.findings,
                workPerformed: record.workPerformed,
                partsUsed: record.partsUsed || undefined,
                cost: record.cost === '' ? undefined : Number(record.cost),
                timeSpentMinutes:
                  record.timeSpentMinutes === ''
                    ? undefined
                    : Number(record.timeSpentMinutes),
                finalCondition: record.finalCondition,
                performedAt: record.performedAt,
                nextServiceDate: record.nextServiceDate || undefined,
              }
            : undefined,
      }),
    onSuccess: () => { invalidateTransition(); toast.success('Status updated'); },
    onError,
  });
  const aiTriage = useMutation({
    mutationFn: () => api.post(`/issues/${id}/ai-triage`),
    onSuccess: () => {
      invalidate([['issue', id], ['issues'], ['dashboard-summary']]);
      toast.success('Triage updated');
    },
    onError,
  });
  const triage = useMutation({
    mutationFn: (data) => api.patch(`/issues/${id}`, data),
    onSuccess: () => {
      invalidate([['issue', id], ['issues'], ['dashboard-summary']]);
      toast.success('Triage updated');
    },
    onError,
  });
  const summaryMutation = useMutation({
    mutationFn: () => api.post(`/issues/${id}/maintenance-summary`),
    onSuccess: (data) => {
      setMaintenanceSummary(data);
      setSummaryCopied(false);
      toast.success('Maintenance summary ready');
    },
    onError: (err) => toast.error(err.message),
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
    issue.status === 'REOPENED'
      ? FLOW.indexOf('REPORTED')
      : issue.status === 'WAITING_FOR_PARTS'
        ? FLOW.indexOf('MAINTENANCE_IN_PROGRESS')
        : FLOW.indexOf(issue.status);
  const maintenanceRecords = issue.maintenanceRecords || [];
  const latestRecord = maintenanceRecords[0];
  const aiSummaryEnabled = publicSettings.data?.aiSummaryEnabled !== false;
  const urgencyDiffers =
    issue.reporterUrgency &&
    (issue.reporterUrgency !== issue.priority ||
      (issue.aiPriority && issue.reporterUrgency !== issue.aiPriority));
  const canResolve = allowed.includes('RESOLVED');
  const validateRecord = () => {
    const errs = {};
    if (!record.findings.trim()) errs.findings = 'Inspection findings are required';
    if (!record.workPerformed.trim())
      errs.workPerformed = 'Work performed is required';
    if (record.cost !== '' && Number(record.cost) < 0)
      errs.cost = 'Cost cannot be negative';
    if (
      record.nextServiceDate &&
      record.performedAt &&
      record.nextServiceDate < record.performedAt
    )
      errs.nextServiceDate =
        'Next service cannot be before the completion date';
    setRecordErrors(errs);
    return Object.keys(errs).length === 0;
  };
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
            <PriorityPill priority={issue.priority} />
            <StatusPill status={issue.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            <span className="font-mono font-semibold">{issue.issueNumber}</span>{' '}
            · {issue.asset.name} (
            <span className="font-mono">{issue.asset.code}</span>) ·{' '}
            {issue.asset.location} · Reported {timeAgo(issue.createdAt)}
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
                  {FLOW_LABELS[status]}
                </span>
                {status === 'MAINTENANCE_IN_PROGRESS' &&
                  issue.status === 'WAITING_FOR_PARTS' && (
                    <span className="mt-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-amber-700">
                      Paused · waiting for parts
                    </span>
                  )}
                {status === 'REPORTED' && issue.status === 'REOPENED' && (
                  <span className="mt-1 rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-danger">
                    Reopened
                  </span>
                )}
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
            Maintenance paused — waiting for parts. It resumes at the
            Maintenance step when parts arrive.
          </p>
        )}
        {issue.status === 'REOPENED' && (
          <p className="mt-2 text-sm font-medium text-danger">
            Reopened — back at the start of the flow for reassignment /
            inspection.
          </p>
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Reporter’s words</h3>
              <span className="text-xs text-muted">via QR public page</span>
            </div>
            <p className="mt-1 text-xs text-muted">
              {issue.reporterName || 'Anonymous'}
              {issue.reporterType ? ` (${issue.reporterType.toLowerCase()})` : ''}{' '}
              · {timeAgo(issue.createdAt)}
            </p>
            <blockquote className="mt-3 border-l-4 border-brand-700 bg-surface px-4 py-3 text-sm leading-relaxed italic">
              “{issue.description}”
            </blockquote>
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

          {canResolve && (
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Maintenance record</h3>
                <span className="text-xs font-medium text-amber-700">
                  Required before resolving
                </span>
              </div>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="text-sm font-medium">
                    Inspection findings *
                  </label>
                  <textarea
                    rows={3}
                    value={record.findings}
                    onChange={(e) =>
                      setRecord({ ...record, findings: e.target.value })
                    }
                    placeholder="What did you find on inspection?"
                    className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
                  />
                  {recordErrors.findings && (
                    <p className="mt-1 text-xs text-danger">
                      {recordErrors.findings}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-sm font-medium">Work performed *</label>
                  <textarea
                    rows={3}
                    value={record.workPerformed}
                    onChange={(e) =>
                      setRecord({ ...record, workPerformed: e.target.value })
                    }
                    placeholder="What was repaired or replaced? How was it tested?"
                    className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
                  />
                  {recordErrors.workPerformed && (
                    <p className="mt-1 text-xs text-danger">
                      {recordErrors.workPerformed}
                    </p>
                  )}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-sm font-medium">Parts used</label>
                    <input
                      value={record.partsUsed}
                      onChange={(e) =>
                        setRecord({ ...record, partsUsed: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">
                      Total cost (PKR)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={record.cost}
                      onChange={(e) =>
                        setRecord({ ...record, cost: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
                    />
                    {recordErrors.cost && (
                      <p className="mt-1 text-xs text-danger">
                        {recordErrors.cost}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="text-sm font-medium">
                      Time spent (minutes)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={record.timeSpentMinutes}
                      onChange={(e) =>
                        setRecord({
                          ...record,
                          timeSpentMinutes: e.target.value,
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Final condition</label>
                    <AppSelect
                      className="mt-1.5"
                      value={record.finalCondition}
                      onValueChange={(v) =>
                        setRecord({ ...record, finalCondition: v })
                      }
                      options={ASSET_CONDITIONS.map((c) => ({
                        value: c,
                        label: labelize(c),
                      }))}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">
                      Completion date
                    </label>
                    <input
                      type="date"
                      value={record.performedAt}
                      onChange={(e) =>
                        setRecord({ ...record, performedAt: e.target.value })
                      }
                      className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium">
                      Next service date
                    </label>
                    <input
                      type="date"
                      value={record.nextServiceDate}
                      onChange={(e) =>
                        setRecord({
                          ...record,
                          nextServiceDate: e.target.value,
                        })
                      }
                      className="mt-1.5 w-full rounded-lg border border-border px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
                    />
                    {recordErrors.nextServiceDate && (
                      <p className="mt-1 text-xs text-danger">
                        {recordErrors.nextServiceDate}
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted">
                  Evidence: {pluralize(issue.evidenceUrls?.length || 0, 'photo')}{' '}
                  attached from the report.
                </p>
                {(!record.findings.trim() || !record.workPerformed.trim()) && (
                  <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
                    <strong>Cannot resolve yet.</strong> Add inspection
                    findings and work performed first — an issue is never
                    resolved without a maintenance note.
                  </p>
                )}
                <Button
                  loading={transition.isPending}
                  loadingLabel="Resolving…"
                  disabled={busy && !transition.isPending}
                  className="px-5"
                  onClick={() => {
                    if (validateRecord()) transition.mutate('RESOLVED');
                  }}
                >
                  Resolve issue
                </Button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="font-semibold">Issue timeline</h3>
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
            {urgencyDiffers && (
              <p className="mt-2 rounded-lg bg-white/70 px-3 py-2 text-sm font-medium text-violet-900">
                Reporter urgency: {labelize(issue.reporterUrgency)} ·{' '}
                {issue.aiPriority
                  ? `AI priority: ${labelize(issue.aiPriority)}`
                  : `Final priority: ${labelize(issue.priority)}`}
              </p>
            )}
            {issue.aiSummary ? (
              <>
                <p className="mt-2 text-sm">{issue.aiSummary}</p>
                {issue.aiSafetyWarning && (
                  <p className="mt-2 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-danger">
                    <TriangleAlert size={16} className="mt-0.5 shrink-0" />
                    {issue.aiSafetyWarning}
                  </p>
                )}
                <dl className="mt-3 space-y-1.5 text-sm">
                  {issue.aiTitle && (
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">Title</dt>
                      <dd className="text-right font-medium">{issue.aiTitle}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Category</dt>
                    <dd className="font-medium">{issue.aiCategory}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Priority</dt>
                    <dd className="font-medium">
                      {labelize(issue.aiPriority)}
                    </dd>
                  </div>
                  {issue.aiConfidence !== null &&
                    issue.aiConfidence !== undefined && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">AI confidence</dt>
                        <dd className="font-medium">{issue.aiConfidence}%</dd>
                      </div>
                    )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Recurring?</dt>
                    <dd className="font-medium">
                      {issue.recurringCount > 1
                        ? `Yes — ${pluralize(issue.recurringCount, `${issue.category} issue`)} on this asset`
                        : 'No'}
                    </dd>
                  </div>
                </dl>
                {issue.aiSafeChecks?.length > 0 && (
                  <>
                    <p className="mt-3 text-xs font-semibold tracking-wide text-muted uppercase">
                      Safe first checks
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
                      {issue.aiSafeChecks.map((check) => (
                        <li key={check}>{check}</li>
                      ))}
                    </ul>
                  </>
                )}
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

          {maintenanceRecords.length > 0 && (
            <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 font-semibold text-violet-800">
                  <Sparkles size={17} /> AI maintenance summary
                </h3>
                {maintenanceSummary?.source && (
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                    {['fallback', 'template'].includes(maintenanceSummary.source)
                      ? 'smart rules'
                      : maintenanceSummary.source}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted">
                Based on {pluralize(maintenanceRecords.length, 'maintenance record')}
                {latestRecord
                  ? ` · latest ${formatDate(latestRecord.performedAt)}`
                  : ''}
                {latestRecord?.performedBy || latestRecord?.technician?.name
                  ? ` · ${latestRecord.performedBy || latestRecord.technician.name}`
                  : ''}
                {latestRecord?.cost != null && Number(latestRecord.cost) > 0
                  ? ` · ${formatMoney(latestRecord.cost)}`
                  : ''}
              </p>
              {!aiSummaryEnabled ? (
                <p className="mt-3 rounded-lg bg-white/70 px-3 py-2 text-sm text-muted">
                  AI maintenance summary is turned off in Settings.
                </p>
              ) : isAdmin || isAssignee ? (
                <>
                  {maintenanceSummary?.summary && (
                    <p className="mt-3 rounded-lg bg-white/70 px-3.5 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                      {maintenanceSummary.summary}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      loading={summaryMutation.isPending}
                      loadingLabel="Generating…"
                      onClick={() => summaryMutation.mutate()}
                      className="bg-violet-700 hover:bg-violet-800"
                    >
                      {maintenanceSummary
                        ? 'Regenerate summary'
                        : 'Generate maintenance summary'}
                    </Button>
                    {maintenanceSummary?.summary && (
                      <button
                        onClick={async () => {
                          await navigator.clipboard
                            .writeText(maintenanceSummary.summary)
                            .catch(() => {});
                          setSummaryCopied(true);
                          setTimeout(() => setSummaryCopied(false), 2000);
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-violet-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-violet-800 transition hover:border-violet-500"
                      >
                        {summaryCopied ? <Check size={15} /> : <Copy size={15} />}
                        {summaryCopied ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  Only an admin or the assigned technician can generate the
                  summary.
                </p>
              )}
            </div>
          )}

          <div className="rounded-xl border border-border bg-card p-5">
            <h3 className="font-semibold">Assignment</h3>
            <p className="mt-1 text-sm text-muted">
              {issue.assignedTo
                ? `Assigned to ${issue.assignedTo.name}`
                : 'Not assigned yet'}
            </p>
            {!issue.assignedTo &&
              ['HIGH', 'CRITICAL'].includes(issue.priority) && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  Critical/high issues should be owned within 1 hour
                </p>
              )}
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Reported by</dt>
                <dd className="font-medium">
                  {issue.reporterName || 'Anonymous'}
                  {issue.reporterType ? ` (${issue.reporterType.toLowerCase()})` : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Reporter contact</dt>
                <dd className="font-medium">
                  {issue.reporterContact || 'Hidden from public'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Asset status</dt>
                <dd>
                  <StatusPill status={issue.asset.status} />
                </dd>
              </div>
            </dl>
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
                  <p className="mt-2 text-xs text-muted">
                    Resolve from the maintenance record form — findings and
                    work performed are required.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {allowed.filter((t) => t !== 'RESOLVED').map((target) => (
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
