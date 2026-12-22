import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { labelize } from '../../lib/constants.js';
import { Sheet } from '../../components/ui/dialog.jsx';
import { toast } from 'sonner';
import { AppSelect } from '../../components/ui/select.jsx';
import { Button } from '../../components/ui/button.jsx';

const TYPES = ['PREVENTIVE', 'CORRECTIVE', 'INSPECTION', 'REPAIR'];
const inputCls =
  'mt-1.5 w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20';

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (days) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

export default function MaintenanceDrawer({ asset, issueId, onClose }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    type: 'PREVENTIVE',
    title: '',
    description: '',
    partsUsed: '',
    cost: '',
    performedAt: today(),
    nextServiceDate: plusDays(90),
    technicianId: '',
  });
  const [errors, setErrors] = useState({});

  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api.get('/users/technicians'),
    enabled: user?.role === 'ADMIN',
  });

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const mutation = useMutation({
    mutationFn: () =>
      api.post('/maintenance', {
        assetId: asset.id,
        issueId: issueId || undefined,
        technicianId: form.technicianId || undefined,
        type: form.type,
        title: form.title,
        description: form.description || undefined,
        partsUsed: form.partsUsed || undefined,
        cost: form.cost ? Number(form.cost) : undefined,
        performedAt: form.performedAt,
        nextServiceDate:
          form.type === 'PREVENTIVE' ? form.nextServiceDate : undefined,
      }),
    onSuccess: () => {
      toast.success('Maintenance recorded');
      for (const key of [
        ['maintenance'],
        ['schedule'],
        ['asset', asset.id],
        ['assets'],
        ['asset-history', asset.id],
        ['dashboard-summary'],
        ['analytics'],
        ...(issueId ? [['issue', issueId], ['issues']] : []),
      ]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      onClose();
    },
    onError: (err) =>
      setErrors(err.fields || { root: err.message }),
  });

  const submit = (e) => {
    e.preventDefault();
    const next = {};
    if (form.title.trim().length < 4) next.title = 'Give the work a short title';
    if (!form.performedAt) next.performedAt = 'Performed date is required';
    if (
      form.type === 'PREVENTIVE' &&
      (!form.nextServiceDate || form.nextServiceDate <= form.performedAt)
    ) {
      next.nextServiceDate = 'Next service must be after the performed date';
    }
    setErrors(next);
    if (Object.keys(next).length === 0) mutation.mutate();
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={'Record Maintenance'}
      description={`${asset.name} · ${asset.code}`}
    >
        <form
          onSubmit={submit}
          className="space-y-4"
        >
          <div>
            <label className="text-sm font-medium">Type</label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, type }))}
                  className={`rounded-lg border px-2 py-2.5 text-xs font-semibold transition ${
                    form.type === type
                      ? 'border-brand-700 bg-brand-700 text-white'
                      : 'border-border hover:border-brand-700'
                  }`}
                >
                  {labelize(type)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-sm font-medium">Work done</label>
            <input
              className={inputCls}
              placeholder="Quarterly service and filter cleaning"
              value={form.title}
              onChange={set('title')}
            />
            {errors.title && (
              <p className="mt-1 text-xs text-danger">{errors.title}</p>
            )}
          </div>

          <div>
            <label className="text-sm font-medium">Details</label>
            <textarea
              rows={3}
              className={inputCls}
              placeholder="What was checked, cleaned, adjusted…"
              value={form.description}
              onChange={set('description')}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Parts used</label>
              <input
                className={inputCls}
                placeholder="Air filter, fuse"
                value={form.partsUsed}
                onChange={set('partsUsed')}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Cost (PKR)</label>
              <input
                type="number"
                min="0"
                className={inputCls}
                placeholder="0"
                value={form.cost}
                onChange={set('cost')}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium">Performed on</label>
              <input
                type="date"
                className={inputCls}
                value={form.performedAt}
                onChange={set('performedAt')}
              />
              {errors.performedAt && (
                <p className="mt-1 text-xs text-danger">{errors.performedAt}</p>
              )}
            </div>
            {form.type === 'PREVENTIVE' && (
              <div>
                <label className="text-sm font-medium">Next service</label>
                <input
                  type="date"
                  className={inputCls}
                  value={form.nextServiceDate}
                  onChange={set('nextServiceDate')}
                />
                {errors.nextServiceDate && (
                  <p className="mt-1 text-xs text-danger">
                    {errors.nextServiceDate}
                  </p>
                )}
              </div>
            )}
          </div>

          {user?.role === 'ADMIN' && (
            <div>
              <label className="text-sm font-medium">Performed by</label>
              <AppSelect
                className="mt-1.5"
                value={form.technicianId}
                onValueChange={(v) => setForm((f) => ({ ...f, technicianId: v }))}
                options={[
                  { value: '', label: 'External vendor' },
                  ...(technicians.data?.technicians || []).map((t) => ({
                    value: t.id,
                    label: t.speciality
                      ? `${t.name} — ${t.speciality}`
                      : t.name,
                  })),
                ]}
              />
              <p className="mt-1 text-xs text-muted">
                Pick the technician who did the work, or External vendor if
                an outside vendor performed it.
              </p>
            </div>
          )}

          {errors.root && (
            <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
              {errors.root}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition hover:bg-surface"
            >
              Cancel
            </button>
            <Button
              type="submit"
              loading={mutation.isPending}
              loadingLabel="Saving…"
              className="flex-1"
            >
              Save Record
            </Button>
          </div>
        </form>
    </Sheet>
  );
}
