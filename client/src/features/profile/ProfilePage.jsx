import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';

const inputCls =
  'mt-1.5 w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20';

function Toggle({ label, hint, value, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border/60 py-3.5 last:border-0">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        onClick={() => onChange(!value)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          value ? 'bg-brand-700' : 'bg-gray-300'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
            value ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}

export default function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [prefs, setPrefs] = useState(null);

  const summary = useQuery({
    queryKey: ['my-summary'],
    queryFn: () => api.get('/auth/me/summary'),
  });

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone || '');
      setPrefs(
        user.notificationPrefs || {
          newJob: true,
          critical: true,
          serviceDue: false,
        },
      );
    }
  }, [user]);

  const save = useMutation({
    mutationFn: (data) => api.patch('/auth/me', data),
    onSuccess: async () => {
      toast.success('Profile saved');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      if (refreshUser) await refreshUser();
    },
    onError: (err) => toast.error(err.message),
  });

  if (!user) return null;
  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const stats = summary.data?.summary;

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-2xl font-bold">My profile</h1>
      <p className="mt-1 text-sm text-muted">
        {user.name} · {user.role === 'ADMIN' ? 'Admin' : 'Technician'}
        {user.speciality ? ` (${user.speciality})` : ''}
      </p>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-navy-950 text-lg font-bold text-white">
              {initials}
            </span>
            <div>
              <p className="text-lg font-semibold">{user.name}</p>
              <p className="text-sm text-muted">
                {user.role === 'ADMIN' ? 'Admin' : 'Technician'}
                {user.speciality ? ` · ${user.speciality}` : ''}
              </p>
            </div>
          </div>
          <div className="mt-5 space-y-4">
            <div>
              <label className="text-sm font-medium">Full name</label>
              <input
                className={inputCls}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Work email</label>
              <input className={`${inputCls} bg-surface text-muted`} value={user.email} disabled />
              <p className="mt-1 text-xs text-muted">
                Email changes go through admin.
              </p>
            </div>
            <div>
              <label className="text-sm font-medium">Phone</label>
              <input
                className={inputCls}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0300-0000000"
              />
            </div>
            <div>
              <label className="text-sm font-medium">Role</label>
              <input
                className={`${inputCls} bg-surface text-muted`}
                value={user.role === 'ADMIN' ? 'Admin' : 'Technician'}
                disabled
              />
              <p className="mt-1 text-xs text-muted">
                Set by admin invite — not self-editable.
              </p>
            </div>
            <button
              onClick={() => save.mutate({ name, phone: phone || null })}
              disabled={save.isPending || name.trim().length < 2}
              className="flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              {save.isPending && (
                <LoaderCircle size={16} className="animate-spin" />
              )}
              Save profile
            </button>
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Notifications</h2>
            {prefs && (
              <div className="mt-2">
                <Toggle
                  label="New job assigned to me"
                  hint="Email + in-app"
                  value={prefs.newJob}
                  onChange={(v) => {
                    const next = { ...prefs, newJob: v };
                    setPrefs(next);
                    save.mutate({ notificationPrefs: next });
                  }}
                />
                <Toggle
                  label="Critical issue in my speciality"
                  hint="Immediate alert"
                  value={prefs.critical}
                  onChange={(v) => {
                    const next = { ...prefs, critical: v };
                    setPrefs(next);
                    save.mutate({ notificationPrefs: next });
                  }}
                />
                <Toggle
                  label="Service due reminders"
                  hint="3 days before due date"
                  value={prefs.serviceDue}
                  onChange={(v) => {
                    const next = { ...prefs, serviceDue: v };
                    setPrefs(next);
                    save.mutate({ notificationPrefs: next });
                  }}
                />
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">My work summary</h2>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {[
                { label: 'Open jobs', value: stats?.openJobs ?? '—' },
                { label: 'Resolved (90 days)', value: stats?.resolved90 ?? '—' },
                {
                  label: 'Avg. resolution',
                  value:
                    stats?.avgResolutionDays !== null &&
                    stats?.avgResolutionDays !== undefined
                      ? `${stats.avgResolutionDays} days`
                      : '—',
                },
                {
                  label: 'Reopen rate',
                  value:
                    stats?.reopenRate !== undefined
                      ? `${stats.reopenRate}%`
                      : '—',
                },
              ].map((item) => (
                <div key={item.label}>
                  <p className="text-sm text-muted">{item.label}</p>
                  <p className="mt-1 text-2xl font-bold">{item.value}</p>
                </div>
              ))}
            </div>
            {user.role === 'TECHNICIAN' && (
              <Link
                to="/my-work"
                className="mt-4 inline-block rounded-lg border border-border px-4 py-2 text-sm font-medium hover:border-brand-700 hover:text-brand-700"
              >
                Open My Work
              </Link>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Security</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                to="/forgot-password"
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:border-brand-700 hover:text-brand-700"
              >
                Change password
              </Link>
              <button
                onClick={async () => {
                  await logout();
                  navigate('/login', { replace: true });
                }}
                className="flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:border-red-300 hover:text-danger"
              >
                <LogOut size={15} /> Sign out
              </button>
            </div>
            <p className="mt-3 text-xs text-muted">
              Password reset ends all other sessions.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
