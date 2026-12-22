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
  timeAgo,
} from '../../lib/constants.js';
import { AppSelect } from '../../components/ui/select.jsx';
import StatusPill from '../../components/shared/StatusPill.jsx';
import AssetFormDrawer from './AssetFormDrawer.jsx';

const selectCls =
  'rounded-lg border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-brand-700';

export default function AssetsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [condition, setCondition] = useState('');
  const [sort, setSort] = useState('updated_desc');
  const [selected, setSelected] = useState(new Set());
  const [drawerOpen, setDrawerOpen] = useState(false);

  const params = new URLSearchParams({ limit: '50', sort });
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  if (category) params.set('category', category);
  if (condition) params.set('condition', condition);

  const assetsQuery = useQuery({
    queryKey: ['assets', params.toString()],
    queryFn: () => api.get(`/assets?${params}`),
  });
  const assets = assetsQuery.data?.assets || [];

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
            Register, search, and manage physical asset records.
          </p>
        </div>
        <div className="flex gap-2">
          {selected.size > 0 && (
            <button
              onClick={() =>
                navigate(`/assets/labels?ids=${[...selected].join(',')}`)
              }
              className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium transition hover:border-brand-700 hover:text-brand-700"
            >
              <Printer size={16} />
              QR Labels ({selected.size})
            </button>
          )}
          {user?.role === 'ADMIN' && (
            <button
              onClick={() => setDrawerOpen(true)}
              className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
            >
              <Plus size={16} /> New Asset
            </button>
          )}
        </div>
      </div>

      {/* Filter bar */}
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
            placeholder="Search by name, code, or location…"
            className="w-full rounded-lg border border-border py-2.5 pr-3 pl-9 text-sm outline-none focus:border-brand-700"
          />
        </div>
        <AppSelect
          value={status}
          onValueChange={setStatus}
          className="w-auto"
          options={[
            { value: '', label: 'All Status' },
            ...ASSET_STATUSES.map((s) => ({ value: s, label: labelize(s) })),
          ]}
        />
        <AppSelect
          value={category}
          onValueChange={setCategory}
          className="w-auto"
          options={[
            { value: '', label: 'All Category' },
            ...ASSET_CATEGORIES.map((c) => ({ value: c, label: c })),
          ]}
        />
        <AppSelect
          value={condition}
          onValueChange={setCondition}
          className="w-auto"
          options={[
            { value: '', label: 'All Condition' },
            ...ASSET_CONDITIONS.map((c) => ({ value: c, label: labelize(c) })),
          ]}
        />
        <AppSelect
          value={sort}
          onValueChange={setSort}
          className="w-auto"
          options={[
            { value: 'updated_desc', label: 'Recently Updated' },
            { value: 'created_desc', label: 'Newest' },
            { value: 'name_asc', label: 'Name A→Z' },
            { value: 'name_desc', label: 'Name Z→A' },
          ]}
        />
      </div>

      {/* Results */}
      <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h2 className="font-semibold">Asset Registry</h2>
          <span className="text-sm text-muted">
            {assetsQuery.data?.pagination.total ?? 0} assets
          </span>
        </div>

        {assetsQuery.isPending && (
          <div className="space-y-3 px-5 py-6">
            {[1, 2, 3].map((i) => (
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
            <p className="mt-3 font-medium">No assets match your filters</p>
            <p className="mt-1 text-sm text-muted">
              Try clearing the search, or register a new asset.
            </p>
          </div>
        )}

        {assets.length > 0 && (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs tracking-wide text-muted uppercase">
                    <th className="px-5 py-3 font-medium" />
                    <th className="px-3 py-3 font-medium">Code</th>
                    <th className="px-3 py-3 font-medium">Name</th>
                    <th className="px-3 py-3 font-medium">Category</th>
                    <th className="px-3 py-3 font-medium">Location</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium">Next Service</th>
                    <th className="px-5 py-3 font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((asset) => (
                    <tr
                      key={asset.id}
                      className="cursor-pointer border-b border-border/60 transition last:border-0 hover:bg-surface"
                      onClick={() => navigate(`/assets/${asset.id}`)}
                    >
                      <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selected.has(asset.id)}
                          onChange={() => toggleSelected(asset.id)}
                          aria-label={`Select ${asset.code} for QR labels`}
                        />
                      </td>
                      <td className="px-3 py-3.5 font-mono text-[13px] font-semibold">
                        {asset.code}
                      </td>
                      <td className="px-3 py-3.5 font-medium">{asset.name}</td>
                      <td className="px-3 py-3.5 text-muted">{asset.category}</td>
                      <td className="px-3 py-3.5 text-muted">{asset.location}</td>
                      <td className="px-3 py-3.5">
                        <StatusPill status={asset.status} />
                      </td>
                      <td className="px-3 py-3.5 text-muted">
                        {formatDate(asset.nextServiceDate)}
                      </td>
                      <td className="px-5 py-3.5 text-muted">
                        {timeAgo(asset.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="divide-y divide-border/60 md:hidden">
              {assets.map((asset) => (
                <Link key={asset.id} to={`/assets/${asset.id}`} className="block px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{asset.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted">
                        {asset.code} · {asset.location}
                      </p>
                    </div>
                    <StatusPill status={asset.status} />
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>

      {drawerOpen && <AssetFormDrawer onClose={() => setDrawerOpen(false)} />}
    </div>
  );
}
