import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Lock, Mail, ShieldCheck, User, X } from 'lucide-react';
import { loginUser, registerUser } from '../api/client.ts';
import type { AuthResponse } from '../types.ts';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthSuccess: (auth: AuthResponse) => void;
  initialMode?: 'login' | 'register';
  contextMessage?: string | null;
}

export function AuthModal({
  open,
  onClose,
  onAuthSuccess,
  initialMode = 'login',
  contextMessage = null,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setPassword('');
    }
  }, [open, initialMode]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (mode === 'register') {
      if (!name.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const response =
        mode === 'register'
          ? await registerUser({
              name: name.trim(),
              email: trimmedEmail,
              password,
            })
          : await loginUser({
              email: trimmedEmail,
              password,
            });
      setPassword('');
      onAuthSuccess(response);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Authentication failed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#121926] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#DFC486]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em]">
                WanderAI Account
              </span>
            </div>
            <h2
              id="auth-modal-title"
              className="font-editorial text-2xl font-semibold text-[#F5F3EE]"
            >
              {mode === 'login' ? 'Sign In to Your Trips' : 'Create Your Account'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg border border-white/10 bg-[#1B2436] p-1.5 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {contextMessage && (
          <div className="rounded-xl border border-[#DFC486]/35 bg-[#DFC486]/10 px-3.5 py-2.5 text-xs text-[#F5F3EE]">
            {contextMessage}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#0E1420] p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 transition-colors ${
              mode === 'login'
                ? 'bg-[#DFC486] text-[#111722] font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-lg py-2 transition-colors ${
              mode === 'register'
                ? 'bg-[#DFC486] text-[#111722] font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
              >
                Full Name
              </label>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/12 bg-[#1B2436]/90 px-3 py-2 focus-within:border-[#DFC486]">
                <User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Aarav Sharma"
                  required
                  className="w-full bg-transparent text-xs text-[#F5F3EE] placeholder:text-slate-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              Email Address
            </label>
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/12 bg-[#1B2436]/90 px-3 py-2 focus-within:border-[#DFC486]">
              <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full bg-transparent text-xs text-[#F5F3EE] placeholder:text-slate-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              Password {mode === 'register' ? '(min 8 characters)' : ''}
            </label>
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/12 bg-[#1B2436]/90 px-3 py-2 focus-within:border-[#DFC486]">
              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full bg-transparent text-xs text-[#F5F3EE] placeholder:text-slate-500 focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#DFC486] px-5 py-2.5 text-sm font-semibold text-[#111722] hover:bg-[#e8d199] disabled:opacity-60 transition-colors"
          >
            {submitting
              ? mode === 'register'
                ? 'Creating Account...'
                : 'Signing In...'
              : mode === 'register'
              ? 'Create Account'
              : 'Sign In'}
          </button>

          <p className="text-center text-[11px] text-slate-400">
            Session tokens stay strictly in memory for your privacy.
          </p>
        </form>
      </div>
    </div>
  );
}
