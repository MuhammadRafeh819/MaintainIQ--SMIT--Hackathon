import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  Copy,
  ImagePlus,
  LoaderCircle,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { ISSUE_CATEGORIES, labelize, pluralize } from '../../lib/constants.js';
import { AppSelect } from '../../components/ui/select.jsx';
import { FloatingInput } from '../../components/ui/floating-input.jsx';
import { Button } from '../../components/ui/button.jsx';
import { CheckmarkDraw } from '../../components/ui/checkmark-draw.jsx';
import { AnimatePresence, motion } from 'motion/react';
import PriorityPill from '../../components/shared/PriorityPill.jsx';

// Prototype screen 17: Describe (plain words) -> AI suggestions
// (editable/rejectable) -> Your details + evidence -> Review.
const STEPS = ['Describe', 'AI suggestions', 'Your details', 'Review & submit'];
const QUICK_PICKS = [
  'Not turning on',
  'Too dim / no display',
  'No HDMI signal',
  'Paani leak ho raha hai',
  'Awaaz aa rahi hai',
  'Cooling kam hai',
];
const URGENCY = [
  { value: 'LOW', label: 'Low — can wait' },
  { value: 'MEDIUM', label: 'Medium — jald theek ho' },
  { value: 'HIGH', label: 'High — class disrupted' },
  { value: 'CRITICAL', label: 'Critical — safety risk' },
];

const inputCls =
  'mt-1.5 w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20';

