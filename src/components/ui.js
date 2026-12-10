// Shared control styles for MovieMatch v2 ("The Late Screening Programme").

export const inputClass =
  'w-full rounded-xl border border-stone-300/90 dark:border-stone-700/90 bg-[#FBF9F5] dark:bg-[#141210] px-4 py-3 text-base text-stone-900 dark:text-stone-100 placeholder:text-stone-500 dark:placeholder:text-stone-400 caret-stone-900 dark:caret-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B86426] dark:focus-visible:ring-[#E59A4D] disabled:opacity-60';

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm sm:text-base font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#B86426] dark:focus-visible:ring-[#E59A4D] focus-visible:ring-offset-[#F6F2EA] dark:focus-visible:ring-offset-[#11100E] disabled:cursor-not-allowed disabled:opacity-40';

export const primaryButton = `${buttonBase} bg-stone-900 text-stone-50 hover:bg-stone-800 active:scale-[0.99] dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200`;

export const tungstenButton = `${buttonBase} bg-[#B86426] text-stone-50 hover:bg-[#A3561F] active:scale-[0.99] dark:bg-[#E59A4D] dark:text-[#161310] dark:hover:bg-[#EEA961]`;

export const secondaryButton = `${buttonBase} bg-[#EFEAE0]/80 text-stone-900 hover:bg-[#E5DEC9]/80 dark:bg-[#25221E] dark:text-stone-100 dark:hover:bg-[#312D27]`;

export const quietButton =
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-stone-600 hover:bg-stone-200/70 hover:text-stone-900 dark:text-stone-400 dark:hover:bg-stone-800/70 dark:hover:text-stone-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B86426] dark:focus-visible:ring-[#E59A4D]';

export const tagChip =
  'inline-flex items-center rounded-full bg-[#EFEAE0] px-2.5 py-0.5 text-[11px] font-medium text-stone-700 dark:bg-[#26231F] dark:text-stone-300';

export const tungstenChip =
  'inline-flex items-center gap-1 rounded-full bg-tungsten-soft border border-tungsten px-2.5 py-0.5 text-[11px] font-medium text-tungsten';

export const mutedText = 'text-stone-600 dark:text-stone-400';
