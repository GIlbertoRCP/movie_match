import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Cloud, Loader2, Sparkles, UserPlus, Users, X } from 'lucide-react';
import { useAuth } from '../context/auth';
import { inputClass, secondaryButton, tungstenButton, mutedText } from './ui';

const DEV_PRESETS = [
  { name: 'Gilberto', email: 'gilberto@moviematch.local', handle: 'gilberto' },
  { name: 'Maya', email: 'maya@moviematch.local', handle: 'maya' },
  { name: 'Alex', email: 'alex@moviematch.local', handle: 'alex' },
];

// Google Sign-In modal with automatic local Screening Room migration.
// Renders official Google Identity Services button when GOOGLE_CLIENT_ID is set,
// plus a Local Dev Quick-Switch panel in non-production so multi-account friends & invites
// can be tested immediately in two browser tabs.
export default function AuthModal({ open, onClose, getLocalMigrationData }) {
  const { authConfig, signInWithGoogle, signInDev } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [devName, setDevName] = useState('');
  const [devHandle, setDevHandle] = useState('');
  const googleBtnRef = useRef(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Dynamically load & render Google Identity Services button when configured.
  useEffect(() => {
    const clientId = authConfig?.googleClientId;
    if (!open || !clientId || !googleBtnRef.current) return undefined;

    let cancelled = false;
    function renderGoogleBtn() {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response?.credential) return;
          setBusy(true);
          setError(null);
          try {
            const localData = getLocalMigrationData?.() || null;
            await signInWithGoogle(response.credential, localData);
          } catch (err) {
            setError(err.message || 'Google sign-in failed.');
          } finally {
            setBusy(false);
          }
        },
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        width: 310,
        text: 'continue_with',
      });
    }

    if (window.google?.accounts?.id) {
      renderGoogleBtn();
    } else {
      const existing = document.getElementById('google-gsi-script');
      if (existing) {
        existing.addEventListener('load', renderGoogleBtn, { once: true });
      } else {
        const script = document.createElement('script');
        script.id = 'google-gsi-script';
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = renderGoogleBtn;
        document.head.appendChild(script);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [open, authConfig?.googleClientId, signInWithGoogle, getLocalMigrationData]);

  async function handleDevLogin(preset) {
    setBusy(true);
    setError(null);
    try {
      const localData = getLocalMigrationData?.() || null;
      await signInDev(preset, localData);
    } catch (err) {
      setError(err.message || 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  function handleCustomDevSubmit(e) {
    e.preventDefault();
    const cleanName = devName.trim();
    if (!cleanName) return;
    const slug = (devHandle.trim() || cleanName).toLowerCase().replace(/[^a-z0-9_]/g, '') || 'user';
    handleDevLogin({
      name: cleanName,
      handle: slug,
      email: `${slug}@moviematch.local`,
    });
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? undefined : { opacity: 0, y: 10, scale: 0.97 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
        className="programme-card film-gate relative w-full max-w-md overflow-hidden rounded-3xl p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
              <Sparkles size={12} aria-hidden="true" />
              Screening Room Account
            </p>
            <h2 id="auth-modal-title" className="mt-0.5 font-serif text-3xl text-stone-900 dark:text-stone-50">
              Sync your taste &amp; add friends
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-stone-200/80 text-stone-800 hover:bg-stone-300 dark:bg-stone-800 dark:text-stone-200 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <ul className="space-y-2 text-xs text-stone-700 dark:text-stone-300">
          <li className="flex items-center gap-2">
            <Cloud size={14} className="text-tungsten shrink-0" aria-hidden="true" />
            Sync Saved Lists, Watch Diary &amp; Past Programmes across devices
          </li>
          <li className="flex items-center gap-2">
            <UserPlus size={14} className="text-tungsten shrink-0" aria-hidden="true" />
            Add friends by <code className="font-mono">@handle</code> &amp; see instant Taste Chemistry
          </li>
          <li className="flex items-center gap-2">
            <Users size={14} className="text-tungsten shrink-0" aria-hidden="true" />
            Send 1-click live Watch Party invites — no more typing room codes
          </li>
        </ul>

        {/* Official Google Sign-In Button */}
        {authConfig?.googleClientId ? (
          <div className="flex flex-col items-center gap-2 pt-1">
            <div ref={googleBtnRef} className="min-h-[44px] flex items-center justify-center" />
            {busy && (
              <p className={`inline-flex items-center gap-1.5 text-xs ${mutedText}`}>
                <Loader2 size={13} className="animate-spin motion-reduce:animate-none" />
                Signing in &amp; syncing your Screening Room…
              </p>
            )}
          </div>
        ) : authConfig?.devAuthEnabled ? (
          <div className="ticket-tear pt-4 space-y-3.5">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tungsten">
                Local Dev Quick-Sign-In
              </p>
              <p className={`text-xs ${mutedText}`}>
                Set <code className="font-mono">GOOGLE_CLIENT_ID</code> in <code className="font-mono">server/.env</code> for production Google OAuth. Locally, pick a test account (or open a second tab as Maya!) to test friends &amp; live invites right now:
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {DEV_PRESETS.map((preset) => (
                <button
                  key={preset.handle}
                  type="button"
                  disabled={busy}
                  onClick={() => handleDevLogin(preset)}
                  className={`${secondaryButton} flex-col gap-0.5 py-2.5 px-2 text-xs cursor-pointer`}
                >
                  <span className="font-medium text-stone-900 dark:text-stone-100">{preset.name}</span>
                  <span className="font-mono text-[10px] text-tungsten">@{preset.handle}</span>
                </button>
              ))}
            </div>

            <form onSubmit={handleCustomDevSubmit} className="flex gap-2">
              <input
                type="text"
                value={devName}
                onChange={(e) => setDevName(e.target.value)}
                placeholder="Custom name"
                className={`${inputClass} py-2 text-xs`}
              />
              <input
                type="text"
                value={devHandle}
                onChange={(e) => setDevHandle(e.target.value)}
                placeholder="@handle"
                className={`${inputClass} py-2 text-xs max-w-[115px] font-mono`}
              />
              <button
                type="submit"
                disabled={!devName.trim() || busy}
                className={`${tungstenButton} shrink-0 px-3.5 py-2 text-xs cursor-pointer`}
              >
                {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                Go
              </button>
            </form>
          </div>
        ) : (
          <p className={`text-xs text-center ${mutedText}`}>
            Google Sign-In is not configured on this server yet (<code className="font-mono">GOOGLE_CLIENT_ID</code>).
          </p>
        )}

        {error && (
          <p role="alert" className="text-center text-xs text-red-500">
            {error}
          </p>
        )}

        <p className={`text-center text-[11px] ${mutedText}`}>
          Your existing local Saved List &amp; Watch Diary merge automatically on sign-in.
        </p>
      </motion.div>
    </div>
  );
}