export default function ReportIssuePage() {
  const { publicId } = useParams();
  const [step, setStep] = useState(0);
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState('MEDIUM');
  const [ai, setAi] = useState(null);
  const [recurringCount, setRecurringCount] = useState(0);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Other');
  const [priority, setPriority] = useState('MEDIUM');
  const [reporterName, setReporterName] = useState('');
  const [reporterType, setReporterType] = useState('Teacher');
  const [reporterContact, setReporterContact] = useState('');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const assetQuery = useQuery({
    queryKey: ['public-asset', publicId],
    queryFn: () => api.get(`/public/assets/${publicId}`),
    retry: false,
  });
  const asset = assetQuery.data?.asset;

  const runAi = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const data = await api.post(`/public/assets/${publicId}/triage`, {
        description,
        severity,
      });
      setAi(data.suggestion);
      setRecurringCount(data.recurringCount || 0);
      setTitle(data.suggestion.title || description.slice(0, 80));
      setCategory(data.suggestion.category);
      setPriority(data.suggestion.priority);
      setStep(1);
    } catch {
      setAiError(
        'AI took too long. No problem — continue with the manual form, or retry.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const continueManually = () => {
    setAi(null);
    setTitle(description.slice(0, 80));
    setCategory('Other');
    setPriority(severity);
    setStep(1);
  };

  const submit = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.set('title', title);
      form.set('description', description);
      form.set('category', category);
      // severity = final priority (may be AI-adjusted); reporterUrgency =
      // the reporter's original urgency from step 1, kept separately.
      form.set('severity', priority);
      form.set('reporterUrgency', severity);
      form.set('reporterName', reporterName);
      form.set('reporterType', reporterType);
      if (reporterContact) form.set('reporterContact', reporterContact);
      if (ai) form.set('aiSuggestion', JSON.stringify(ai));
      files.forEach((file) => form.append('evidence', file));
      return api.postForm(`/public/assets/${publicId}/issues`, form);
    },
    onSuccess: (data) => setResult(data),
    onError: (err) =>
      setError(
        err.fields ? Object.values(err.fields).join(' ') : err.message,
      ),
  });

  if (assetQuery.isPending) {
    return (
      <div className="mx-auto max-w-md px-5 py-10">
        <div className="h-64 animate-pulse rounded-2xl bg-card" />
      </div>
    );
  }
  if (assetQuery.isError || !asset) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-5 text-center">
        <TriangleAlert size={40} className="text-warning" />
        <h1 className="mt-4 text-xl font-bold">Asset not found</h1>
        <p className="mt-2 text-sm text-muted">
          This QR code does not match any asset.
        </p>
      </div>
    );
  }

  if (result) {
    const trackingUrl = `${window.location.origin}${result.trackingPath}`;
    return (
      <div className="mx-auto min-h-screen max-w-md px-5 pt-10 pb-10 text-center">
        <CheckmarkDraw size={76} className="mx-auto" />
        <h1 className="mt-5 text-2xl font-bold">
          Shukriya! Issue report ho gaya
        </h1>
        <p className="mt-2 text-sm text-muted">
          Maintenance team ko alert bhej diya gaya hai.
        </p>
        <div className="mt-6 rounded-2xl border border-border bg-card p-6">
          <p className="text-xs font-semibold tracking-widest text-muted uppercase">
            Your issue number
          </p>
          <p className="mt-1 font-mono text-2xl font-bold">
            {result.issue.issueNumber}
          </p>
          <p className="mt-1 text-sm text-muted">
            {asset.name} · {asset.location}
          </p>
          {result.possibleDuplicateOf && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
              Is asset par pehle se ek open report hai (
              {result.possibleDuplicateOf}) — team dono ko mila kar dekhegi.
            </p>
          )}
          <Link
            to={result.trackingPath}
            className="mt-5 block w-full rounded-xl bg-brand-700 px-4 py-3.5 text-sm font-semibold text-white hover:bg-brand-800"
          >
            Track progress
          </Link>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(trackingUrl).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold hover:border-brand-700 hover:text-brand-700"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Copied' : 'Copy tracking link'}
          </button>
        </div>
        <Link
          to={`/a/${publicId}`}
          className="mt-5 block text-sm font-medium text-brand-700"
        >
          Back to asset page
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-md px-5 pt-8 pb-10">
      <Link
        to={`/a/${publicId}`}
        className="flex items-center gap-1.5 text-sm font-medium text-muted hover:text-brand-700"
      >
        <ArrowLeft size={16} /> Asset page
      </Link>
      <h1 className="mt-3 text-xl font-bold">{asset.name}</h1>
      <p className="text-sm text-muted">
        <span className="font-mono">{asset.code}</span> · {asset.location} ·
        SMIT Campus
      </p>

      <ol className="mt-6 flex items-center gap-1">
        {STEPS.map((label, i) => (
          <li key={label} className="flex flex-1 flex-col items-center gap-1.5">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                i <= step ? 'bg-brand-700 text-white' : 'bg-surface text-muted'
              }`}
            >
              {i < step ? <Check size={14} /> : i + 1}
            </span>
            <span
              className={`text-center text-[10px] leading-tight ${
                i === step ? 'font-semibold text-brand-700' : 'text-muted'
              }`}
            >
              {i + 1} · {label}
            </span>
          </li>
        ))}
      </ol>

      {!online && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          <strong>You are offline.</strong> Your typed report is kept on this
          screen — reconnect and submit.
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
          {error}
        </p>
      )}

      {step === 0 && (
        <div className="mt-6 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-bold">What is wrong?</h2>
          <p className="mt-1 text-sm text-muted">
            Apne alfaaz mein likhein — English, Roman Urdu, dono chalega.
            Technical hona zaroori nahi.
          </p>
          <label className="mt-4 block text-sm font-medium">
            Describe the problem
          </label>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Projector ki display flicker kar rahi hai aur kabhi kabhi HDMI detect hi nahi hota…"
            className={inputCls}
          />
          <p className="mt-1 text-xs text-muted">
            Example: “AC se paani gir raha hai, awaaz bhi aa rahi hai aur
            cooling kam hai.”
          </p>
          {description.trim().length > 0 && description.trim().length < 10 && (
            <p className="mt-1 text-xs text-danger">
              Thora aur detail likhein (kam az kam 10 characters).
            </p>
          )}

          <p className="mt-4 text-sm font-medium">Quick pick:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {QUICK_PICKS.map((pick) => (
              <button
                key={pick}
                type="button"
                onClick={() =>
                  setDescription((d) => (d ? `${d} ${pick}.` : `${pick}.`))
                }
                className="rounded-full border border-border px-3 py-1.5 text-xs font-medium transition hover:border-brand-700 hover:text-brand-700"
              >
                {pick}
              </button>
            ))}
          </div>

          <p className="mt-5 text-sm font-medium">How urgent is it?</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {URGENCY.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setSeverity(option.value)}
                className={`relative rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  severity === option.value
                    ? 'border-brand-700 text-brand-800'
                    : 'border-border hover:border-brand-700'
                }`}
              >
                {severity === option.value && (
                  <motion.span
                    layoutId="urgency-pill"
                    className="absolute inset-0 rounded-lg bg-brand-50"
                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                  />
                )}
                <span className="relative z-10">{option.label}</span>
              </button>
            ))}
          </div>

          {aiError && (
            <div className="mt-4 rounded-lg bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
              <p>{aiError}</p>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={runAi}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Retry AI
                </button>
                <button
                  onClick={continueManually}
                  className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  Continue manually
                </button>
              </div>
            </div>
          )}

          <button
            onClick={runAi}
            disabled={description.trim().length < 10 || aiLoading}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            {aiLoading ? (
              <>
                <LoaderCircle size={16} className="animate-spin" />
                Analysing your complaint… usually under 5 seconds
              </>
            ) : (
              <>
                <Sparkles size={16} /> Analyse with AI & continue
              </>
            )}
          </button>
          <p className="mt-2 text-center text-xs text-muted">
            AI sirf suggestion dega — final faisla aapka hoga. AI down ho to
            manual form khul jayega, report kabhi rukegi nahi.
          </p>
        </div>
      )}

      {step === 1 && (
        <div className="mt-6 rounded-2xl border border-violet-200 bg-violet-50/60 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-violet-900">
            <Sparkles size={19} /> AI Triage suggestions
            {ai && (
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                {ai.source === 'fallback' ? 'smart rules' : ai.source}
              </span>
            )}
          </h2>
          <p className="mt-1 text-sm text-violet-800">
            Check each one — edit or reject anything wrong.
          </p>

          {recurringCount >= 2 && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
              <strong>Recurring pattern detected.</strong> Ye is asset ki{' '}
              {recurringCount + 1}th {category} complaint hai. Technician ko
              ye note bhej diya jayega taake root cause check ho.
            </p>
          )}
          {ai?.safetyWarning && (
            <p className="mt-3 flex gap-2 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm font-medium text-danger">
              <TriangleAlert size={17} className="mt-0.5 shrink-0" />
              {ai.safetyWarning}
            </p>
          )}

          <div className="mt-4 space-y-4">
            <div>
              <label className="text-sm font-medium">
                Issue title{' '}
                {ai && (
                  <span className="rounded bg-violet-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    AI
                  </span>
                )}
              </label>
              <input
                className={inputCls}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">Category</label>
                <AppSelect
                  className="mt-1.5"
                  value={category}
                  onValueChange={setCategory}
                  options={ISSUE_CATEGORIES.map((c) => ({
                    value: c,
                    label: c,
                  }))}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Priority</label>
                <AppSelect
                  className="mt-1.5"
                  value={priority}
                  onValueChange={setPriority}
                  options={URGENCY.map((u) => ({
                    value: u.value,
                    label: u.label,
                  }))}
                />
              </div>
            </div>
            {ai && ai.priority && ai.priority !== severity && (
              <p className="rounded-lg bg-white/70 px-3.5 py-2.5 text-sm font-medium text-violet-900">
                You said: {labelize(severity)} · AI suggests:{' '}
                {labelize(ai.priority)} — you can change it above. Your
                original urgency is kept on the report either way.
              </p>
            )}
            {ai?.confidence !== null && ai?.confidence !== undefined && (
              <p className="text-sm">
                AI confidence{' '}
                <strong>{ai.confidence}%</strong>
              </p>
            )}
            {ai?.possibleCauses?.length > 0 && (
              <div>
                <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Possible causes
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
                  {ai.possibleCauses.map((cause) => (
                    <li key={cause}>{cause}</li>
                  ))}
                </ul>
              </div>
            )}
            {ai?.safeChecks?.length > 0 && (
              <div>
                <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Safe first checks
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-muted">
                  {ai.safeChecks.map((check) => (
                    <li key={check}>{check}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              onClick={() => setStep(0)}
              className="rounded-xl border border-border bg-white px-4 py-3 text-sm font-semibold"
            >
              Back
            </button>
            <button
              onClick={() => {
                setAi(null);
                setTitle('');
                setCategory('Other');
                setPriority(severity);
              }}
              className="rounded-xl border border-violet-300 bg-white px-4 py-3 text-sm font-semibold text-violet-800"
            >
              Reject AI — I will write it myself
            </button>
            <button
              onClick={() => setStep(2)}
              disabled={title.trim().length < 4}
              className="flex-1 rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              Looks right — continue
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="mt-6 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-bold">Your details & evidence</h2>
          <p className="mt-1 text-sm text-muted">
            Sirf team ko nazar aayega — public page par kabhi nahi. Tracking
            link isi number/email par milega.
          </p>
          <div className="mt-4 space-y-4">
            <div>
              <FloatingInput
                label="Your name *"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
              />
              {reporterName.trim().length > 0 &&
                reporterName.trim().length < 2 && (
                  <p className="mt-1 text-xs text-danger">
                    Naam likhna zaroori hai.
                  </p>
                )}
            </div>
            <div>
              <label className="text-sm font-medium">You are a</label>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {['Teacher', 'Student', 'Staff', 'Visitor'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setReporterType(type)}
                    className={`relative rounded-lg border px-2 py-2.5 text-sm font-medium transition-colors ${
                      reporterType === type
                        ? 'border-brand-700 text-brand-800'
                        : 'border-border hover:border-brand-700'
                    }`}
                  >
                    {reporterType === type && (
                      <motion.span
                        layoutId="reporter-type-pill"
                        className="absolute inset-0 rounded-lg bg-brand-50"
                        transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                      />
                    )}
                    <span className="relative z-10">{type}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <FloatingInput
                label="Mobile or email (for tracking)"
                value={reporterContact}
                onChange={(e) => setReporterContact(e.target.value)}
              />
              <p className="mt-1 text-xs text-muted">
                Optional, but without it you cannot track the issue.
              </p>
            </div>
            <div>
              <label className="text-sm font-medium">
                Photo / video evidence (optional)
              </label>
              <label className="mt-1.5 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3.5 py-3 text-sm text-muted hover:border-brand-700 hover:text-brand-700">
                <ImagePlus size={17} /> Tap to add photo (max 3, 5 MB each)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) =>
                    setFiles([...e.target.files].slice(0, 3))
                  }
                />
              </label>
              <AnimatePresence initial={false}>
              {files.map((file) => (
                <motion.p
                  key={file.name}
                  layout
                  initial={{ opacity: 0, height: 0, marginTop: 0 }}
                  animate={{ opacity: 1, height: 'auto', marginTop: 8 }}
                  exit={{ opacity: 0, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="flex items-center justify-between overflow-hidden rounded-lg bg-surface px-3 py-2 text-xs"
                >
                  {file.name} attached
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    onClick={() =>
                      setFiles(files.filter((f) => f !== file))
                    }
                  >
                    <X size={14} />
                  </button>
                </motion.p>
              ))}
              </AnimatePresence>
            </div>
          </div>
          <div className="mt-5 flex gap-2">
            <button
              onClick={() => setStep(1)}
              className="rounded-xl border border-border px-4 py-3 text-sm font-semibold"
            >
              Back
            </button>
            <button
              onClick={() => setStep(3)}
              disabled={reporterName.trim().length < 2}
              className="flex-1 rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
            >
              Review report
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="mt-6 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-bold">Review before submitting</h2>
          <p className="mt-1 text-sm text-muted">
            Submit karte hi asset status “Issue Reported” ho jayega aur admin
            ko alert jayega.
          </p>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Asset</dt>
              <dd className="text-right font-medium">
                {asset.name} · <span className="font-mono">{asset.code}</span>
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Title</dt>
              <dd className="text-right font-medium">{title}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Category</dt>
              <dd className="font-medium">{category}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Priority</dt>
              <dd>
                <PriorityPill priority={priority} />
              </dd>
            </div>
            {severity !== priority && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Your urgency</dt>
                <dd className="font-medium">{labelize(severity)}</dd>
              </div>
            )}
            <div>
              <dt className="text-muted">Your words</dt>
              <dd className="mt-1 italic">“{description}”</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Reporter</dt>
              <dd className="font-medium">
                {reporterName} ({reporterType.toLowerCase()})
                {reporterContact ? ` · ${reporterContact}` : ''}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Evidence</dt>
              <dd className="font-medium">
                {pluralize(files.length, 'photo')} attached
              </dd>
            </div>
          </dl>
          <div className="mt-5 flex gap-2">
            <button
              onClick={() => setStep(2)}
              className="rounded-xl border border-border px-4 py-3 text-sm font-semibold"
            >
              Back
            </button>
            <Button
              loading={submit.isPending}
              loadingLabel="Submitting…"
              disabled={!online}
              onClick={() => submit.mutate()}
              className="flex-1 rounded-xl py-3"
            >
              Submit issue
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
