import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import {
  ASSET_CATEGORIES,
  ASSET_CONDITIONS,
  ASSET_STATUSES,
  labelize,
} from '../../lib/constants.js';
import { AppSelect } from '../../components/ui/select.jsx';
import { toast } from 'sonner';
import { Sheet } from '../../components/ui/dialog.jsx';

const schema = z
  .object({
    name: z.string().trim().min(2, 'Asset name is required'),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]*$/, 'Letters, numbers and dashes only')
      .optional(),
    category: z.enum(ASSET_CATEGORIES),
    location: z.string().trim().min(1, 'Location is required'),
    model: z.string().trim().max(120).optional(),
    serialNumber: z.string().trim().max(120).optional(),
    status: z.enum(ASSET_STATUSES),
    condition: z.enum(ASSET_CONDITIONS),
    assignedTechnicianId: z.string().optional(),
    lastServiceDate: z.string().optional(),
    nextServiceDate: z.string().optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine(
    (d) =>
      !d.lastServiceDate ||
      !d.nextServiceDate ||
      d.nextServiceDate >= d.lastServiceDate,
    {
      message: 'Next service cannot be before last service',
      path: ['nextServiceDate'],
    },
  );

const inputCls =
  'mt-1.5 w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20';

function Field({ label, error, children, hint }) {
  return (
    <div>
      <label className="text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

export default function AssetFormDrawer({ asset, onClose }) {
  const isEdit = Boolean(asset);
  const queryClient = useQueryClient();

  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api.get('/users/technicians'),
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      category: 'IT Equipment',
      status: 'OPERATIONAL',
      condition: 'GOOD',
    },
  });

  useEffect(() => {
    if (asset) {
      reset({
        name: asset.name,
        code: asset.code,
        category: asset.category,
        location: asset.location,
        model: asset.model || '',
        serialNumber: asset.serialNumber || '',
        status: asset.status,
        condition: asset.condition,
        assignedTechnicianId: asset.assignedTechnicianId || '',
        lastServiceDate: asset.lastServiceDate?.slice(0, 10) || '',
        nextServiceDate: asset.nextServiceDate?.slice(0, 10) || '',
        notes: asset.notes || '',
      });
    }
  }, [asset, reset]);

  const mutation = useMutation({
    mutationFn: (payload) =>
      isEdit
        ? api.patch(`/assets/${asset.id}`, payload)
        : api.post('/assets', payload),
    onSuccess: () => {
      toast.success(isEdit ? 'Asset updated' : 'Asset registered — QR is ready');
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['asset'] });
      onClose();
    },
    onError: (err) => {
      if (err.fields) {
        for (const [field, message] of Object.entries(err.fields)) {
          setError(field, { message });
        }
      } else {
        setError('root', { message: err.message });
      }
    },
  });

  const onSubmit = (values) => {
    const payload = {
      ...values,
      code: isEdit || !values.code ? undefined : values.code,
      model: values.model || undefined,
      serialNumber: values.serialNumber || undefined,
      notes: values.notes || undefined,
      assignedTechnicianId: values.assignedTechnicianId || null,
      lastServiceDate: values.lastServiceDate || undefined,
      nextServiceDate: values.nextServiceDate || undefined,
    };
    mutation.mutate(payload);
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={isEdit ? 'Edit Asset' : 'Register Asset'}
    >
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
        >
          <Field label="Asset name" error={errors.name?.message}>
            <input
              className={inputCls}
              placeholder="Classroom Projector 01"
              {...register('name')}
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field
              label="Asset code"
              error={errors.code?.message}
              hint={isEdit ? 'Code cannot change' : 'Blank = auto-generate'}
            >
              <input
                className={`${inputCls} font-mono disabled:bg-surface disabled:text-muted`}
                placeholder="ITEQ-RM12-1042"
                disabled={isEdit}
                {...register('code')}
              />
            </Field>
            <Field label="Category" error={errors.category?.message}>
              <Controller
                name="category"
                control={control}
                render={({ field: f }) => (
                  <AppSelect
                    className="mt-1.5"
                    value={f.value || ''}
                    onValueChange={f.onChange}
                    options={ASSET_CATEGORIES.map((c) => ({ value: c, label: c }))}
                  />
                )}
              />
            </Field>
          </div>

          <Field label="Location" error={errors.location?.message}>
            <input
              className={inputCls}
              placeholder="Room 12"
              {...register('location')}
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Model">
              <input className={inputCls} placeholder="Epson EB-X49" {...register('model')} />
            </Field>
            <Field label="Serial number" hint="Private — never on public page">
              <input className={inputCls} {...register('serialNumber')} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Status">
              <Controller
                name="status"
                control={control}
                render={({ field: f }) => (
                  <AppSelect
                    className="mt-1.5"
                    value={f.value || ''}
                    onValueChange={f.onChange}
                    options={ASSET_STATUSES.map((s) => ({ value: s, label: labelize(s) }))}
                  />
                )}
              />
            </Field>
            <Field label="Condition">
              <Controller
                name="condition"
                control={control}
                render={({ field: f }) => (
                  <AppSelect
                    className="mt-1.5"
                    value={f.value || ''}
                    onValueChange={f.onChange}
                    options={ASSET_CONDITIONS.map((c) => ({ value: c, label: labelize(c) }))}
                  />
                )}
              />
            </Field>
          </div>

          <Field label="Assigned technician">
            <Controller
                name="assignedTechnicianId"
                control={control}
                render={({ field: f }) => (
                  <AppSelect
                    className="mt-1.5"
                    value={f.value || ''}
                    onValueChange={f.onChange}
                    options={[{ value: '', label: '— Unassigned —' }, ...(technicians.data?.technicians || []).map((t) => ({ value: t.id, label: `${t.name} (${t.email})` }))]}
                  />
                )}
              />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Last service">
              <input type="date" className={inputCls} {...register('lastServiceDate')} />
            </Field>
            <Field label="Next service" error={errors.nextServiceDate?.message}>
              <input type="date" className={inputCls} {...register('nextServiceDate')} />
            </Field>
          </div>

          <Field label="Internal notes" hint="Private — never on public page">
            <textarea rows={3} className={inputCls} {...register('notes')} />
          </Field>

          {errors.root && (
            <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
              {errors.root.message}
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
            <button
              type="submit"
              disabled={isSubmitting || mutation.isPending}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
            >
              {mutation.isPending && (
                <LoaderCircle size={16} className="animate-spin" />
              )}
              {isEdit ? 'Save changes' : 'Register asset'}
            </button>
          </div>
        </form>
    </Sheet>
  );
}
