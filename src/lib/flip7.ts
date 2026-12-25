// Types and pure rules for the Flip 7 scoreboard. No imports, so `node --test` can load it; the
// API client is flip7Api.ts.

// Mirrors api/app/schemas/flip7.py.
export type Flip7Player = {
  id: number;
  name: string;
  // By finished rounds only, so rows do not move while a round is being entered. Tied players
  // share a place: 1, 2, 2, 4.
  place: number;
  total: number;
  // Index 0 is round 1. null is "not entered", which is different from 0 (a bust).
  scores: (number | null)[];
};

export type Flip7Game = {
  code: string;
  version: number;
  round: number;
  waitingOn: number[];
  winnerId: number | null;
  // Nothing has changed since a new game cleared the scores, so they can come back.
  canUndoRestart: boolean;
  // In order of place.
  players: Flip7Player[];
};

// Mirror the limits in api/app/models/flip7.py, which are the real bounds.
export const CODE_LENGTH = 4;
export const MAX_NAME_LENGTH = 20;
export const MAX_ROUND_SCORE = 171;

export function normalizeCode(raw: string): string {
  return raw
    .replace(/[^a-z]/gi, "")
    .toUpperCase()
    .slice(0, CODE_LENGTH);
}

export function isCode(raw: string): boolean {
  return /^[a-z]{4}$/i.test(raw);
}

export function gamePath(code: string): string {
  return `/flip7/${code}`;
}

/** The leaderboard, except that while someone is typing a score the rows stay in the order they
 *  were in when the editor opened. Another phone finishing the round would otherwise move the open row, and a
 *  moved DOM node loses focus, which closes the keyboard. */
export function displayOrder(players: Flip7Player[], held: number[] | null): Flip7Player[] {
  if (held === null) return players;
  const position = (p: Flip7Player) => {
    const i = held.indexOf(p.id);
    return i === -1 ? held.length : i;
  };
  // toSorted would be the modern spelling, but older phones lack it.
  return [...players].sort((a, b) => position(a) - position(b));
}

export function waitingText(game: Flip7Game): string {
  const names = game.players.filter((p) => game.waitingOn.includes(p.id)).map((p) => p.name);
  if (names.length === 0) return "";
  if (names.length === game.players.length) return "Waiting on everyone";
  if (names.length > 3) return `Waiting on ${names.length} players`;
  if (names.length === 1) return `Waiting on ${names[0]}`;
  return `Waiting on ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Whether some, but not all, of the current round is entered, so there is an "everyone else". */
export function canBustRest(game: Flip7Game): boolean {
  return (
    game.waitingOn.length > 0 &&
    game.players.some((p) => (p.scores[game.round - 1] ?? null) !== null)
  );
}

/** Whether any score is entered, so there is something for a new game to clear. */
export function hasScores(game: Flip7Game): boolean {
  return game.players.some((p) => p.scores.length > 0);
}

type Span = { top: number; bottom: number };

/** How far to scroll to centre `box` in the visible `band`. 0 when it is already all in view. A
 *  box taller than the band is lined up by its top, where the field is. */
export function scrollToReveal(box: Span, band: Span): number {
  if (box.top >= band.top && box.bottom <= band.bottom) return 0;
  const slack = band.bottom - band.top - (box.bottom - box.top);
  return Math.round(box.top - band.top - Math.max(0, slack / 2));
}
