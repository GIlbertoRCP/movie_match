import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Users, X } from 'lucide-react';
import { tungstenButton } from './ui';

// Floating real-time screening room invitation banner delivered via Socket.io.
export default function InviteToast({ invite, busy = false, onAccept, onDismiss }) {
  const reduced = useReducedMotion();
  if (!invite) return null;

  return (
    <motion.aside
      role="status"
      aria-live="polite"
      initial={reduced ? false : { opacity: 0, y: -20, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? undefined : { opacity: 0, y: -16, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className="fixed right-4 top-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-[#E59A4D]/65 bg-[#141210]/95 p-4 text-stone-100 shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {invite.fromUser?.avatarUrl ? (
            <img
              src={invite.fromUser.avatarUrl}
              alt=""
              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[#E59A4D]/60"
            />
          ) : (
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#E59A4D]/20 text-[#E59A4D]">
              <Users size={16} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#E59A4D]">
              Live Watch Party Invite · {invite.roomCode}
            </p>
            <p className="truncate font-serif text-lg leading-snug text-stone-50">
              {invite.fromUser?.name || 'A friend'} invited you
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss invite"
          className="rounded-full p-1 text-stone-400 hover:text-stone-100 cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-xl px-3 py-1.5 text-xs text-stone-400 hover:text-stone-100 cursor-pointer"
        >
          Later
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onAccept(invite)}
          className={`${tungstenButton} px-4 py-1.5 text-xs cursor-pointer`}
        >
          Join in 1 Click
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      </div>
    </motion.aside>
  );
}
