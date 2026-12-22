import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, MapPin, SearchX, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { formatDate, labelize, timeAgo } from '../../lib/constants.js';
import { usePublicSettings } from '../../lib/useSettings.js';
import StatusPill from '../../components/shared/StatusPill.jsx';
import { CheckmarkDraw } from '../../components/ui/checkmark-draw.jsx';
import { Button } from '../../components/ui/button.jsx';

const STEPS = [
  { key: 'reported', label: 'Reported' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'inspection', label: 'Inspection' },
  { key: 'repair', label: 'Repair' },
  { key: 'resolved', label: 'Resolved' },
];

const STEP_INDEX = {
  REPORTED: 0,
  REOPENED: 0,
  ASSIGNED: 1,
  INSPECTION_STARTED: 2,
  MAINTENANCE_IN_PROGRESS: 3,
  WAITING_FOR_PARTS: 3,
  RESOLVED: 4,
  CLOSED: 4,
};

export default function TrackingPage() {
  const { issueNumber } = useParams();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [reason, setReason] = useState('');

  const query = useQuery({
    queryKey: ['track', issueNumber],
    queryFn: () => api.get(`/public/track/${issueNumber}`),
    retry: false,
  });

  // Org timezone for formatDate; public page, no auth dependency.
  // (Hooks audit: every hook in this component runs above the early
  // returns below — cold load is safe.)
  usePublicSettings();

  const reopen = useMutation({
    mutationFn: () =>
      api.post(`/public/track/${issueNumber}/reopen`, { reason }),
    onSuccess: () => {
      toast.success('Issue reopened — team notified');
      queryClient.invalidateQueries({ queryKey: ['track', issueNumber] });
    },
    onError: (err) => toast.error(err.message),
  });

  if (query.isPending) {
    return (
      <div className="mx-auto max-w-md px-5 py-10">
        <div className="h-64 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }

  if (query.isError || !query.data?.issue) {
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
  const stepIndex = STEP_INDEX[issue.status] ?? 0;
  const resolvedAt = issue.resolvedAt ? new Date(issue.resolvedAt) : null;
  const canReopen =
    ['RESOLVED', 'CLOSED'].includes(issue.status) &&
    (!resolvedAt || Date.now() - resolvedAt.getTime() <= 14 * 86400000);
  const firstName = issue.assignedTo?.name?.split(' ')[0];

  const stepHint = (index) => {
    if (index === 0)
      return `${formatDate(issue.createdAt)} · AI triage confirmed by you`;
    if (index === 1)
      return firstName
        ? `Assigned to ${firstName}`
        : 'Technician assign hoga jald';
    if (index === 2) return 'Technician will update after checking';
    if (index === 3)
      return issue.status === 'WAITING_FOR_PARTS'
        ? 'Parts ka intezar hai'
        : 'Parts and work will appear here';
    if (index === 4)
      return issue.resolutionNotes
        ? issue.resolutionNotes
        : 'You will get a message when it is fixed';
    return '';
  };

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
        <p className="text-xs font-semibold tracking-widest text-muted uppercase">
          Your issue number
        </p>
        <div className="mt-1 flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-lg font-bold">{issue.issueNumber}</p>
            <h1 className="mt-1 text-xl leading-tight font-bold">
              {issue.title}
            </h1>
          </div>
          <StatusPill status={issue.status} />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-sm text-muted">
          <MapPin size={15} />
          {issue.asset.name} · {issue.asset.location} ·{' '}
          <span className="font-mono">{issue.asset.code}</span>
        </p>
        <p className="mt-1 text-sm text-muted">
          Category: {issue.category} · Priority: {labelize(issue.priority)} ·
          Updated {timeAgo(issue.updatedAt)}
        </p>

        {['RESOLVED', 'CLOSED'].includes(issue.status) && (
          <div className="mt-6 flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3">
            <CheckmarkDraw size={40} />
            <div>
              <p className="text-sm font-semibold text-emerald-800">
                {issue.status === 'CLOSED' ? 'Closed — shukriya!' : 'Resolved — theek ho gaya!'}
              </p>
              <p className="text-xs text-emerald-700">
                {issue.resolutionNotes || 'Maintenance team ne issue resolve kar diya hai.'}
              </p>
            </div>
          </div>
        )}

        <h2 className="mt-6 text-sm font-semibold">Track progress</h2>
        <ol className="mt-3">
          {STEPS.map((step, i) => (
            <li key={step.key} className="relative flex gap-4 pb-5 last:pb-0">
              {i < STEPS.length - 1 && (
                <span
                  className={`absolute top-6 left-[11px] h-full w-0.5 ${
                    i < stepIndex ? 'bg-brand-700' : 'bg-border'
                  }`}
                />
              )}
              <span
                className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  i <= stepIndex
                    ? 'bg-brand-700 text-white'
                    : 'bg-surface text-muted'
                }`}
              >
                {i < stepIndex ? <Check size={13} /> : i + 1}
              </span>
              <div>
                <p
                  className={`text-sm ${i === stepIndex ? 'font-semibold text-brand-700' : 'font-medium'}`}
                >
                  {step.label}
                  {i === 1 && firstName && stepIndex >= 1
                    ? ` to ${firstName}`
                    : ''}
                </p>
                <p className="text-xs text-muted">{stepHint(i)}</p>
              </div>
            </li>
          ))}
        </ol>

        <button
          onClick={async () => {
            await navigator.clipboard
              .writeText(window.location.href)
              .catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold hover:border-brand-700 hover:text-brand-700"
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
          {copied ? 'Copied' : 'Copy tracking link'}
        </button>

        {canReopen && (
          <div className="mt-5 rounded-xl bg-amber-50 px-4 py-4">
            <p className="text-sm font-semibold text-amber-900">
              Masla wapas aa gaya?
            </p>
            <p className="mt-1 text-xs text-amber-800">
              If the problem returns, reopen from this same link within 14
              days — history stays connected instead of a duplicate report.
            </p>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Kya hua dobara? (optional)"
              className="mt-3 w-full rounded-lg border border-amber-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-700"
            />
            <Button
              loading={reopen.isPending}
              loadingLabel="Reopening…"
              onClick={() => reopen.mutate()}
              className="mt-3 w-full rounded-xl bg-amber-600 py-3 hover:bg-amber-700"
            >
              Reopen issue
            </Button>
          </div>
        )}
      </div>

      <Link
        to={`/a/${issue.asset.publicId}`}
        className="mt-5 block text-center text-sm font-medium text-brand-700"
      >
        Back to asset page
      </Link>
    </div>
  );
}
