import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, List, Search, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  labelize,
  pluralize,
} from '../../lib/constants.js';
import { AppSelect } from '../../components/ui/select.jsx';
import { Segmented } from '../../components/ui/segmented.jsx';
import StatusPill from '../../components/shared/StatusPill.jsx';
import PriorityPill, { ageLabel } from '../../components/shared/PriorityPill.jsx';

const BOARD_COLUMNS = [
  { label: 'Reported', statuses: ['REPORTED', 'REOPENED'] },
  { label: 'Assigned', statuses: ['ASSIGNED'] },
  {
    label: 'In Progress',
    statuses: ['INSPECTION_STARTED', 'MAINTENANCE_IN_PROGRESS'],
  },
  { label: 'Waiting for Parts', statuses: ['WAITING_FOR_PARTS'] },
  { label: 'Resolved', statuses: ['RESOLVED', 'CLOSED'] },
];

export default function IssuesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';
  const [view, setView] = useState('list');
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [status, setStatus] = useState('');
  const [assignee, setAssignee] = useState('');

  const params = new URLSearchParams({ limit: '100' });
  if (search) params.set('search', search);
  if (priority) params.set('priority', priority);
  if (status) params.set('status', status);
  if (assignee) params.set('assignedToId', assignee);

  const issuesQuery = useQuery({
    queryKey: ['issues', params.toString()],
    queryFn: () => api.get(`/issues?${params}`),
  });
  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api.get('/users/technicians'),
    enabled: isAdmin,
  });
  const assign = useMutation({
    mutationFn: ({ issueId, assignedToId }) =>
      api.patch(`/issues/${issueId}/assign`, { assignedToId }),
    onSuccess: (_data, { issueId }) => {
      toast.success('Technician assigned');
      for (const key of [
        ['issues'],
        ['dashboard-summary'],
        ['asset-issues'],
        ['asset'],
        ['my-work'],
        ['users'],
        ['issue', issueId],
      ]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const issues = issuesQuery.data?.issues || [];
  const counts = issuesQuery.data?.counts;

  const assignControl = (issue) =>
    isAdmin && !issue.assignedTo && !['RESOLVED', 'CLOSED'].includes(issue.status) ? (
      <div className="w-48" onClick={(e) => e.stopPropagation()}>
        <AppSelect
          value=""
          placeholder={assign.isPending ? 'Assigning…' : 'Assign technician'}
          disabled={assign.isPending}
          onValueChange={(assignedToId) =>
            assign.mutate({ issueId: issue.id, assignedToId })
          }
          options={(technicians.data?.technicians || []).map((t) => ({
            value: t.id,
            label: t.speciality ? `${t.name} (${t.speciality})` : t.name,
          }))}
        />
      </div>
    ) : (
      <Link
        to={`/issues/${issue.id}`}
        className="text-sm font-medium text-brand-700"
        onClick={(e) => e.stopPropagation()}
      >
        Open
      </Link>
    );

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Issues</h1>
          <p className="mt-1 text-sm text-muted">
            {counts
              ? `${pluralize(counts.open, 'open issue')} · ${counts.criticalUnassigned} critical unassigned · ${counts.dueToday} due today`
              : 'Loading…'}
          </p>
        </div>
        <Segmented
          ariaLabel="Issues view"
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: 'List', icon: List },
            { value: 'board', label: 'Board', icon: LayoutGrid },
          ]}
        />
      </div>

      <div className="mt-6 flex flex-wrap gap-3 rounded-xl border border-border bg-card p-4">
        <div className={`search-expand relative min-w-56 flex-1 ${search ? 'is-filled' : ''}`}>
          <Search
            size={16}
            className="search-icon absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, issue number, asset…"
            className="w-full rounded-lg border border-border py-2.5 pr-3 pl-9 text-sm transition outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20"
          />
        </div>
        <AppSelect
          value={priority}
          onValueChange={setPriority}
          className="w-auto"
          options={[
            { value: '', label: 'All priorities' },
            ...ISSUE_PRIORITIES.map((p) => ({ value: p, label: labelize(p) })),
          ]}
        />
        <AppSelect
          value={status}
          onValueChange={setStatus}
          className="w-auto"
          options={[
            { value: '', label: 'All statuses' },
            ...ISSUE_STATUSES.map((s) => ({ value: s, label: labelize(s) })),
          ]}
        />
        <AppSelect
          value={assignee}
          onValueChange={setAssignee}
          className="w-auto"
          options={[
            { value: '', label: 'All assignees' },
            { value: 'unassigned', label: 'Unassigned' },
            ...(technicians.data?.technicians || []).map((t) => ({
              value: t.id,
              label: t.name,
            })),
          ]}
        />
      </div>

      {issuesQuery.isPending && (
        <div className="mt-4 space-y-3 rounded-xl border border-border bg-card px-5 py-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-surface" />
          ))}
        </div>
      )}

      {issuesQuery.isError && (
        <div className="mt-4 rounded-xl border border-border bg-card px-5 py-10 text-center">
          <p className="font-medium text-danger">Could not load issues</p>
          <button
            onClick={() => issuesQuery.refetch()}
            className="mt-3 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
          >
            Retry
          </button>
        </div>
      )}

      {issuesQuery.isSuccess && issues.length === 0 && (
        <div className="mt-4 rounded-xl border border-border bg-card px-5 py-12 text-center">
          <TriangleAlert size={36} className="mx-auto text-muted" />
          <p className="mt-3 font-medium">No issues match</p>
          <p className="mt-1 text-sm text-muted">
            Change the search or priority filter.
          </p>
        </div>
      )}

      {issues.length > 0 && view === 'list' && (
        <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs tracking-wide text-muted uppercase">
                  <th className="min-w-56 px-5 py-3 font-medium">Issue</th>
                  <th className="px-3 py-3 font-medium">Asset</th>
                  <th className="px-3 py-3 font-medium">Priority</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Assignee</th>
                  <th className="px-3 py-3 font-medium">Age</th>
                  <th className="px-5 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {issues.map((issue) => (
                  <tr
                    key={issue.id}
                    className={`cursor-pointer border-b border-border/60 transition last:border-0 hover:bg-surface ${
                      issue.priority === 'CRITICAL' &&
                      !['RESOLVED', 'CLOSED'].includes(issue.status)
                        ? 'bg-red-50/60'
                        : ''
                    }`}
                    onClick={() => navigate(`/issues/${issue.id}`)}
                  >
                    <td className="min-w-56 px-5 py-3.5">
                      <p className="font-medium break-words">{issue.title}</p>
                      <p className="font-mono text-xs text-muted">
                        {issue.issueNumber}
                      </p>
                    </td>
                    <td className="min-w-40 px-3 py-3.5 break-words text-muted">
                      {issue.asset.name}
                      <span className="block text-xs">{issue.asset.location}</span>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <PriorityPill priority={issue.priority} />
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <StatusPill status={issue.status} />
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap text-muted">
                      {issue.assignedTo?.name || 'Unassigned'}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap text-muted">
                      {ageLabel(issue.createdAt)}
                    </td>
                    <td className="px-5 py-3.5">{assignControl(issue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {issues.length > 0 && view === 'board' && (
        <div className="mt-4 grid gap-4 md:grid-cols-3 xl:grid-cols-5">
          {BOARD_COLUMNS.map((column) => {
            const columnIssues = issues.filter((i) =>
              column.statuses.includes(i.status),
            );
            return (
              <div
                key={column.label}
                className="rounded-xl border border-border bg-surface/60 p-3"
              >
                <h2 className="flex items-center justify-between px-1 text-sm font-semibold">
                  {column.label}
                  <span className="rounded-full bg-card px-2 py-0.5 text-xs text-muted">
                    {columnIssues.length}
                  </span>
                </h2>
                <div className="mt-3 space-y-2">
                  {columnIssues.map((issue) => (
                    <div
                      key={issue.id}
                      className={`cursor-pointer rounded-lg border bg-card p-3 shadow-sm transition hover:border-brand-700 ${
                        issue.priority === 'CRITICAL'
                          ? 'border-red-300'
                          : 'border-border'
                      }`}
                      onClick={() => navigate(`/issues/${issue.id}`)}
                    >
                      <PriorityPill priority={issue.priority} />
                      <p className="mt-2 text-sm font-medium">{issue.title}</p>
                      <p className="mt-1 text-xs text-muted">
                        {issue.asset.name} · {issue.asset.location}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-muted">
                        {issue.issueNumber} · {ageLabel(issue.createdAt)} ·{' '}
                        {issue.assignedTo?.name || 'Unassigned'}
                      </p>
                      <div className="mt-2">{assignControl(issue)}</div>
                    </div>
                  ))}
                  {columnIssues.length === 0 && (
                    <p className="px-1 py-3 text-xs text-muted">Nothing here.</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
