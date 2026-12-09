import React from 'react';
import { Check } from 'lucide-react';

const initial = (name) => name.trim().charAt(0).toUpperCase() || '?';

// Everyone in the room as a compact progress row; a chip flips to inverted ink when finished.
export default function PlayerChips({ players, you, totalRounds = 6 }) {
  return (
    <ul className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" aria-label="Players">
      {players.map((p) => {
        const isYou = p.id === you;
        const label = isYou ? 'You' : p.name;
        const done = Boolean(p.finished);
        const progress =
          typeof p.roundsDone === 'number' && !done ? `${p.roundsDone}/${totalRounds}` : null;

        return (
          <li
            key={p.id}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-sm transition-colors duration-300 motion-reduce:transition-none ${
              done
                ? 'border-stone-900 bg-stone-900 text-stone-50 dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                : p.connected
                  ? 'border-stone-300 text-stone-800 dark:border-stone-700 dark:text-stone-200'
                  : 'border-dashed border-stone-400 text-stone-600 dark:border-stone-600 dark:text-stone-400'
            }`}
          >
            <span
              className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold ${
                done
                  ? 'bg-stone-700 text-stone-50 dark:bg-stone-300 dark:text-stone-900'
                  : 'bg-stone-200 dark:bg-stone-800'
              }`}
              aria-hidden="true"
            >
              {done ? <Check size={13} strokeWidth={3} /> : initial(p.name)}
            </span>
            <span>{label}</span>
            {progress && (
              <span className="font-serif text-xs tabular-nums opacity-75">{progress}</span>
            )}
            <span className="sr-only">
              {done ? ', calibration finished' : progress ? `, ${progress} rounds done` : ''}
              {p.connected ? '' : ', away'}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
