import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, MailPlus, Trash2, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatDate, labelize, pluralize } from '../../lib/constants.js';
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Sheet,
} from '../../components/ui/dialog.jsx';
import { toast } from 'sonner';
import { AppSelect } from '../../components/ui/select.jsx';
import { Button } from '../../components/ui/button.jsx';
import { AnimatePresence, motion } from 'motion/react';

const inputCls =
  'mt-1.5 w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20';

function InviteDrawer({ onClose }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: '', email: '', role: 'TECHNICIAN', speciality: 'General' });
  const [inviteLink, setInviteLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => api.post('/auth/invite', form),
    onSuccess: (data) => {
      toast.success('Invite created');
      setInviteLink(`${window.location.origin}${data.invitePath}`);
      for (const key of [['users'], ['technicians'], ['invites']]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: (err) =>
      setError(err.fields ? Object.values(err.fields).join(' ') : err.message),
  });

  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={'Invite user'}
    >
        <div className="space-y-4">
          {!inviteLink ? (
            <>
              <p className="text-sm text-muted">
                Accounts are invite-only. The person sets their own password
                from the link — nobody chooses their own role.
              </p>
              <div>
                <label className="text-sm font-medium">Full name</label>
                <input
                  className={inputCls}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ahmed Raza"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Email</label>
                <input
                  type="email"
                  className={inputCls}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="ahmed@example.com"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Speciality</label>
                <AppSelect
                  value={form.speciality}
                  onValueChange={(v) => setForm({ ...form, speciality: v })}
                  options={[
                    'General',
                    'IT / AV equipment',
                    'Electrical / Plumbing',
                    'HVAC',
                  ].map((x) => ({ value: x, label: x }))}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Role</label>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {['TECHNICIAN', 'ADMIN'].map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setForm({ ...form, role })}
                      className={`relative rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
                        form.role === role
                          ? 'border-brand-700 text-white'
                          : 'border-border hover:border-brand-700'
                      }`}
                    >
                      {form.role === role && (
                        <motion.span
                          layoutId="invite-role-pill"
                          className="absolute inset-0 rounded-lg bg-brand-700"
                          transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                        />
                      )}
                      <span className="relative z-10">{labelize(role)}</span>
                    </button>
                  ))}
                </div>
              </div>
              {error && (
                <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
                  {error}
                </p>
              )}
              <Button
                loading={mutation.isPending}
                loadingLabel="Creating invite…"
                disabled={!form.name || !form.email}
                onClick={() => mutation.mutate()}
                className="w-full py-3"
              >
                Create Invite Link
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted">
                Share this link with {form.name}. It expires in 7 days and
                works once. It will not be shown again.
              </p>
              <p className="rounded-lg bg-surface px-3.5 py-3 font-mono text-xs break-all">
                {inviteLink}
              </p>
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(inviteLink).catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-brand-800"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? 'Copied' : 'Copy Invite Link'}
              </button>
              <button
                onClick={onClose}
                className="w-full rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition hover:bg-surface"
              >
                Done
              </button>
            </>
          )}
        </div>
    </Sheet>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [resetLink, setResetLink] = useState(null);
  const resetLinkMutation = useMutation({
    mutationFn: (id) => api.post(`/auth/users/${id}/reset-link`),
    onSuccess: (data) =>
      setResetLink(`${window.location.origin}${data.resetPath}`),
    onError: (err) => toast.error(err.message),
  });
  const [actionError, setActionError] = useState('');

  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => api.get('/users'),
  });
  const invitesQuery = useQuery({
    queryKey: ['invites'],
    queryFn: () => api.get('/auth/invites'),
  });

  const invalidate = () => {
    for (const key of [['users'], ['technicians'], ['invites']]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
    setActionError('');
  };
  const onError = (err) => setActionError(err.message);

  const updateUser = useMutation({
    mutationFn: ({ id, data }) => api.patch(`/users/${id}`, data),
    onSuccess: () => {
      invalidate();
      toast.success('User updated');
      setDeactivateTarget(null);
    },
    onError,
  });
  const revokeInvite = useMutation({
    mutationFn: (id) => api.delete(`/auth/invites/${id}`),
    onSuccess: () => { toast.success('Invite revoked'); invalidate(); },
    onError,
  });

  const users = usersQuery.data?.users || [];
  const invites = invitesQuery.data?.invites || [];

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Users & technicians</h1>
          <p className="mt-1 text-sm text-muted">
            {users.filter((u) => u.isActive).length} active ·{' '}
            {pluralize(invites.length, 'invite')} pending
          </p>
        </div>
        <button
          onClick={() => setInviteOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
        >
          <MailPlus size={16} /> Invite User
        </button>
      </div>

      <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 px-5 py-4">
        <p className="font-semibold text-blue-900">No public self-registration</p>
        <p className="mt-1 text-sm text-blue-800">
          New accounts exist only through an admin invite. Role is set by the
          admin here and enforced by the API on every request — hiding a
          button is not security.
        </p>
      </div>

      {actionError && (
        <p className="mt-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
          {actionError}
        </p>
      )}

      <div className="mt-6 overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="font-semibold">Team ({users.length})</h2>
        </div>
        {usersQuery.isPending && (
          <div className="space-y-3 px-5 py-6">
            {[1, 2].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-surface" />
            ))}
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs tracking-wide text-muted uppercase">
                <th className="min-w-52 px-5 py-3 font-medium">User</th>
                <th className="px-3 py-3 font-medium">Speciality</th>
                <th className="px-3 py-3 font-medium">Open jobs</th>
                <th className="px-3 py-3 font-medium">Role</th>
                <th className="px-5 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const initials = user.name
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase();
                const isMe = user.id === me?.id;
                return (
                  <tr
                    key={user.id}
                    className="border-b border-border/60 last:border-0"
                  >
                    <td className="min-w-52 px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-950 text-xs font-bold text-white">
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium break-words">
                            {user.name}
                            {isMe && (
                              <span className="ml-2 text-xs text-muted">
                                (you)
                              </span>
                            )}
                            {!user.isActive && (
                              <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-gray-500">
                                Deactivated
                              </span>
                            )}
                          </p>
                          <p className="text-sm break-all text-muted">
                            {user.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap text-muted">
                      {user.speciality || '—'}
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap text-muted">
                      {user.role === 'TECHNICIAN'
                        ? pluralize(user.openJobs ?? 0, 'job')
                        : '—'}
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <AppSelect
                        className="w-auto py-2"
                        value={user.role}
                        disabled={isMe || updateUser.isPending}
                        onValueChange={(v) =>
                          updateUser.mutate({ id: user.id, data: { role: v } })
                        }
                        options={[
                          { value: 'TECHNICIAN', label: 'Technician' },
                          { value: 'ADMIN', label: 'Admin' },
                        ]}
                      />
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => resetLinkMutation.mutate(user.id)}
                          disabled={resetLinkMutation.isPending}
                          className="rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:border-brand-700 hover:text-brand-700 disabled:opacity-60"
                        >
                          Reset link
                        </button>
                        {!isMe &&
                          (user.isActive ? (
                            <button
                              onClick={() => setDeactivateTarget(user)}
                              className="rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:border-red-300 hover:text-danger"
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              onClick={() =>
                                updateUser.mutate({
                                  id: user.id,
                                  data: { isActive: true },
                                })
                              }
                              className="rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:border-brand-700 hover:text-brand-700"
                            >
                              Reactivate
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {invites.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="font-semibold">Pending Invites ({invites.length})</h2>
          </div>
          <div className="divide-y divide-border/60">
            <AnimatePresence initial={false}>
            {invites.map((invite) => (
              <motion.div
                key={invite.id}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
                transition={{ duration: 0.24, ease: 'easeOut' }}
                className="flex flex-wrap items-center justify-between gap-3 overflow-hidden px-5 py-4"
              >
                <div>
                  <p className="font-medium">{invite.name}</p>
                  <p className="text-sm text-muted">
                    {invite.email} · {labelize(invite.role)} · Expires{' '}
                    {formatDate(invite.expiresAt)}
                  </p>
                </div>
                <button
                  disabled={revokeInvite.isPending}
                  onClick={() => revokeInvite.mutate(invite.id)}
                  className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:border-red-300 hover:text-danger"
                >
                  <Trash2 size={14} /> Revoke
                </button>
              </motion.div>
            ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {[
          {
            title: 'Admin can',
            items: [
              'Register/edit/retire assets',
              'Assign & reassign issues',
              'Invite users, set roles',
              'View costs & analytics',
            ],
          },
          {
            title: 'Technician can',
            items: [
              'See only assigned jobs',
              'Inspect, repair, record parts/cost',
              'Upload evidence, resolve own issues',
              'Cannot edit other jobs or users',
            ],
          },
          {
            title: 'Public reporter can',
            items: [
              'View safe asset page via QR',
              'Report an issue, track its status',
              'No costs, serials or private notes',
              'No account, no admin access',
            ],
          },
        ].map((card) => (
          <div
            key={card.title}
            className="rounded-xl border border-border bg-card p-5"
          >
            <h2 className="font-semibold">{card.title}</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {card.items.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-700" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Dialog open={!!resetLink} onOpenChange={(open) => !open && setResetLink(null)}>
        <DialogContent>
          <DialogTitle>Password reset link</DialogTitle>
          <DialogDescription>
            Share this with the user. It works once, expires in 1 hour, and
            signing in everywhere else ends after the reset.
          </DialogDescription>
          <p className="mt-4 rounded-lg bg-surface px-3.5 py-3 font-mono text-xs break-all">
            {resetLink}
          </p>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(resetLink).catch(() => {});
              toast.success('Reset link copied');
            }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800"
          >
            <Copy size={15} /> Copy reset link
          </button>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deactivateTarget}
        onOpenChange={(open) => !open && setDeactivateTarget(null)}
        title={`Deactivate ${deactivateTarget?.name}?`}
        description="Their sessions end immediately and they cannot log in until reactivated."
        confirmLabel="Deactivate"
        danger
        loading={updateUser.isPending}
        onConfirm={() =>
          updateUser.mutateAsync({
            id: deactivateTarget.id,
            data: { isActive: false },
          })
        }
      />
      {inviteOpen && <InviteDrawer onClose={() => setInviteOpen(false)} />}
    </div>
  );
}
