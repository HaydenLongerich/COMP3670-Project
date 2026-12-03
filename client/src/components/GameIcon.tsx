import type { TableGame } from '@group22/shared';

// Simple line icons for the games (instead of emojis). They draw in `currentColor`,
// so each card colours its icon with the game's own palette colour.

const paths: Record<TableGame, React.ReactNode> = {
  // A noughts-and-crosses grid with an X and an O.
  tictactoe: (
    <>
      <path d="M9 3v18M15 3v18M3 9h18M3 15h18" opacity="0.35" />
      <path d="M4.5 4.5l3 3M7.5 4.5l-3 3" />
      <circle cx="18" cy="18" r="1.8" />
    </>
  ),
  // A Connect 4 board: a frame with discs, two of them filled.
  connect4: (
    <>
      <rect x="3" y="4" width="18" height="15" rx="2.5" />
      <circle cx="8" cy="9" r="1.6" />
      <circle cx="12" cy="9" r="1.6" />
      <circle cx="16" cy="9" r="1.6" fill="currentColor" />
      <circle cx="8" cy="14" r="1.6" fill="currentColor" />
      <circle cx="12" cy="14" r="1.6" fill="currentColor" />
      <circle cx="16" cy="14" r="1.6" />
      <path d="M6 19v2M18 19v2" />
    </>
  ),
  // A gallows with a rope, over a word's blank letters.
  hangman: (
    <>
      <path d="M5 20h9M8 20V4h8v3" />
      <circle cx="16" cy="9.5" r="2.2" />
      <path d="M16 11.7v4M16 13l-2 1.5M16 13l2 1.5" />
    </>
  ),
  // A ship on the water.
  battleship: (
    <>
      <path d="M3 14h18l-2.5 4.5h-13z" />
      <path d="M8 14v-3h7v3M11 11V7h2v4" />
      <path d="M2.5 21c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1" />
    </>
  ),
  // S O S, struck through like a scored line.
  sos: (
    <>
      <path d="M8 8.6C7.5 7.9 6.8 7.5 5.9 7.5 4.7 7.5 3.8 8.2 3.8 9.2c0 2.3 4.4 1.4 4.4 3.8 0 1-1 1.7-2.3 1.7-1 0-1.8-.4-2.3-1.1" />
      <circle cx="12" cy="11.1" r="3.2" />
      <path d="M20.2 8.6c-.5-.7-1.2-1.1-2.1-1.1-1.2 0-2.1.7-2.1 1.7 0 2.3 4.4 1.4 4.4 3.8 0 1-1 1.7-2.3 1.7-1 0-1.8-.4-2.3-1.1" />
      <path d="M2 11.1h20" />
    </>
  ),
  // A speech bubble with a question mark.
  trivia: (
    <>
      <path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9l-4 3.5V17H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
      <path d="M10 9.2a2 2 0 1 1 2.8 1.9c-.5.3-.8.7-.8 1.3v.3" />
      <circle cx="12" cy="14.6" r="0.4" fill="currentColor" />
    </>
  ),
};

export default function GameIcon({ game, size = 28 }: { game: TableGame; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[game]}
    </svg>
  );
}

/** A tick, for "correct" / "done". */
export function CheckIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

/** A cross, for "wrong". */
export function CrossIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  );
}
