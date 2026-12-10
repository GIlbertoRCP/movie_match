import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  Download,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  Moon,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Sun,
  Trash2,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/language';
import { useTheme } from '../context/theme';
import { useAuth } from '../context/auth';
import { SUPPORTED_REGIONS } from '../api/soloApi';
import { cinemaAudio } from '../utils/cinemaFx';
import { inputClass, mutedText, secondaryButton, tungstenButton } from './ui';

function ToggleSwitch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E59A4D] ${
        checked ? 'bg-[#B86426] dark:bg-[#E59A4D]' : 'bg-stone-300 dark:bg-stone-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white dark:bg-[#141210] shadow-xs transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

// Architectural 3-tab Settings modal: Language & Region, Display & Audio, Account & Data.
export default function SettingsModal({
  open,
  onClose,
  initialTab = 'language',
  region = 'US',
  onChangeRegion = null,
  soundEnabled = false,
  onToggleSound = null,
  useDiaryPrior = true,
  onToggleDiaryPrior = null,
  seenCount = 0,
  onClearSeen = null,
  onExportBackup = null,
}) {
  const { lang, setLang, t, languages } = useLanguage();
  const { theme, setTheme } = useTheme();
  const { user, logout, syncProfile, changePassword, revokeOtherSessions, deleteAccount, setAuthModalOpen } = useAuth();
  const reduced = useReducedMotion();
  const [activeTab, setActiveTab] = useState(initialTab);

  // Profile & password management state
  const [editName, setEditName] = useState(user?.name || '');
  const [editHandle, setEditHandle] = useState(user?.handle || '');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState(null);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState(null);

  const [revokeMsg, setRevokeMsg] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteErr, setDeleteErr] = useState(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setEditName(user?.name || '');
      setEditHandle(user?.handle || '');
      setProfileMsg(null);
      setCurPw('');
      setNewPw('');
      setPwMsg(null);
      setRevokeMsg(null);
      setDeleteOpen(false);
      setDeletePw('');
      setDeleteErr(null);
    }
  }, [open, initialTab, user?.name, user?.handle]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!user || profileBusy) return;
    setProfileBusy(true);
    setProfileMsg(null);
    try {
      await syncProfile({ name: editName.trim(), handle: editHandle.trim() });
      setProfileMsg({ ok: true, text: 'Profile updated.' });
    } catch (err) {
      setProfileMsg({ ok: false, text: err.message || 'Could not update profile.' });
    } finally {
      setProfileBusy(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    if (!user || pwBusy) return;
    setPwBusy(true);
    setPwMsg(null);
    try {
      await changePassword({ currentPassword: curPw, newPassword: newPw });
      setCurPw('');
      setNewPw('');
      setPwMsg({ ok: true, text: 'Password updated securely.' });
    } catch (err) {
      setPwMsg({ ok: false, text: err.message || 'Could not update password.' });
    } finally {
      setPwBusy(false);
    }
  }

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const tabs = [
    { id: 'language', label: t('settings.tabLanguage'), icon: Globe },
    { id: 'display', label: t('settings.tabDisplay'), icon: Sliders },
    { id: 'account', label: t('settings.tabAccount'), icon: User },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? undefined : { opacity: 0, y: 10, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="programme-card film-gate w-full max-w-xl overflow-hidden rounded-2xl shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#EAE4D9] px-6 py-4 dark:border-[#2A2622]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-tungsten">
              {t('settings.eyebrow')}
            </p>
            <h2
              id="settings-modal-title"
              className="mt-0.5 font-serif text-2xl text-stone-900 dark:text-stone-50"
            >
              {t('settings.title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-stone-500 hover:bg-black/5 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-white/5 dark:hover:text-stone-100 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Architectural Underline Tabs */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex border-b border-[#EAE4D9] px-6 gap-6 dark:border-[#2A2622] bg-[#FAF6EE]/60 dark:bg-[#141210]/70"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex items-center gap-2 py-3 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-stone-950 dark:text-stone-50'
                    : 'text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <Icon size={13} aria-hidden="true" className={active ? 'text-tungsten' : ''} />
                <span>{tab.label}</span>
                {active && (
                  <motion.span
                    layoutId="settings-tab-underline"
                    transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#B86426] dark:bg-[#E59A4D]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="max-h-[65vh] overflow-y-auto p-6 space-y-6">
          {activeTab === 'language' && (
            <>
              <section className="space-y-3">
                <div>
                  <h3 className="text-sm font-medium text-stone-900 dark:text-stone-100">
                    {t('settings.uiLanguage')}
                  </h3>
                  <p className={`mt-0.5 text-xs ${mutedText}`}>{t('settings.uiLanguageHint')}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label={t('settings.uiLanguage')}>
                  {languages.map((item) => {
                    const selected = lang === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          cinemaAudio.shutterClick(820);
                          setLang(item.code);
                        }}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#B86426] bg-tungsten-soft dark:border-[#E59A4D]'
                            : 'border-[#E5DFD4] bg-[#FAF6EE]/70 hover:border-stone-400 dark:border-[#2A2622] dark:bg-[#141210]/70 dark:hover:border-stone-600'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`inline-flex h-7 w-8 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-semibold tracking-[0.12em] ${
                              selected
                                ? 'bg-[#B86426] text-stone-50 dark:bg-[#E59A4D] dark:text-[#141210]'
                                : 'bg-[#EFEAE0] text-stone-600 dark:bg-[#25221E] dark:text-stone-400'
                            }`}
                          >
                            {item.tag}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">
                              {item.native}
                            </p>
                            <p className={`truncate text-[11px] ${mutedText}`}>{item.name}</p>
                          </div>
                        </div>
                        {selected && <Check size={15} className="shrink-0 text-tungsten" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </section>

              {onChangeRegion && (
                <section className="border-t border-[#EAE4D9] pt-5 space-y-2.5 dark:border-[#2A2622]">
                  <div>
                    <h3 className="text-sm font-medium text-stone-900 dark:text-stone-100">
                      {t('settings.regionLabel')}
                    </h3>
                    <p className={`mt-0.5 text-xs ${mutedText}`}>{t('settings.regionHint')}</p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SUPPORTED_REGIONS.map((r) => {
                      const active = region === r.code;
                      return (
                        <button
                          key={r.code}
                          type="button"
                          onClick={() => onChangeRegion(r.code)}
                          className={`rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#B86426] bg-tungsten-soft text-stone-950 dark:border-[#E59A4D] dark:text-stone-50'
                              : 'border-[#E5DFD4] bg-[#FAF6EE]/60 text-stone-700 hover:border-stone-400 dark:border-[#2A2622] dark:bg-[#141210]/60 dark:text-stone-300 dark:hover:border-stone-600'
                          }`}
                        >
                          <p className="font-mono text-[10px] tracking-[0.14em] text-tungsten">{r.code}</p>
                          <p className="truncate text-xs font-medium mt-0.5">{r.label}</p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}

          {activeTab === 'display' && (
            <>
              <section className="space-y-3">
                <h3 className="text-sm font-medium text-stone-900 dark:text-stone-100">
                  {t('settings.themeLabel')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      theme === 'dark'
                        ? 'border-[#B86426] bg-tungsten-soft dark:border-[#E59A4D]'
                        : 'border-[#E5DFD4] bg-[#FAF6EE]/60 hover:border-stone-400 dark:border-[#2A2622] dark:bg-[#141210]/60'
                    }`}
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#11100E] text-[#E59A4D] ring-1 ring-white/10">
                      <Moon size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                        {t('settings.themeDark')}
                      </p>
                      <p className={`text-[11px] ${mutedText}`}>#11100E · Tungsten</p>
                    </div>
                    {theme === 'dark' && <Check size={15} className="text-tungsten shrink-0" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      theme === 'light'
                        ? 'border-[#B86426] bg-tungsten-soft dark:border-[#E59A4D]'
                        : 'border-[#E5DFD4] bg-[#FAF6EE]/60 hover:border-stone-400 dark:border-[#2A2622] dark:bg-[#141210]/60'
                    }`}
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#F6F2EA] text-[#B86426] ring-1 ring-stone-300">
                      <Sun size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                        {t('settings.themeLight')}
                      </p>
                      <p className={`text-[11px] ${mutedText}`}>#F6F2EA · Editorial</p>
                    </div>
                    {theme === 'light' && <Check size={15} className="text-tungsten shrink-0" />}
                  </button>
                </div>
              </section>

              {onToggleSound && (
                <section className="flex items-center justify-between gap-4 border-t border-[#EAE4D9] pt-5 dark:border-[#2A2622]">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 text-tungsten">
                      {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                        {t('settings.foleyLabel')}
                      </p>
                      <p className={`mt-0.5 text-xs ${mutedText}`}>{t('settings.foleyHint')}</p>
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={soundEnabled}
                    onChange={() => onToggleSound()}
                    label={t('settings.foleyLabel')}
                  />
                </section>
              )}
            </>
          )}

          {activeTab === 'account' && (
            <>
              <section className="rounded-xl border border-[#E5DFD4] bg-[#FAF6EE]/70 p-4 dark:border-[#2A2622] dark:bg-[#141210]/70">
                {user ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt=""
                          className="h-10 w-10 rounded-full object-cover ring-1 ring-[#E59A4D]/60"
                        />
                      ) : (
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-tungsten-soft border border-tungsten font-serif text-lg text-tungsten">
                          {user.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">
                          {t('settings.signedInAs', { name: user.name, handle: user.handle })}
                        </p>
                        {user.email && (
                          <p className={`truncate text-xs ${mutedText}`}>{user.email}</p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => logout()}
                      className={`${secondaryButton} py-1.5 px-3 text-xs cursor-pointer`}
                    >
                      <LogOut size={13} aria-hidden="true" />
                      {t('settings.signOutBtn')}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className={`text-xs max-w-xs ${mutedText}`}>{t('settings.guestNote')}</p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        setAuthModalOpen(true);
                      }}
                      className={`${tungstenButton} py-2 px-3.5 text-xs cursor-pointer`}
                    >
                      {t('settings.signInBtn')}
                    </button>
                  </div>
                )}
              </section>

              {user && (
                <section className="space-y-4 border-t border-[#EAE4D9] pt-5 dark:border-[#2A2622]">
                  {/* Edit Display Name & @handle */}
                  <form onSubmit={handleSaveProfile} className="space-y-2.5">
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-stone-600 dark:text-stone-400">
                      Profile Identity
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        maxLength={40}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Display name"
                        className={`${inputClass} py-1.5 text-xs`}
                      />
                      <input
                        type="text"
                        required
                        maxLength={21}
                        value={editHandle}
                        onChange={(e) => setEditHandle(e.target.value)}
                        placeholder="@handle"
                        className={`${inputClass} py-1.5 text-xs font-mono`}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      {profileMsg ? (
                        <span className={`text-xs ${profileMsg.ok ? 'text-tungsten' : 'text-red-500'}`}>
                          {profileMsg.text}
                        </span>
                      ) : (
                        <span />
                      )}
                      <button
                        type="submit"
                        disabled={profileBusy}
                        className={`${secondaryButton} py-1.5 px-3 text-xs cursor-pointer`}
                      >
                        {profileBusy && <Loader2 size={12} className="animate-spin" />}
                        Save profile
                      </button>
                    </div>
                  </form>

                  {/* Change Password */}
                  <form
                    onSubmit={handleChangePassword}
                    className="space-y-2.5 border-t border-[#EAE4D9]/70 pt-4 dark:border-[#2A2622]/70"
                  >
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.12em] text-stone-600 dark:text-stone-400">
                      <KeyRound size={12} className="text-tungsten" aria-hidden="true" />
                      Change Password
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={curPw}
                        onChange={(e) => setCurPw(e.target.value)}
                        placeholder="Current password"
                        className={`${inputClass} py-1.5 text-xs`}
                      />
                      <input
                        type="password"
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={newPw}
                        onChange={(e) => setNewPw(e.target.value)}
                        placeholder="New password (8+ chars)"
                        className={`${inputClass} py-1.5 text-xs`}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      {pwMsg ? (
                        <span className={`text-xs ${pwMsg.ok ? 'text-tungsten' : 'text-red-500'}`}>
                          {pwMsg.text}
                        </span>
                      ) : (
                        <span />
                      )}
                      <button
                        type="submit"
                        disabled={pwBusy || !curPw || newPw.length < 8}
                        className={`${secondaryButton} py-1.5 px-3 text-xs cursor-pointer`}
                      >
                        {pwBusy && <Loader2 size={12} className="animate-spin" />}
                        Update password
                      </button>
                    </div>
                  </form>

                  {/* Session Revocation & Account Deletion */}
                  <div className="space-y-3 border-t border-[#EAE4D9]/70 pt-4 dark:border-[#2A2622]/70">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setRevokeMsg(null);
                          try {
                            await revokeOtherSessions();
                            setRevokeMsg('All other sessions revoked.');
                          } catch (err) {
                            setRevokeMsg(err.message || 'Could not revoke sessions.');
                          }
                        }}
                        className={`${secondaryButton} py-1.5 px-3 text-xs cursor-pointer`}
                      >
                        <ShieldAlert size={12} className="text-tungsten" aria-hidden="true" />
                        Sign out other devices
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteOpen((o) => !o)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400 transition-colors cursor-pointer"
                      >
                        <Trash2 size={12} aria-hidden="true" />
                        Delete account
                      </button>
                    </div>

                    {revokeMsg && <p className="text-xs text-tungsten">{revokeMsg}</p>}

                    {deleteOpen && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!deletePw || deleteBusy) return;
                          setDeleteBusy(true);
                          setDeleteErr(null);
                          try {
                            await deleteAccount({ password: deletePw });
                            onClose();
                          } catch (err) {
                            setDeleteErr(err.message || 'Could not delete account.');
                          } finally {
                            setDeleteBusy(false);
                          }
                        }}
                        className="rounded-xl border border-red-500/30 bg-red-500/5 p-3 space-y-2"
                      >
                        <p className="text-xs text-red-600 dark:text-red-400">
                          Permanently delete your account, cloud lists, and friendships. Enter your password to confirm:
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="password"
                            required
                            value={deletePw}
                            onChange={(e) => setDeletePw(e.target.value)}
                            placeholder="Confirm password"
                            className={`${inputClass} py-1.5 text-xs`}
                          />
                          <button
                            type="submit"
                            disabled={!deletePw || deleteBusy}
                            className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                          >
                            {deleteBusy ? 'Deleting…' : 'Confirm'}
                          </button>
                        </div>
                        {deleteErr && <p className="text-xs text-red-500">{deleteErr}</p>}
                      </form>
                    )}
                  </div>
                </section>
              )}

              {onToggleDiaryPrior && (
                <section className="flex items-center justify-between gap-4 border-t border-[#EAE4D9] pt-5 dark:border-[#2A2622]">
                  <div>
                    <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                      {t('settings.diaryPriorLabel')}
                    </p>
                    <p className={`mt-0.5 text-xs ${mutedText}`}>{t('settings.diaryPriorHint')}</p>
                  </div>
                  <ToggleSwitch
                    checked={useDiaryPrior}
                    onChange={onToggleDiaryPrior}
                    label={t('settings.diaryPriorLabel')}
                  />
                </section>
              )}

              <section className="flex flex-wrap items-center gap-2 border-t border-[#EAE4D9] pt-5 dark:border-[#2A2622]">
                {onExportBackup && (
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className={`${secondaryButton} py-2 px-3.5 text-xs cursor-pointer`}
                  >
                    <Download size={13} aria-hidden="true" />
                    {t('settings.exportBackup')}
                  </button>
                )}
                {onClearSeen && seenCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearSeen}
                    className={`${secondaryButton} py-2 px-3.5 text-xs cursor-pointer`}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    {t('settings.resetSeen', { count: seenCount })}
                  </button>
                )}
              </section>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
