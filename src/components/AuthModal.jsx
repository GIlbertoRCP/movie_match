import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/auth';
import { useLanguage } from '../context/language';
import { inputClass, tungstenButton, mutedText } from './ui';

function passwordStrengthScore(pw) {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) && /[^a-zA-Z0-9]/.test(pw)) score += 1;
  else if (/[a-zA-Z]/.test(pw) && /[0-9]/.test(pw)) score = Math.max(score, 2);
  return Math.min(4, score);
}

// Hardened Email/Handle + Password authentication modal (Sign In / Create Account).
// Uses server-side scrypt hashing, constant-time verification, and brute-force rate limiting.
export default function AuthModal({ open, onClose, getLocalMigrationData }) {
  const { login, register } = useAuth();
  const { t } = useLanguage();
  const reduced = useReducedMotion();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [identifier, setIdentifier] = useState('');
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    setError(null);
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const strength = passwordStrengthScore(password);
  const strengthColors = [
    'bg-stone-300 dark:bg-stone-700',
    'bg-red-500',
    'bg-amber-500',
    'bg-emerald-500',
    'bg-emerald-500',
  ];

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const localData = getLocalMigrationData?.() || null;
      if (mode === 'login') {
        await login({ identifier: identifier.trim(), password }, localData);
      } else {
        await register(
          {
            name: name.trim(),
            email: email.trim(),
            password,
            handle: handle.trim() || null,
          },
          localData
        );
      }
      setPassword('');
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? undefined : { opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
        className="programme-card film-gate relative w-full max-w-md overflow-hidden rounded-3xl shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-[#EAE4D9] dark:border-[#2A2622]">
          <div>
            <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-tungsten">
              <Sparkles size={11} aria-hidden="true" />
              {t('auth.eyebrow')}
            </p>
            <h2
              id="auth-modal-title"
              className="mt-0.5 font-serif text-2xl sm:text-3xl text-stone-900 dark:text-stone-50"
            >
              {t('auth.title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-stone-500 hover:bg-black/5 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-white/5 dark:hover:text-stone-100 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Architectural Underline Tabs: Sign In | Create Account */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="flex gap-6 border-b border-[#EAE4D9] bg-[#FAF6EE]/60 px-6 dark:border-[#2A2622] dark:bg-[#141210]/70"
        >
          {[
            { id: 'login', label: t('auth.tabSignIn') },
            { id: 'register', label: t('auth.tabCreate') },
          ].map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setMode(tab.id);
                  setError(null);
                }}
                className={`relative py-3 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-stone-950 dark:text-stone-50'
                    : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                {tab.label}
                {active && (
                  <motion.span
                    layoutId="auth-tab-underline"
                    transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#B86426] dark:bg-[#E59A4D]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mode === 'register' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="auth-name"
                  className="block text-[11px] font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
                >
                  {t('auth.nameLabel')}
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  autoComplete="name"
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Sam Rivera"
                  className={`${inputClass} py-2 text-sm`}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="auth-handle"
                  className="block text-[11px] font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
                >
                  {t('auth.handleLabel')}
                </label>
                <input
                  id="auth-handle"
                  type="text"
                  autoComplete="username"
                  maxLength={21}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="@sam_cinema"
                  className={`${inputClass} py-2 text-sm font-mono`}
                />
              </div>
            </div>
          )}

          {mode === 'login' ? (
            <div className="space-y-1">
              <label
                htmlFor="auth-identifier"
                className="block text-[11px] font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
              >
                {t('auth.emailOrHandle')}
              </label>
              <input
                id="auth-identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com or @handle"
                className={`${inputClass} py-2 text-sm`}
              />
            </div>
          ) : (
            <div className="space-y-1">
              <label
                htmlFor="auth-email"
                className="block text-[11px] font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
              >
                {t('auth.emailLabel')}
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={`${inputClass} py-2 text-sm`}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-[11px] font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
            >
              {t('auth.passwordLabel')}
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'register' ? 8 : 1}
                maxLength={128}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={`${inputClass} py-2 pr-10 text-sm`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 cursor-pointer"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>

            {mode === 'register' && (
              <div className="space-y-1 pt-0.5">
                <div className="grid grid-cols-4 gap-1" aria-hidden="true">
                  {[1, 2, 3, 4].map((step) => (
                    <span
                      key={step}
                      className={`h-1 rounded-full transition-colors ${
                        strength >= step ? strengthColors[strength] : 'bg-stone-200 dark:bg-stone-800'
                      }`}
                    />
                  ))}
                </div>
                <p className={`text-[11px] ${mutedText}`}>{t('auth.passwordRule')}</p>
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className={`${tungstenButton} w-full py-2.5 text-sm cursor-pointer`}
          >
            {busy ? (
              <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Lock size={14} aria-hidden="true" />
            )}
            <span>
              {busy
                ? t('auth.signingIn')
                : mode === 'login'
                  ? t('auth.submitSignIn')
                  : t('auth.submitCreate')}
            </span>
          </button>

          <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-stone-500 dark:text-stone-400">
            <ShieldCheck size={13} className="text-tungsten shrink-0" aria-hidden="true" />
            <span>{t('auth.securityNote')}</span>
          </div>

          <p className={`text-center text-[11px] ${mutedText}`}>{t('auth.mergeNote')}</p>
        </form>
      </motion.div>
    </div>
  );
}
