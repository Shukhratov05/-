/**
 * The pace of the table: how long the dice roll, how long a «Шанс» or «Казна» card lies
 * open so that people can read it, and how long the bots wait for both.
 */
import type { DrawnCardRecord, MonopolyGameState } from './types';

/** From letting go of the dice until both lie still. */
export const DICE_MS = 950;
/** The same and a moment to read the numbers: figures, cards and bots wait for it. */
export const DICE_SHOWN_MS = DICE_MS + 350;

/** One cell of a figure's walk; `fast` is the speed-up toggle in bot matches. */
export const stepMs = (fast: boolean): number => (fast ? 75 : 130);

/** From the throw until the figure stands on its cell: only then the street or the card is dealt.
 * (Drawing a step takes a little time of its own.) */
export const arrivalMs = (state: MonopolyGameState, fast: boolean): number =>
  DICE_SHOWN_MS + (state.rolledSteps ? state.rolledSteps * (stepMs(fast) + 12) + 120 : 0);

/** The figure walks to its cell first, then the card is turned over. */
export const CARD_TURN_MS = 500;
const OWN_MS = 5000;
const RIVAL_MS = 4200;
const RIVAL_FAST_MS = 3200;

export function cardHoldMs(draw: DrawnCardRecord, localPlayerId: string, fast: boolean): number {
  return draw.playerId === localPlayerId ? OWN_MS : fast ? RIVAL_FAST_MS : RIVAL_MS;
}

/** What is left of the time to see the figure arrive and to read the bot's own cards of this throw. */
export function tablePauseMs(state: MonopolyGameState, fast: boolean, now = Date.now()): number {
  const arrival = arrivalMs(state, fast);
  const dice = state.rolledAt ? Math.max(0, Math.min(arrival, state.rolledAt + arrival - now)) : 0;
  const draws = state.draws ?? [];
  const active = state.players[state.currentPlayerIndex];
  // People read their own card at their own pace: the turn is theirs to end
  const shown = draws.filter((d) => d.playerId === active?.id && active?.isBot);
  if (!shown.length || !state.drawnAt) return dice;
  const total = arrival + CARD_TURN_MS + shown.length * (fast ? RIVAL_FAST_MS : RIVAL_MS);
  // a clock set back must not stall the match
  return Math.max(0, Math.min(total, state.drawnAt + total - now));
}
