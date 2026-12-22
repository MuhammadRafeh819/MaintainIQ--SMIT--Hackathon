import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import {
  ASSET_CATEGORIES,
  ASSET_CONDITIONS,
  labelize,
} from '../../lib/constants.js';
import { AppSelect } from '../../components/ui/select.jsx';
import { FloatingInput } from '../../components/ui/floating-input.jsx';
import { Button } from '../../components/ui/button.jsx';
import { useQrDataUrl } from '../../components/shared/QrCard.jsx';

const schema = z
  .object({
    name: z.string().trim().min(2, 'Asset name is required'),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]*$/, 'Letters, numbers and dashes only')
      .optional(),
    // Options come from settings when available (fallback: ASSET_CATEGORIES),
    // so accept any non-empty category string here; server validates.
    category: z.string().trim().min(1, 'Category is required'),
    location: z.string().trim().min(1, 'Building / area is required'),
    model: z.string().trim().max(120).optional(),
    serialNumber: z.string().trim().max(120).optional(),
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

function Field({ label, error, hint, children }) {
  return (
    <div>
      <label className="text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

const PREFIX = {
  HVAC: 'HVAC',
  Electrical: 'ELEC',
  Plumbing: 'PLUM',
  'IT Equipment': 'ITEQ',
  Furniture: 'FURN',
  Machinery: 'MACH',
  Vehicle: 'VEHI',
  'Safety Equipment': 'SAFE',
  Appliance: 'APPL',
  Other: 'GEN',
};

export default function AssetFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const assetQuery = useQuery({
    queryKey: ['asset', id],
    queryFn: () => api.get(`/assets/${id}`),
    enabled: isEdit,
  });
  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: () => api.get('/users/technicians'),
  });
  // Admin settings carry categories + locations; fall back to the public
  // subset (org name only) if the admin endpoint is unavailable.
  const settingsQuery = useQuery({
    queryKey: ['asset-form-settings'],
    queryFn: async () => {
      try {
        return await api.get('/settings');
      } catch {
        return api.get('/settings/public');
      }
    },
  });
  const settingsCategories = (settingsQuery.data?.categories || [])
    .map((c) => (typeof c === 'string' ? c : c?.name))
    .filter(Boolean);
  const categoryOptions = settingsCategories.length
    ? settingsCategories
    : ASSET_CATEGORIES;
  const locationOptions = (() => {
    const seen = new Set();
    const out = [];
    for (const loc of settingsQuery.data?.locations || []) {
      const name = (typeof loc === 'string' ? loc : loc?.name || '')
        .trim()
        .replace(/\s+/g, ' ');
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        out.push(name);
      }
    }
    return out;
  })();

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { category: 'IT Equipment', condition: 'GOOD' },
  });

  const asset = assetQuery.data?.asset;
  useEffect(() => {
    if (asset) {
      reset({
        name: asset.name,
        code: asset.code,
        category: asset.category,
        location: asset.location,
        model: asset.model || '',
        serialNumber: asset.serialNumber || '',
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
      isEdit ? api.patch(`/assets/${id}`, payload) : api.post('/assets', payload),
    onSuccess: async (data) => {
      toast.success(
        isEdit ? 'Asset updated' : 'Asset registered — QR is ready',
      );
      // Await the refetch before navigating: invalidating ['asset'] alone
      // only marks ['asset', id] stale, and with staleTime the detail page
      // mounts showing the cached (stale) model while it refetches.
      // refetchType:'all' also refetches the inactive detail query.
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['asset', data.asset.id],
          refetchType: 'all',
        }),
        queryClient.invalidateQueries({
          queryKey: ['asset-history', data.asset.id],
          refetchType: 'all',
        }),
        queryClient.invalidateQueries({ queryKey: ['assets'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['schedule'] }),
      ]);
      navigate(`/assets/${data.asset.id}`);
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
    mutation.mutate({
      ...values,
      location: values.location.trim().replace(/\s+/g, ' '),
      code: isEdit || !values.code ? undefined : values.code,
      model: values.model || undefined,
      serialNumber: values.serialNumber || undefined,
      notes: values.notes || undefined,
      assignedTechnicianId: values.assignedTechnicianId || null,
      lastServiceDate: values.lastServiceDate || undefined,
      nextServiceDate: values.nextServiceDate || undefined,
    });
  };

  const [name, category, location, code] = watch([
    'name',
    'category',
    'location',
    'code',
  ]);
  const previewCode =
    code ||
    `${PREFIX[category] || 'GEN'}-${(location || 'LOC')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, 6) || 'LOC'}-••••`;
  const qr = useQrDataUrl(
    asset
      ? `${window.location.origin}/a/${asset.publicId}`
      : `${window.location.origin}/a/preview`,
    240,
  );

  if (isEdit && assetQuery.isPending) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="h-64 animate-pulse rounded-xl bg-card" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <Link
        to="/assets"
        className="flex items-center gap-1.5 text-sm font-medium text-muted hover:text-brand-700"
      >
        <ArrowLeft size={16} /> Assets
      </Link>
      <h1 className="mt-3 text-2xl font-bold">
        {isEdit ? `Edit ${asset?.name || 'asset'}` : 'Register new asset'}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {isEdit
          ? 'Asset code and QR link stay locked — edits update the details and write a history entry.'
          : 'QR code and public page are created automatically on save.'}
      </p>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-6 grid items-start gap-4 lg:grid-cols-5"
      >
        <div className="space-y-4 lg:col-span-3">
          <Section title="1 · Basic information">
            <div>
              <FloatingInput label="Asset name *" {...register('name')} />
              {errors.name && (
                <p className="mt-1 text-xs text-danger">{errors.name.message}</p>
              )}
            </div>
            <Field label="Category *" error={errors.category?.message}>
              <Controller
                control={control}
                name="category"
                render={({ field }) => (
                  <AppSelect
                    value={field.value}
                    onValueChange={field.onChange}
                    options={[
                      ...new Set([
                        ...(field.value ? [field.value] : []),
                        ...categoryOptions,
                      ]),
                    ].map((c) => ({
                      value: c,
                      label: c,
                    }))}
                  />
                )}
              />
            </Field>
            <Field label="Brand / model" error={errors.model?.message}>
              <input className={inputCls} {...register('model')} />
            </Field>
            <Field
              label="Serial number (private)"
              error={errors.serialNumber?.message}
              hint="Shown internally. Serial number is never on the public page."
            >
              <input className={inputCls} {...register('serialNumber')} />
            </Field>
            <Field
              label={isEdit ? 'Asset code (locked)' : 'Asset code (optional)'}
              error={errors.code?.message}
              hint={
                isEdit
                  ? 'Code and QR link are locked — renaming never breaks printed labels.'
                  : 'Leave blank to auto-generate. Duplicate codes are rejected by the server.'
              }
            >
              <div className="relative">
                <input
                  className={`${inputCls} font-mono ${isEdit ? 'bg-surface text-muted' : ''}`}
                  disabled={isEdit}
                  placeholder={previewCode}
                  {...register('code')}
                />
                {isEdit && (
                  <Lock
                    size={15}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-muted"
                  />
                )}
              </div>
            </Field>
          </Section>

          <Section title="2 · Location">
            <div>
              <FloatingInput
                label="Building / area *"
                list="asset-location-options"
                {...register('location')}
              />
              <datalist id="asset-location-options">
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
              {locationOptions.length > 0 && !errors.location && (
                <p className="mt-1 text-xs text-muted">
                  Pick an existing location or type a new one.
                </p>
              )}
              {errors.location && (
                <p className="mt-1 text-xs text-danger">{errors.location.message}</p>
              )}
            </div>
          </Section>

          <Section title="3 · Condition & service">
            <Field label="Current condition" error={errors.condition?.message}>
              <Controller
                control={control}
                name="condition"
                render={({ field }) => (
                  <AppSelect
                    value={field.value}
                    onValueChange={field.onChange}
                    options={ASSET_CONDITIONS.map((c) => ({
                      value: c,
                      label: labelize(c),
                    }))}
                  />
                )}
              />
            </Field>
            <Field label="Responsible technician">
              <Controller
                control={control}
                name="assignedTechnicianId"
                render={({ field }) => (
                  <AppSelect
                    value={field.value || ''}
                    onValueChange={field.onChange}
                    options={[
                      { value: '', label: 'Unassigned' },
                      ...(technicians.data?.technicians || []).map((t) => ({
                        value: t.id,
                        label: t.speciality
                          ? `${t.name} — ${t.speciality}`
                          : t.name,
                      })),
                    ]}
                  />
                )}
              />
            </Field>
            <Field label="Last service date" error={errors.lastServiceDate?.message}>
              <input type="date" className={inputCls} {...register('lastServiceDate')} />
            </Field>
            <Field
              label="Next service due"
              error={errors.nextServiceDate?.message}
              hint="Reminder appears on Dashboard & Schedule before this date."
            >
              <input type="date" className={inputCls} {...register('nextServiceDate')} />
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="Internal notes (never public)"
                error={errors.notes?.message}
              >
                <textarea
                  rows={3}
                  className={inputCls}
                  placeholder="Purchased Aug 2024. Lamp hours ~2,100…"
                  {...register('notes')}
                />
              </Field>
            </div>
          </Section>

          {errors.root && (
            <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
              {errors.root.message}
            </p>
          )}

          <div className="flex gap-2">
            <Button
              type="submit"
              loading={isSubmitting || mutation.isPending}
              loadingLabel="Saving…"
              className="px-5"
            >
              {isEdit ? 'Save changes' : 'Save asset & generate QR'}
            </Button>
            <Link
              to={isEdit ? `/assets/${id}` : '/assets'}
              className="rounded-lg border border-border bg-card px-5 py-2.5 text-sm font-medium hover:bg-surface"
            >
              Cancel
            </Link>
          </div>
          {isEdit && (
            <p className="text-xs text-muted">
              Every edit writes a history entry. Retire instead of delete —
              history stays readable, public page shows “Retired”.
            </p>
          )}
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">Live preview</h2>
            <p className="mt-1 text-xs text-muted">
              This is exactly what gets printed and what the public sees.
            </p>
            <div className="mt-4 rounded-lg border border-dashed border-border p-4">
              <p className="text-[11px] font-bold tracking-widest text-brand-700 uppercase">
                {settingsQuery.data?.settings?.organisationName ||
                  settingsQuery.data?.organisationName ||
                  'SMIT Campus, Karachi'}
              </p>
              <div className="mt-2 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{name || 'Asset name'}</p>
                  <p className="font-mono text-xs text-muted">{previewCode}</p>
                  <p className="mt-1 text-xs text-muted">
                    {location || 'Location'}
                  </p>
                </div>
                {qr && (
                  <img
                    src={qr}
                    alt="QR preview"
                    className="aspect-square h-24 w-24 object-contain"
                  />
                )}
              </div>
              <p className="mt-2 text-center text-xs font-medium">
                Scan to report an issue
              </p>
            </div>
            <p className="mt-3 text-xs text-muted">
              Code format{' '}
              <span className="font-mono">CATEGORY-LOCATION-NUMBER</span>.
              Duplicate codes are rejected by the server.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
