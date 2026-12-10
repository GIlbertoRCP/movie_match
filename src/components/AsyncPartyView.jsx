import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Copy,
  Download,
  Loader2,
  QrCode as QrIcon,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import QrCode from './QrCode';
import PairwiseRound from './PairwiseRound';
import MatchBreakdown from './MatchBreakdown';
import GroupChemistryCard from './GroupChemistryCard';
import {
  fetchAsyncParty,
  setAsyncPartyMode,
  startAsyncPartyCalibration,
  undoAsyncParty,
  voteAsyncParty,
} from '../api/soloApi';
import { exportScreeningTicketPNG } from '../utils/exportTicket';
import { cinemaAudio } from '../utils/cinemaFx';
import { inputClass, primaryButton, quietButton, secondaryButton, tagChip, tungstenButton, mutedText } from './ui';

function partyUrl(code) {
  const url = new URL(window.location.href);
  url.search = `?party=${encodeURIComponent(code)}`;
  url.hash = '';
  return url.toString();
}

// Persistent 48-hour Async Watch Party ("Send a Link, Watch Friday").
// Friends calibrate on their own schedule; consensus & Group Chemistry update live.
export default function AsyncPartyView({
  code,
  savedIds = new Set(),
  onToggleSave = null,
  region = 'US',
  onExit,
}) {
  const [party, setParty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const loadParty = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAsyncParty(code);
      setParty(data);
    } catch (err) {
      setError(err.message || 'Watch party not found or expired.');
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    loadParty();
  }, [loadParty]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(partyUrl(code));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleStartMyCalibration(e) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await startAsyncPartyCalibration(code, name.trim());
      setSession(res);
    } catch (err) {
      setError(err.message || 'Could not start calibration.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVote(payload) {
    if (!session?.sessionId || busy) return;
    cinemaAudio.shutterClick(payload.neither ? 520 : 840);
    setBusy(true);
    try {
      const res = await voteAsyncParty(code, { sessionId: session.sessionId, ...payload });
      if (res.done) {
        cinemaAudio.lightsDown();
        setSession(null);
        setParty(res.party);
      } else {
        setSession(res);
      }
    } catch (err) {
      setError(err.message || 'Could not submit vote.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUndo() {
    if (!session?.sessionId || busy) return;
    setBusy(true);
    try {
      const res = await undoAsyncParty(code, { sessionId: session.sessionId });
      setSession(res);
    } catch {
      // ignore
    } finally {
      setBusy(false);
    }
  }

  async function handleChangeMode(mode) {
    try {
      const updated = await setAsyncPartyMode(code, mode);
      setParty(updated);
    } catch {
      // ignore
    }
  }

  if (session && !session.done) {
    return (
      <PairwiseRound
        round={session.round}
        totalRounds={session.totalRounds}
        calibrationStage={session.calibrationStage}
        poolSize={session.poolSize}
        pair={session.pair}
        tasteSignal={session.tasteSignal}
        busy={busy}
        canUndo={Boolean(session.canUndo)}
        onVote={handleVote}
        onUndo={handleUndo}
        onLeave={() => setSession(null)}
        leaveLabel="Back to Party"
      />
    );
  }

  const link = partyUrl(code);

  return (
    <div className="min-h-dvh ambient-bg flex flex-col">
      <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={onExit} className={`${quietButton} cursor-pointer`}>
          <ArrowLeft size={16} aria-hidden="true" />
          Home
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadParty}
            className={`${quietButton} cursor-pointer`}
            aria-label="Refresh party results"
          >
            <RefreshCw size={14} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-4xl flex-1 px-4 pb-12 pt-6 sm:px-6 space-y-7">
        {loading ? (
          <div className="py-20 text-center space-y-3">
            <Loader2 size={24} className="mx-auto animate-spin text-tungsten motion-reduce:animate-none" />
            <p className={`text-sm ${mutedText}`}>Loading async watch party {code}…</p>
          </div>
        ) : error && !party ? (
          <div className="programme-card rounded-3xl p-8 text-center space-y-4">
            <h1 className="font-serif text-3xl text-stone-900 dark:text-stone-50">
              Party link expired or not found
            </h1>
            <p className={`text-sm ${mutedText}`}>{error}</p>
            <button type="button" onClick={onExit} className={`${primaryButton} cursor-pointer`}>
              Return to Movie Match
            </button>
          </div>
        ) : party ? (
          <>
            {/* Async Party Marquee Card */}
            <section className="programme-card film-gate rounded-3xl p-5 sm:p-7 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-tungsten">
                    <CalendarClock size={12} aria-hidden="true" />
                    Async 48h Watch Party · {party.code}
                  </p>
                  <h1 className="mt-1 font-serif text-3xl sm:text-4xl text-stone-900 dark:text-stone-50">
                    {party.title}
                  </h1>
                  <p className={`mt-1 text-sm ${mutedText}`}>
                    Hosted by {party.hostName} · {party.poolSize.toLocaleString()} watchable films ·{' '}
                    {party.participants.length}{' '}
                    {party.participants.length === 1 ? 'person' : 'people'} calibrated so far
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className={`${secondaryButton} px-3.5 py-2 text-xs cursor-pointer`}
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? 'Link copied' : 'Copy invite link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrOpen((o) => !o)}
                    className={`${secondaryButton} px-3 py-2 text-xs cursor-pointer`}
                  >
                    <QrIcon size={14} /> QR
                  </button>
                </div>
              </div>

              {qrOpen && (
                <div className="flex justify-center pt-1">
                  <div className="inline-flex flex-col items-center gap-2 rounded-2xl border border-[#EAE4D9] bg-[#FBF9F5] p-4 dark:border-[#2A2622] dark:bg-[#141210]">
                    <QrCode value={link} size={136} label={`Join async party ${party.code}`} />
                    <span className={`text-xs ${mutedText}`}>Scan anytime before movie night</span>
                  </div>
                </div>
              )}

              {/* Participants Strip */}
              {party.participants.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-xs mr-1 inline-flex items-center gap-1 ${mutedText}`}>
                    <Users size={12} /> Locked in:
                  </span>
                  {party.participants.map((p) => (
                    <span key={p.id} className={tagChip}>
                      {p.name}
                    </span>
                  ))}
                </div>
              )}

              {/* Add Your Taste Form */}
              <form
                onSubmit={handleStartMyCalibration}
                className="ticket-tear pt-4 flex flex-col sm:flex-row gap-2.5 sm:items-center"
              >
                <input
                  type="text"
                  value={name}
                  maxLength={20}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name to add your taste…"
                  className={`${inputClass} py-2.5 text-sm sm:max-w-xs`}
                />
                <button
                  type="submit"
                  disabled={!name.trim() || busy}
                  className={`${tungstenButton} px-5 py-2.5 text-sm cursor-pointer`}
                >
                  {busy ? (
                    <Loader2 size={15} className="animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Sparkles size={15} />
                  )}
                  Add my 6 choices
                </button>
              </form>
              {error && <p className="text-xs text-stone-600 dark:text-stone-400">{error}</p>}
            </section>

            {/* Live Converging Group Chemistry + Recommendations */}
            {party.participants.length > 0 ? (
              <div className="space-y-6">
                <GroupChemistryCard chemistry={party.chemistry} />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      exportScreeningTicketPNG({
                        eyebrow: `${party.title.toUpperCase()} · ASYNC PARTY`,
                        recommendations: party.recommendations,
                        chemistry: party.chemistry,
                        roomCode: party.code,
                        isMultiplayer: true,
                      })
                    }
                    className={`${secondaryButton} px-4 py-2 text-xs cursor-pointer`}
                  >
                    <Download size={14} aria-hidden="true" />
                    Export 1200×675 PNG Ticket
                  </button>
                </div>

                <MatchBreakdown
                  recommendations={party.recommendations}
                  savedIds={savedIds}
                  region={region}
                  onToggleSave={onToggleSave}
                  isMultiplayer
                  isHost
                  consensusMode={party.mode}
                  onChangeConsensusMode={handleChangeMode}
                />
              </div>
            ) : (
              <div className="programme-card rounded-2xl p-8 text-center space-y-2">
                <p className="font-serif text-2xl text-stone-900 dark:text-stone-50">
                  Be the first to calibrate
                </p>
                <p className={`text-sm max-w-md mx-auto ${mutedText}`}>
                  Enter your name above to run 6 quick choices, then drop the link in your group chat. As friends finish throughout the day, the Top 3 and Taste Constellation will update live.
                </p>
              </div>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}
