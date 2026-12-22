import { useState } from 'react';
import { Navigate, useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { LoaderCircle, Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { PasswordInput } from '../../components/ui/password-input.jsx';

// Same rules as the server schema — frontend validation is for fast
// feedback, the server re-validates everything (security boundary).
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema) });

  if (!loading && user) return <Navigate to="/dashboard" replace />;

  const onSubmit = async ({ email, password }) => {
    setServerError('');
    try {
      await login(email, password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err.message || 'Login failed');
    }
  };

  return (
    <div className="flex min-h-screen">
      {/* Brand panel */}
      <div className="hidden w-[45%] flex-col justify-between bg-navy-950 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-700">
            <Wrench size={20} />
          </span>
          <span className="text-lg font-semibold">MaintainIQ</span>
        </div>
        <div>
          <p className="text-4xl leading-tight font-bold">
            Scan. Report.
            <br />
            Diagnose. Maintain.
          </p>
          <p className="mt-4 max-w-md text-white/60">
            Every asset gets a digital identity, a QR-accessible page, and a
            permanent service history.
          </p>
        </div>
        <p className="text-xs text-white/40">
          Invite-only workspace — ask your admin for access.
        </p>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-bold">Welcome back</h1>
          <p className="mt-1 text-sm text-muted">
            Sign in to your maintenance workspace.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4">
            <div>
              <label htmlFor="email" className="text-sm font-medium">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="admin@maintainiq.local"
                className="mt-1.5 w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20"
                {...register('email')}
              />
              {errors.email && (
                <p className="mt-1 text-xs text-danger">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="text-sm font-medium">
                Password
              </label>
              <PasswordInput
                id="password"
                autoComplete="current-password"
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20"
                {...register('password')}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-danger">
                  {errors.password.message}
                </p>
              )}
            </div>

            {serverError && (
              <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-danger">
                {serverError}
              </p>
            )}

            <div className="text-right">
              <Link
                to="/forgot-password"
                className="text-sm font-medium text-brand-700 hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-60"
            >
              {isSubmitting && <LoaderCircle size={16} className="animate-spin" />}
              Sign in
            </button>
          </form>

          {import.meta.env.DEV && (
            <div className="mt-6 rounded-lg border border-dashed border-border bg-card px-4 py-3 font-mono text-xs text-muted">
              <p className="font-sans font-semibold text-ink">Demo accounts (dev)</p>
              <p className="mt-1">admin@maintainiq.local / Admin@12345</p>
              <p>tech@maintainiq.local / Tech@12345</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
