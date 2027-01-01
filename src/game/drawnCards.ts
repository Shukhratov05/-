/**
 * «Шанс» and «Казна» cards as an event on the table: how long a card lies open, so
 * that people can read it, and how long the bots wait for that.
 */
import type { DrawnCardRecord, MonopolyGameState } from './types';

/** The figure walks to its cell first, then the card is turned over. */
export const CARD_TURN_MS = 500;
const OWN_MS = 4200;
const RIVAL_MS = 2900;
const RIVAL_FAST_MS = 2000;

export function cardHoldMs(draw: DrawnCardRecord, localPlayerId: string, fast: boolean): number {
  return draw.playerId === localPlayerId ? OWN_MS : fast ? RIVAL_FAST_MS : RIVAL_MS;
}

/** What is left of the time to read the bot's own cards of this throw. */
export function cardPauseMs(state: MonopolyGameState, fast: boolean, now = Date.now()): number {
  const draws = state.draws ?? [];
  const active = state.players[state.currentPlayerIndex];
  // People read their own card at their own pace: the turn is theirs to end
  const shown = draws.filter((d) => d.playerId === active?.id && active?.isBot);
  if (!shown.length || !state.drawnAt) return 0;
  const total = CARD_TURN_MS + shown.length * (fast ? RIVAL_FAST_MS : RIVAL_MS);
  // a clock set back must not stall the match
  return Math.max(0, Math.min(total, state.drawnAt + total - now));
}
