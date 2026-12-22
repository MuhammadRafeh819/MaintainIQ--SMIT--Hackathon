import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../lib/api.js';
import { PasswordInput } from '../../components/ui/password-input.jsx';

const inputCls =
  'mt-1.5 w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20';
const btnCls =
  'flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60';

function Shell({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
        {children}
        <p className="mt-6 text-center text-sm">
          <Link to="/login" className="font-medium text-brand-700 hover:underline">
            Back to login
          </Link>
        </p>
      </div>
    </div>
  );
}

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
});

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotSchema) });

  const onSubmit = async ({ email }) => {
    try {
      await api.post('/auth/forgot-password', { email });
    } catch {
      // Same message either way — never reveal whether the email exists.
    }
    setSent(true);
  };

  return (
    <Shell
      title="Forgot password"
      subtitle="Enter your account email and we will send a reset link."
    >
      {sent ? (
        <div className="mt-8 flex items-start gap-3 rounded-xl border border-border bg-card p-4">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-success" />
          <p className="text-sm">
            If an account exists for this email, a reset link has been sent.
            It works once and expires in 1 hour. No email setup? Ask your
            admin for a reset link from the Users page.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4">
          <div>
            <label className="text-sm font-medium">Email</label>
            <input
              type="email"
              autoComplete="email"
              className={inputCls}
              placeholder="you@example.com"
              {...register('email')}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-danger">{errors.email.message}</p>
            )}
          </div>
          <button type="submit" disabled={isSubmitting} className={btnCls}>
            {isSubmitting && <LoaderCircle size={16} className="animate-spin" />}
            Send reset link
          </button>
        </form>
      )}
    </Shell>
  );
}

const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export function ResetPasswordPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetSchema) });

  const onSubmit = async ({ password }) => {
    setServerError('');
    try {
      await api.post('/auth/reset-password', { token, password });
      toast.success('Password updated — log in with your new password');
      navigate('/login', { replace: true });
    } catch (err) {
      setServerError(err.message || 'Could not reset password');
    }
  };

  return (
    <Shell
      title="Reset password"
      subtitle="Choose a new password. All existing sessions will be signed out."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4">
        <div>
          <label className="text-sm font-medium">New password</label>
          <PasswordInput
            autoComplete="new-password"
            className={inputCls}
            {...register('password')}
          />
          {errors.password && (
            <p className="mt-1 text-xs text-danger">{errors.password.message}</p>
          )}
        </div>
        <div>
          <label className="text-sm font-medium">Confirm password</label>
          <PasswordInput
            autoComplete="new-password"
            className={inputCls}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-danger">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>
        {serverError && (
          <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
            {serverError}
          </p>
        )}
        <button type="submit" disabled={isSubmitting} className={btnCls}>
          {isSubmitting && <LoaderCircle size={16} className="animate-spin" />}
          Set new password
        </button>
      </form>
    </Shell>
  );
}
