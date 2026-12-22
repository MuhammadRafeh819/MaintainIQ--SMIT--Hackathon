import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Package, Plus, Printer, Search } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  ASSET_CATEGORIES,
  ASSET_CONDITIONS,
  ASSET_STATUSES,
  formatDate,
  labelize,
  pluralize,
} from '../../lib/constants.js';
import { AppSelect } from '../../components/ui/select.jsx';
import StatusPill from '../../components/shared/StatusPill.jsx';
import PriorityPill from '../../components/shared/PriorityPill.jsx';

function nextServiceLabel(asset) {
  if (!asset.nextServiceDate) return '—';
  const days = Math.floor(
    (new Date(asset.nextServiceDate) - Date.now()) / 86400000,
  );
  if (days < 0) return `Overdue ${Math.abs(days)}d`;
  return formatDate(asset.nextServiceDate);
}

export default function AssetsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [condition, setCondition] = useState('');
  const [selected, setSelected] = useState(new Set());

  const params = new URLSearchParams({ limit: '50', sort: 'updated_desc' });
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  if (category) params.set('category', category);
  if (location) params.set('location', location);
  if (condition) params.set('condition', condition);

  const assetsQuery = useQuery({
    queryKey: ['assets', params.toString()],
    queryFn: () => api.get(`/assets?${params}`),
  });
  const assets = assetsQuery.data?.assets || [];
  const summary = assetsQuery.data?.summary;
  // Trim/collapse/case-insensitively dedupe so junk variants
  // ("Room 12", " room  12 ") don't multiply in the filter.
  const locations = (() => {
    const seen = new Set();
    const out = [];
    for (const raw of assetsQuery.data?.locations || []) {
      const name = String(raw).trim().replace(/\s+/g, ' ');
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        out.push(name);
      }
    }
    return out;
  })();
  const hasFilters = search || status || category || location || condition;

  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setCategory('');
    setLocation('');
    setCondition('');
  };

  const toggleSelected = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Assets</h1>
          <p className="mt-1 text-sm text-muted">
            {summary
              ? `${pluralize(summary.total, 'asset')} · ${summary.operational} operational · ${summary.overdue} service overdue`
              : 'Loading register…'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              navigate(
                selected.size
                  ? `/assets/labels?ids=${[...selected].join(',')}`
                  : '/assets/labels',
              )
            }
            className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium transition hover:border-brand-700 hover:text-brand-700"
          >
            <Printer size={16} />
            QR label sheet ({selected.size} selected)
          </button>
          {user?.role === 'ADMIN' && (
            <Link
              to="/assets/new"
              className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
            >
              <Plus size={16} /> New asset
            </Link>
          )}
        </div>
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
            placeholder="Search name or code, e.g. ITEQ-RM12…"
            className="w-full rounded-lg border border-border py-2.5 pr-3 pl-9 text-sm transition outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20"
          />
        </div>
        <AppSelect
          value={status}
          onValueChange={setStatus}
          className="w-auto"
          options={[
            { value: '', label: 'All statuses' },
            ...ASSET_STATUSES.map((s) => ({ value: s, label: labelize(s) })),
          ]}
        />
        <AppSelect
          value={category}
          onValueChange={setCategory}
          className="w-auto"
          options={[
            { value: '', label: 'All categories' },
            ...ASSET_CATEGORIES.map((c) => ({ value: c, label: c })),
          ]}
        />
        <AppSelect
          value={location}
          onValueChange={setLocation}
          className="w-auto"
          options={[
            { value: '', label: 'All locations' },
            ...locations.map((l) => ({ value: l, label: l })),
          ]}
        />
        <AppSelect
          value={condition}
          onValueChange={setCondition}
          className="w-auto"
          options={[
            { value: '', label: 'All conditions' },
            ...ASSET_CONDITIONS.map((c) => ({ value: c, label: labelize(c) })),
          ]}
        />
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
        {assetsQuery.isPending && (
          <div className="space-y-3 px-5 py-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-surface" />
            ))}
          </div>
        )}

        {assetsQuery.isError && (
          <div className="px-5 py-10 text-center">
            <p className="font-medium text-danger">Could not load assets</p>
            <button
              onClick={() => assetsQuery.refetch()}
              className="mt-3 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
            >
              Retry
            </button>
          </div>
        )}

        {assetsQuery.isSuccess && assets.length === 0 && (
          <div className="px-5 py-12 text-center">
            <Package size={36} className="mx-auto text-muted" />
            <p className="mt-3 font-medium">
              {hasFilters
                ? 'No assets match these filters'
                : 'No assets yet'}
            </p>
            <p className="mt-1 text-sm text-muted">
              {hasFilters
                ? 'Try a different search term or clear the filters.'
                : 'Register your first asset and its QR label is generated automatically.'}
            </p>
            {hasFilters ? (
              <button
                onClick={clearFilters}
                className="mt-4 rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
              >
                Clear filters
              </button>
            ) : (
              user?.role === 'ADMIN' && (
                <Link
                  to="/assets/new"
                  className="mt-4 inline-block rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
                >
                  Add first asset
                </Link>
              )
            )}
          </div>
        )}

        {assets.length > 0 && (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs tracking-wide text-muted uppercase">
                    <th className="px-5 py-3 font-medium">Select</th>
                    <th className="min-w-48 px-3 py-3 font-medium">Asset</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium">Location</th>
                    <th className="px-3 py-3 font-medium">Condition</th>
                    <th className="px-3 py-3 font-medium">Next service</th>
                    <th className="px-5 py-3 font-medium">Open issues</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((asset) => {
                    const overdue =
                      asset.nextServiceDate &&
                      new Date(asset.nextServiceDate) < new Date() &&
                      asset.status !== 'RETIRED';
                    return (
                      <tr
                        key={asset.id}
                        className="cursor-pointer border-b border-border/60 transition last:border-0 hover:bg-surface"
                        onClick={() => navigate(`/assets/${asset.id}`)}
                      >
                        <td
                          className="px-5 py-3.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={selected.has(asset.id)}
                            onChange={() => toggleSelected(asset.id)}
                            aria-label={`Select ${asset.code} for QR labels`}
                          />
                        </td>
                        <td className="min-w-48 px-3 py-3.5">
                          <p className="font-medium break-words">{asset.name}</p>
                          <p className="font-mono text-xs text-muted">
                            {asset.code}
                          </p>
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <StatusPill status={asset.status} />
                        </td>
                        <td className="min-w-32 px-3 py-3.5 break-words text-muted">
                          {asset.location}
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap text-muted">
                          {labelize(asset.condition)}
                        </td>
                        <td
                          className={`px-3 py-3.5 whitespace-nowrap ${overdue ? 'font-semibold text-red-600' : 'text-muted'}`}
                        >
                          {nextServiceLabel(asset)}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="flex items-center gap-2">
                            <span className="font-semibold">
                              {asset.openIssues ?? 0}
                            </span>
                            {asset.hasCritical ? (
                              <PriorityPill priority="CRITICAL" />
                            ) : asset.hasHigh ? (
                              <PriorityPill priority="HIGH" />
                            ) : null}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-border/60 md:hidden">
              {assets.map((asset) => (
                <Link
                  key={asset.id}
                  to={`/assets/${asset.id}`}
                  className="block px-5 py-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{asset.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted">
                        {asset.code} · {asset.location}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {labelize(asset.condition)} · Next service{' '}
                        {nextServiceLabel(asset)} · {asset.openIssues ?? 0} open
                      </p>
                    </div>
                    <StatusPill status={asset.status} />
                  </div>
                </Link>
              ))}
            </div>
            <p className="border-t border-border px-5 py-3 text-xs text-muted">
              Showing {assets.length} of{' '}
              {pluralize(
                assetsQuery.data?.pagination.total ?? assets.length,
                'asset',
              )}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
