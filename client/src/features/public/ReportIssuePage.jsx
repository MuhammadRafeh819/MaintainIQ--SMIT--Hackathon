import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Camera,
  Check,
  CircleCheck,
  Copy,
  LoaderCircle,
  MapPin,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react';
import { AppSelect } from '../../components/ui/select.jsx';
import { api } from '../../lib/api.js';
import { ISSUE_CATEGORIES, labelize } from '../../lib/constants.js';
import StatusPill from '../../components/shared/StatusPill.jsx';

const STEPS = ['Problem', 'Evidence', 'Your Details', 'Review'];
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const inputCls =
  'mt-1.5 w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20';

export default function ReportIssuePage() {
  const { publicId } = useParams();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    category: '',
    title: '',
    description: '',
    severity: 'MEDIUM',
    reporterName: '',
    reporterContact: '',
  });
  const [photos, setPhotos] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [ai, setAi] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const assetQuery = useQuery({
    queryKey: ['public-asset', publicId],
    queryFn: () => api.get(`/public/assets/${publicId}`),
    retry: false,
  });

  if (assetQuery.isPending) {
    return (
      <div className="mx-auto max-w-md px-5 py-10">
        <div className="h-64 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }
  if (assetQuery.isError) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-5 text-center">
        <TriangleAlert size={40} className="text-warning" />
        <h1 className="mt-4 text-xl font-bold">Asset not found</h1>
        <p className="mt-2 text-sm text-muted">
          This QR code does not match any registered asset.
        </p>
      </div>
    );
  }

  const asset = assetQuery.data.asset;

  useEffect(() => {
    if (step !== 3 || ai || aiLoading) return;
    setAiLoading(true);
    api
      .post(`/public/assets/${publicId}/triage`, {
        category: form.category,
        title: form.title,
        description: form.description,
        severity: form.severity,
      })
      .then((res) => {
        setAi(res.suggestion);
        // Pre-fill editable fields with the suggestion; reporter can change.
        setForm((f) => ({
          ...f,
          category: res.suggestion.category,
          severity: res.suggestion.priority,
        }));
      })
      .catch(() => setAi(null))
      .finally(() => setAiLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  const openIssues = asset._count?.issues || 0;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const validateStep = () => {
    const next = {};
    if (step === 0) {
      if (!form.category) next.category = 'Choose what kind of problem it is';
      if (form.title.trim().length < 4) next.title = 'Give the problem a short title';
      if (form.description.trim().length < 10)
        next.description = 'Describe the problem in a little more detail';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const addPhotos = (e) => {
    const files = [...e.target.files].slice(0, 3 - photos.length);
    setPhotos((prev) => [...prev, ...files].slice(0, 3));
    e.target.value = '';
  };

  const submit = async () => {
    setSubmitting(true);
    setErrors({});
    try {
      const data = new FormData();
      Object.entries(form).forEach(([key, value]) => {
        if (value) data.append(key, value);
      });
      photos.forEach((photo) => data.append('evidence', photo));
      if (ai) data.append('aiSuggestion', JSON.stringify(ai));
      const res = await api.postForm(
        `/public/assets/${publicId}/issues`,
        data,
      );
      setResult(res);
    } catch (err) {
      setErrors(err.fields || { root: err.message });
      if (err.fields?.category || err.fields?.title || err.fields?.description) {
        setStep(0);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    const trackingUrl = `${window.location.origin}${result.trackingPath}`;
    return (
      <div className="mx-auto min-h-screen max-w-md px-5 pt-12 pb-10 text-center">
        <CircleCheck size={56} className="mx-auto text-brand-700" />
        <h1 className="mt-4 text-2xl font-bold">Report submitted</h1>
        <p className="mt-2 text-sm text-muted">
          The maintenance team has been notified about {asset.name}.
        </p>
        <div className="mt-6 rounded-2xl border border-border bg-card p-6">
          <p className="text-xs tracking-widest text-muted uppercase">
            Your tracking number
          </p>
          <p className="mt-1 font-mono text-2xl font-bold">
            {result.issue.issueNumber}
          </p>
          {result.possibleDuplicateOf && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
              A similar open report ({result.possibleDuplicateOf}) already
              exists for this asset — the team will check both together.
            </p>
          )}
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(trackingUrl).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium transition hover:border-brand-700 hover:text-brand-700"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Tracking link copied' : 'Copy tracking link'}
          </button>
          <Link
            to={result.trackingPath}
            className="mt-2 block w-full rounded-lg bg-brand-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-brand-800"
          >
            Track this issue
          </Link>
        </div>
        <Link
          to={`/a/${publicId}`}
          className="mt-5 inline-block text-sm font-medium text-muted hover:text-brand-700"
        >
          ← Back to asset page
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-md px-5 pt-6 pb-32">
      <button
        onClick={() => (step === 0 ? navigate(`/a/${publicId}`) : setStep(step - 1))}
        className="flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-brand-700"
      >
        <ArrowLeft size={16} /> {step === 0 ? 'Asset page' : 'Back'}
      </button>

      <h1 className="mt-4 text-2xl font-bold">Report Issue</h1>

      {/* Asset summary */}
      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
        <div>
          <p className="font-semibold">{asset.name}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
            <span className="font-mono">{asset.code}</span> ·
            <MapPin size={12} /> {asset.location}
          </p>
        </div>
        <StatusPill status={asset.status} />
      </div>

      {openIssues > 0 && step === 0 && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-700">
          {openIssues} open report{openIssues === 1 ? '' : 's'} already exist
          for this asset. If yours is the same problem, the team may already
          be on it — you can still report it.
        </p>
      )}

      {/* Stepper */}
      <div className="mt-6 flex items-center gap-1">
        {STEPS.map((label, i) => (
          <div key={label} className="flex flex-1 flex-col items-center gap-1.5">
            <div
              className={`h-1.5 w-full rounded-full ${i <= step ? 'bg-brand-700' : 'bg-border'}`}
            />
            <span
              className={`text-[11px] ${i === step ? 'font-semibold text-brand-700' : 'text-muted'}`}
            >
              {label}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-6 space-y-5">
        {step === 0 && (
          <>
            <div>
              <label className="text-sm font-medium">What kind of problem?</label>
              <div className="mt-2 flex flex-wrap gap-2">
                {ISSUE_CATEGORIES.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, category }))}
                    className={`rounded-full border px-3.5 py-2 text-sm font-medium transition ${
                      form.category === category
                        ? 'border-brand-700 bg-brand-700 text-white'
                        : 'border-border bg-card hover:border-brand-700'
                    }`}
                  >
                    {category}
                  </button>
                ))}
              </div>
              {errors.category && (
                <p className="mt-1.5 text-xs text-danger">{errors.category}</p>
              )}
            </div>
            <div>
              <label className="text-sm font-medium">Short title</label>
              <input
                className={inputCls}
                placeholder="Projector shows no display"
                value={form.title}
                onChange={set('title')}
              />
              {errors.title && (
                <p className="mt-1 text-xs text-danger">{errors.title}</p>
              )}
            </div>
            <div>
              <label className="text-sm font-medium">Describe the problem</label>
              <textarea
                rows={4}
                className={inputCls}
                placeholder="What happened? When did you notice it? Is it still happening?"
                value={form.description}
                onChange={set('description')}
              />
              {errors.description && (
                <p className="mt-1 text-xs text-danger">{errors.description}</p>
              )}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div>
              <label className="text-sm font-medium">
                Photos <span className="font-normal text-muted">(optional, up to 3)</span>
              </label>
              <div className="mt-2 grid grid-cols-3 gap-3">
                {photos.map((photo, i) => (
                  <div key={i} className="relative">
                    <img
                      src={URL.createObjectURL(photo)}
                      alt={`Evidence ${i + 1}`}
                      className="h-24 w-full rounded-xl object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPhotos((prev) => prev.filter((_, j) => j !== i))
                      }
                      className="absolute top-1.5 right-1.5 rounded-full bg-black/60 p-1 text-white"
                      aria-label="Remove photo"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
                {photos.length < 3 && (
                  <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-card text-muted transition hover:border-brand-700 hover:text-brand-700">
                    <Camera size={22} />
                    <span className="text-xs font-medium">Add photo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="hidden"
                      onChange={addPhotos}
                    />
                  </label>
                )}
              </div>
              <p className="mt-2 text-xs text-muted">
                JPG, PNG, or WebP, up to 5 MB each. A clear photo helps the
                technician arrive prepared.
              </p>
              {errors.evidence && (
                <p className="mt-1 text-xs text-danger">{errors.evidence}</p>
              )}
            </div>
            <div>
              <label className="text-sm font-medium">How urgent does it feel?</label>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {SEVERITIES.map((severity) => (
                  <button
                    key={severity}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, severity }))}
                    className={`rounded-lg border px-2 py-2.5 text-xs font-semibold transition ${
                      form.severity === severity
                        ? 'border-brand-700 bg-brand-700 text-white'
                        : 'border-border bg-card hover:border-brand-700'
                    }`}
                  >
                    {labelize(severity)}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">
                The maintenance team confirms the final priority.
              </p>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <p className="text-sm text-muted">
              Optional — leave blank to report anonymously. Contact details
              help the team ask follow-up questions.
            </p>
            <div>
              <label className="text-sm font-medium">Your name</label>
              <input
                className={inputCls}
                placeholder="Anonymous"
                value={form.reporterName}
                onChange={set('reporterName')}
              />
            </div>
            <div>
              <label className="text-sm font-medium">Phone or email</label>
              <input
                className={inputCls}
                placeholder="03xx-xxxxxxx"
                value={form.reporterContact}
                onChange={set('reporterContact')}
              />
            </div>
          </>
        )}

        {step === 3 && (
          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="font-semibold">Check your report</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Asset</dt>
                <dd className="text-right font-medium">
                  {asset.name} ({asset.code})
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Category</dt>
                <dd className="font-medium">{form.category}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Title</dt>
                <dd className="text-right font-medium">{form.title}</dd>
              </div>
              <div>
                <dt className="text-muted">Description</dt>
                <dd className="mt-1">{form.description}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Urgency</dt>
                <dd className="font-medium">{labelize(form.severity)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Photos</dt>
                <dd className="font-medium">{photos.length}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Reporter</dt>
                <dd className="font-medium">
                  {form.reporterName || 'Anonymous'}
                </dd>
              </div>
            </dl>
            <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/60 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-violet-800">
                <Sparkles size={16} /> AI Triage Suggestion
                {ai && (
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-violet-700">
                    {ai.source === 'fallback' ? 'smart rules' : ai.source}
                  </span>
                )}
              </p>
              {aiLoading && (
                <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                  <LoaderCircle size={15} className="animate-spin" />
                  Analyzing your report…
                </p>
              )}
              {ai && (
                <>
                  <p className="mt-2 text-sm">{ai.summary}</p>
                  {ai.safetyWarning && (
                    <p className="mt-2 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-danger">
                      <TriangleAlert size={16} className="mt-0.5 shrink-0" />
                      {ai.safetyWarning}
                    </p>
                  )}
                  <p className="mt-3 text-xs font-semibold tracking-wide text-muted uppercase">
                    Possible causes
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
                    {ai.possibleCauses.map((cause) => (
                      <li key={cause}>{cause}</li>
                    ))}
                  </ul>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-muted">
                        Category (editable)
                      </label>
                      <AppSelect
                        className="mt-1.5"
                        value={form.category}
                        onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}
                        options={ISSUE_CATEGORIES.map((c) => ({ value: c, label: c }))}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted">
                        Priority (editable)
                      </label>
                      <AppSelect
                        className="mt-1.5"
                        value={form.severity}
                        onValueChange={(v) => setForm((f) => ({ ...f, severity: v }))}
                        options={SEVERITIES.map((sev) => ({ value: sev, label: labelize(sev) }))}
                      />
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    You can change these — the maintenance team makes the
                    final call.
                  </p>
                </>
              )}
              {!ai && !aiLoading && (
                <p className="mt-2 text-sm text-muted">
                  Suggestion unavailable — the team will review your report
                  directly.
                </p>
              )}
            </div>
          </div>
        )}

        {errors.root && (
          <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
            {errors.root}
          </p>
        )}
      </div>

      {/* Sticky actions */}
      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-surface via-surface to-transparent px-5 pt-6 pb-5">
        <div className="mx-auto max-w-md">
          {step < 3 ? (
            <button
              onClick={() => validateStep() && setStep(step + 1)}
              className="w-full rounded-xl bg-brand-700 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-brand-800"
            >
              Continue
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
            >
              {submitting && <LoaderCircle size={16} className="animate-spin" />}
              Submit Report
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
