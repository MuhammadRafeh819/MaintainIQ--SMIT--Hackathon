import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, TriangleAlert } from 'lucide-react';
import { api } from '../../lib/api.js';
import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  labelize,
  timeAgo,
} from '../../lib/constants.js';
import { AppSelect } from '../../components/ui/select.jsx';
import StatusPill from '../../components/shared/StatusPill.jsx';

const selectCls =
  'rounded-lg border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-brand-700';

const PRIORITY_STYLES = {
  LOW: 'text-gray-500',
  MEDIUM: 'text-blue-600',
  HIGH: 'text-amber-600',
  CRITICAL: 'text-red-600',
};

export default function IssuesPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('');

  const params = new URLSearchParams({ limit: '50' });
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  if (category) params.set('category', category);
  if (priority) params.set('priority', priority);

  const query = useQuery({
    queryKey: ['issues', params.toString()],
    queryFn: () => api.get(`/issues?${params}`),
  });
  const issues = query.data?.issues || [];

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-2xl font-bold">Issues</h1>
      <p className="mt-1 text-sm text-muted">
Reports from QR scans — open one to assign and work it.
      </p>

      <div className="mt-6 flex flex-wrap gap-3 rounded-xl border border-border bg-card p-4">
        <div className="relative min-w-56 flex-1">
          <Search
            size={16}
            className="absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, issue number, or asset…"
            className="w-full rounded-lg border border-border py-2.5 pr-3 pl-9 text-sm outline-none focus:border-brand-700"
          />
        </div>
        <AppSelect
          value={status}
          onValueChange={setStatus}
          className="w-auto"
          options={[
            { value: '', label: 'All Status' },
            ...ISSUE_STATUSES.map((s) => ({ value: s, label: labelize(s) })),
          ]}
        />
        <AppSelect
          value={category}
          onValueChange={setCategory}
          className="w-auto"
          options={[
            { value: '', label: 'All Category' },
            ...ISSUE_CATEGORIES.map((c) => ({ value: c, label: c })),
          ]}
        />
        <AppSelect
          value={priority}
          onValueChange={setPriority}
          className="w-auto"
          options={[
            { value: '', label: 'All Priority' },
            ...ISSUE_PRIORITIES.map((p) => ({ value: p, label: labelize(p) })),
          ]}
        />
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="font-semibold">Issue Queue</h2>
          <span className="text-sm text-muted">
            {query.data?.pagination.total ?? 0} issues
          </span>
        </div>

        {query.isPending && (
          <div className="space-y-3 px-5 py-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-surface" />
            ))}
          </div>
        )}

        {query.isError && (
          <div className="px-5 py-10 text-center">
            <p className="font-medium text-danger">Could not load issues</p>
            <button
              onClick={() => query.refetch()}
              className="mt-3 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
            >
              Retry
            </button>
          </div>
        )}

        {query.isSuccess && issues.length === 0 && (
          <div className="px-5 py-12 text-center">
            <TriangleAlert size={36} className="mx-auto text-muted" />
            <p className="mt-3 font-medium">No issues match your filters</p>
            <p className="mt-1 text-sm text-muted">
              New QR reports will appear here automatically.
            </p>
          </div>
        )}

        {issues.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs tracking-wide text-muted uppercase">
                  <th className="px-5 py-3 font-medium">Issue</th>
                  <th className="px-3 py-3 font-medium">Asset</th>
                  <th className="px-3 py-3 font-medium">Category</th>
                  <th className="px-3 py-3 font-medium">Priority</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Reporter</th>
                  <th className="px-5 py-3 font-medium">Reported</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((issue) => (
                  <tr
                    key={issue.id}
                    onClick={() => navigate(`/issues/${issue.id}`)}
                    className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-surface"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-medium">{issue.title}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted">
                        {issue.issueNumber}
                        {issue.evidenceUrls?.length > 0 &&
                          ` · ${issue.evidenceUrls.length} photo${issue.evidenceUrls.length === 1 ? '' : 's'}`}
                      </p>
                    </td>
                    <td className="px-3 py-3.5">
                      <p>{issue.asset.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted">
                        {issue.asset.code}
                      </p>
                    </td>
                    <td className="px-3 py-3.5 text-muted">{issue.category}</td>
                    <td
                      className={`px-3 py-3.5 font-semibold ${PRIORITY_STYLES[issue.priority]}`}
                    >
                      {labelize(issue.priority)}
                    </td>
                    <td className="px-3 py-3.5">
                      <StatusPill status={issue.status} />
                    </td>
                    <td className="px-3 py-3.5 text-muted">
                      {issue.reporterName || 'Anonymous'}
                    </td>
                    <td className="px-5 py-3.5 text-muted">
                      {timeAgo(issue.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
