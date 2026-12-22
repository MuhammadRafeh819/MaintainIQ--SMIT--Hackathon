import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { FloatingInput } from '../../components/ui/floating-input.jsx';
import { Button } from '../../components/ui/button.jsx';
import { pluralize } from '../../lib/constants.js';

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

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get('/settings'),
  });
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (query.data?.settings && !form) setForm(query.data.settings);
  }, [query.data, form]);

  const save = useMutation({
    mutationFn: (data) => api.patch('/settings', data),
    onSuccess: () => {
      toast.success('Settings saved');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['settings-public'] });
    },
    onError: (err) => toast.error(err.message),
  });

  if (query.isPending || !form) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="h-64 animate-pulse rounded-xl bg-card" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-center">
        <p className="font-medium text-danger">Could not load settings</p>
        <button
          onClick={() => query.refetch()}
          className="mt-3 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface"
        >
          Retry
        </button>
      </div>
    );
  }

  const set = (key, value) => setForm({ ...form, [key]: value });

  // Locations come from registered assets; trim/collapse/case-insensitively
  // dedupe for display (merging counts) so junk variants don't multiply.
  const locations = (() => {
    const byKey = new Map();
    for (const loc of query.data.locations || []) {
      const name = String(loc.name).trim().replace(/\s+/g, ' ');
      if (!name) continue;
      const key = name.toLowerCase();
      const existing = byKey.get(key);
      if (existing) existing.count += loc.count;
      else byKey.set(key, { name, count: loc.count });
    }
    return [...byKey.values()].sort((a, b) => b.count - a.count);
  })();

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <h1 className="text-2xl font-bold">Settings</h1>
      <p className="mt-1 text-sm text-muted">
        Changes apply to labels and forms immediately.
      </p>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">Organisation</h2>
          <div className="mt-4 space-y-4">
            <div>
              <FloatingInput
                label="Organisation name"
                value={form.organisationName}
                onChange={(e) => set('organisationName', e.target.value)}
              />
              <p className="mt-1 text-xs text-muted">
                Printed at the top of every QR label.
              </p>
            </div>
            <FloatingInput
              label="Support phone"
              value={form.supportPhone || ''}
              onChange={(e) => set('supportPhone', e.target.value)}
            />
            <div>
              <FloatingInput
                label="Timezone"
                value={form.timezone}
                onChange={(e) => set('timezone', e.target.value)}
              />
              <p className="mt-1 text-xs text-muted">
                Used for dates across the app (e.g. Asia/Karachi).
              </p>
            </div>
            <div>
              <label className="text-sm font-medium">Public page message</label>
              <textarea
                rows={2}
                className={inputCls}
                value={form.publicMessage || ''}
                onChange={(e) => set('publicMessage', e.target.value)}
                placeholder="Shown on every QR asset page."
              />
            </div>
            <Button
              loading={save.isPending}
              loadingLabel="Saving…"
              className="px-5"
              onClick={() =>
                save.mutate({
                  organisationName: form.organisationName,
                  supportPhone: form.supportPhone || null,
                  timezone: form.timezone,
                  publicMessage: form.publicMessage || null,
                })
              }
            >
              Save organisation
            </Button>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">AI triage</h2>
          <p className="mt-1 text-xs text-muted">
            AI suggests, humans decide. These toggles control where
            suggestions appear.
          </p>
          <div className="mt-2">
            <Toggle
              label="AI issue triage on public report"
              hint="Title, category, priority, causes, safe checks"
              value={form.aiTriageEnabled}
              onChange={(v) => {
                set('aiTriageEnabled', v);
                save.mutate({ aiTriageEnabled: v });
              }}
            />
            <Toggle
              label="AI maintenance summary"
              hint="Generate a professional summary from an issue's maintenance record (admin / assigned technician)"
              value={form.aiSummaryEnabled}
              onChange={(v) => {
                set('aiSummaryEnabled', v);
                save.mutate({ aiSummaryEnabled: v });
              }}
            />
          </div>
          <p className="mt-3 text-xs text-muted">
            AI keys live on the server only — never in browser code. If AI is
            down, reporting still works with a manual form.
          </p>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">Asset categories</h2>
          <p className="mt-1 text-xs text-muted">
            Built-in category list (from app constants) with live asset
            counts. Prefix becomes part of the asset code; the asset form
            offers these categories.
          </p>
          <div className="mt-3 divide-y divide-border/60">
            {(query.data.categories || []).map((cat) => (
              <div
                key={cat.name}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <span>
                  <span className="mr-3 rounded bg-surface px-2 py-0.5 font-mono text-xs font-bold">
                    {cat.prefix}
                  </span>
                  {cat.name}
                </span>
                <span className="text-muted">{pluralize(cat.count, 'asset')}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">Locations</h2>
          <p className="mt-1 text-xs text-muted">
            Derived from registered assets (not a separate list) — add a
            location by registering an asset there; it then appears in the
            asset form and filters.
          </p>
          <div className="mt-3 divide-y divide-border/60">
            {locations.map((loc) => (
              <div
                key={loc.name}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <span>{loc.name}</span>
                <span className="text-muted">{pluralize(loc.count, 'asset')}</span>
              </div>
            ))}
            {locations.length === 0 && (
              <p className="py-3 text-sm text-muted">No locations yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
