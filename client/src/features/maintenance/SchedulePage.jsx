import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, LayoutGrid, List, Wrench } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/constants.js';
import StatusPill from '../../components/shared/StatusPill.jsx';
import MaintenanceDrawer from './MaintenanceDrawer.jsx';

const DUE_STYLES = {
  OVERDUE: 'bg-red-50 text-red-700 border-red-200',
  DUE_SOON: 'bg-amber-50 text-amber-700 border-amber-200',
  UPCOMING: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const dueLabel = (item) => {
  if (item.dueState === 'OVERDUE')
    return `Overdue by ${Math.abs(item.daysUntil)}d`;
  if (item.daysUntil === 0) return 'Due today';
  return `In ${item.daysUntil}d`;
};

export default function SchedulePage() {
  const [recordAsset, setRecordAsset] = useState(null);
  const [view, setView] = useState('list');

  const query = useQuery({
    queryKey: ['schedule'],
    queryFn: () => api.get('/maintenance/schedule'),
  });
  const items = query.data?.items || [];
  const summary = query.data?.summary || { overdue: 0, dueSoon: 0, upcoming: 0 };

  const due30 = items.filter(
    (i) => i.dueState !== 'OVERDUE' && i.daysUntil <= 30,
  );
  const groups = [
    { key: 'OVERDUE', title: 'Overdue', items: items.filter((i) => i.dueState === 'OVERDUE') },
    { key: 'DUE30', title: 'Due in next 30 days', items: due30 },
    { key: 'UPCOMING', title: 'Upcoming', items: items.filter((i) => i.dueState === 'UPCOMING' && i.daysUntil > 30) },
  ];
  const now = new Date();
  const monthDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const firstWeekday = new Date(now.getFullYear(), now.getMonth(), 1).getDay();

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Maintenance schedule</h1>
          <p className="mt-1 text-sm text-muted">
            {summary.overdue} overdue · {due30.length} due in next 30 days
          </p>
        </div>
        <div className="flex rounded-lg border border-border bg-card p-1">
          {[
            { value: 'list', label: 'List', icon: List },
            { value: 'calendar', label: 'Calendar', icon: LayoutGrid },
          ].map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              onClick={() => setView(value)}
              className={`flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
                view === value ? 'bg-brand-700 text-white' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-2xl font-bold text-red-700">{summary.overdue}</p>
          <p className="text-sm text-red-700">Overdue</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-2xl font-bold text-amber-700">{due30.length}</p>
          <p className="text-sm text-amber-700">Due in 30 days</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-2xl font-bold">{summary.upcoming}</p>
          <p className="text-sm text-muted">Upcoming</p>
        </div>
      </div>

      {query.isPending && (
        <div className="mt-6 space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-card" />
          ))}
        </div>
      )}

      {query.isError && (
        <div className="mt-6 rounded-xl border border-border bg-card px-5 py-10 text-center">
          <p className="font-medium text-danger">Could not load the schedule</p>
          <button
            onClick={() => query.refetch()}
            className="mt-3 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
          >
            Retry
          </button>
        </div>
      )}

      {query.isSuccess && items.length === 0 && (
        <div className="mt-6 rounded-xl border border-border bg-card px-5 py-12 text-center">
          <CalendarClock size={36} className="mx-auto text-muted" />
          <p className="mt-3 font-medium">No scheduled services</p>
          <p className="mt-1 text-sm text-muted">
            Set a next-service date on an asset and it will appear here.
          </p>
        </div>
      )}

      {view === 'calendar' && items.length > 0 && (
        <div className="mt-6 rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">
            {now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
          </h2>
          <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-xs text-muted">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <span key={d} className="py-1 font-semibold">{d}</span>
            ))}
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {Array.from({ length: monthDays }, (_, i) => i + 1).map((day) => {
              const due = items.filter((item) => {
                const d = new Date(item.nextServiceDate);
                return (
                  d.getFullYear() === now.getFullYear() &&
                  d.getMonth() === now.getMonth() &&
                  d.getDate() === day
                );
              });
              const isToday = day === now.getDate();
              return (
                <div
                  key={day}
                  className={`min-h-16 rounded-lg border p-1.5 text-left ${
                    isToday ? 'border-brand-700 bg-brand-50' : 'border-border/60'
                  }`}
                >
                  <span className="text-xs font-semibold">{day}</span>
                  {due.map((item) => (
                    <Link
                      key={item.id}
                      to={`/assets/${item.id}`}
                      className="mt-1 block truncate rounded bg-amber-100 px-1 py-0.5 text-[10px] font-medium text-amber-800"
                      title={item.name}
                    >
                      {item.name}
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted">
            Overdue items stay in the list view until serviced.
          </p>
        </div>
      )}

      {view === 'list' && groups.map(
        (group) =>
          group.items.length > 0 && (
            <div key={group.key} className="mt-8">
              <h2 className="font-semibold">
                {group.title}{' '}
                <span className="text-sm font-normal text-muted">
                  · {group.items.length} assets
                </span>
              </h2>
              <div className="mt-3 overflow-hidden rounded-xl border border-border bg-card">
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4 last:border-0"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/assets/${item.id}`}
                        className="font-medium hover:text-brand-700"
                      >
                        {item.name}
                      </Link>
                      <p className="mt-0.5 text-sm text-muted">
                        <span className="font-mono">{item.code}</span> ·{' '}
                        {item.location}
                        {item.assignedTechnician &&
                          ` · ${item.assignedTechnician.name}`}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        Last service {formatDate(item.lastServiceDate)} · Next{' '}
                        {formatDate(item.nextServiceDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill status={item.status} />
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${DUE_STYLES[item.dueState]}`}
                      >
                        {dueLabel(item)}
                      </span>
                      <button
                        onClick={() => setRecordAsset(item)}
                        className="flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-800"
                      >
                        <Wrench size={13} /> {item.dueState === 'OVERDUE' ? 'Schedule now' : 'Record service'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ),
      )}

      {recordAsset && (
        <MaintenanceDrawer
          asset={recordAsset}
          onClose={() => setRecordAsset(null)}
        />
      )}
    </div>
  );
}
