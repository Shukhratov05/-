/**
 * The «Шанс» or «Казна» card just turned over: as large as a street's card, with
 * a printed picture, the text and what it meant for the player in money.
 */
import React, { useEffect, useState } from 'react';
import { CARD_TURN_MS, cardHoldMs } from '../game/drawnCards';
import type { DrawnCardRecord, EventCard, MonopolyGameState } from '../game/types';

const SOFT = 0.4;
const fmt = (n: number) => n.toLocaleString('ru-RU');

/** Two-tone pictures in the manner of the game's own icons (see TableIcons). */
const ART = {
  income: (
    <>
      <g opacity={SOFT}>
        <ellipse cx="22" cy="49" rx="14" ry="5" />
        <path d="M8 43c0 3 6 5 14 5s14-2 14-5v5c0 3-6 5-14 5S8 51 8 48Z" />
        <ellipse cx="42" cy="41" rx="14" ry="5" />
        <path d="M28 41v11c0 3 6 5 14 5s14-2 14-5V41c0 3-6 5-14 5s-14-2-14-5Z" />
      </g>
      <ellipse cx="22" cy="39" rx="14" ry="5" />
      <ellipse cx="42" cy="30" rx="14" ry="5" />
      <path d="M28 33.5c2.5 2.3 7.7 3.5 14 3.5s11.5-1.2 14-3.5V36c0 3-6 5-14 5s-14-2-14-5Z" />
      <path d="M32 6l9 9h-5.5v8h-7v-8H23Z" />
    </>
  ),
  expense: (
    <>
      <path opacity={SOFT} d="M14 6h30v50l-5-3.5-5 3.5-5-3.5-5 3.5-5-3.5-5 3.5Z" />
      <path d="M20 14h18v3.5H20zM20 22h18v3.5H20zM20 30h11v3.5H20z" />
      <circle cx="45" cy="43" r="12" />
      <path d="M38.5 41h13v4h-13z" fill="var(--art-paper)" />
    </>
  ),
  pass: (
    <>
      <path opacity={SOFT} d="M30 27h28v8h-4v7h-7v-7h-4v5h-6v-5h-7Z" />
      <path fillRule="evenodd" d="M21 14a17 17 0 1 1 0 34 17 17 0 0 1 0-34Zm0 9a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z" />
    </>
  ),
  jail: (
    <>
      <path opacity={SOFT} d="M10 12h44v42H10z" />
      <path d="M7 8h50v6H7zM7 51h50v6H7zM13 14h5v37h-5zM24 14h5v37h-5zM35 14h5v37h-5zM46 14h5v37h-5z" />
    </>
  ),
  start: (
    <>
      <path opacity={SOFT} d="M16 10h34l-7 10 7 10H16Z" />
      <path d="M12 6h5v52h-5zM22 44h34l-7-7h7l10 10-10 10h-7l7-7H22Z" transform="translate(-4 0)" />
    </>
  ),
  ahead: (
    <>
      <path opacity={SOFT} d="M6 40h14v12H6zM25 40h14v12H25z" />
      <path d="M44 40h14v12H44zM9 34C12 18 26 10 42 17l3-7 9 17-19 4 3-7c-11-4-20 1-23 10Z" />
    </>
  ),
  back: (
    <>
      <path opacity={SOFT} d="M44 40h14v12H44zM25 40h14v12H25z" />
      <path d="M6 40h14v12H6zM55 34C52 18 38 10 22 17l-3-7-9 17 19 4-3-7c11-4 20 1 23 10Z" />
    </>
  ),
  plane: (
    <>
      <path opacity={SOFT} d="M6 52h52v5H6z" />
      <path d="M57 13c2.6 2.6 1.2 6-1.6 8.2L45 29.5l3 17-4.5 2.5L37 35l-10 7.5.5 6-3.5 2.5-4-7.5-7.5-4 2.5-3.5 6 .5L28.5 26 14 20l2.5-4.5 17.5 2.5 9-9.5C46 5.5 54.5 10.5 57 13Z" />
    </>
  ),
  gift: (
    <>
      <path opacity={SOFT} d="M11 30h42v27H11z" />
      <path d="M7 19h50v10H7zM28.5 29h7v28h-7zM32 18c-4-9-10-13-14.5-10.5S16 18 32 18Zm0 0c4-9 10-13 14.5-10.5S48 18 32 18Z" />
    </>
  ),
  treat: (
    <>
      <path opacity={SOFT} d="M8 44h48v9H8z" />
      <circle cx="17" cy="16" r="7" />
      <circle cx="47" cy="16" r="7" />
      <circle cx="32" cy="12" r="7" />
      <path d="M6 37c0-8 5-12 11-12s8 2 9 4c1-4 3-7 6-7s5 3 6 7c1-2 3-4 9-4s11 4 11 12v4H6Z" />
    </>
  ),
  repair: (
    <>
      <path opacity={SOFT} d="M8 57V31L27 15l19 16v26Z" />
      <path d="M40 7l16 9-4 7-5-2.8L31 49l-6-3.5 16-28.5-5-3Z" />
    </>
  ),
};

function artOf(card: EventCard): React.ReactNode {
  if (card.goToJail) return ART.jail;
  if (card.jailFree) return ART.pass;
  if (card.moveToNearest) return ART.plane;
  if (card.moveTo !== undefined) return ART.start;
  if (card.moveSteps) return card.moveSteps > 0 ? ART.ahead : ART.back;
  if (card.repairPerHouse || card.repairPerHotel) return ART.repair;
  if (card.collectFromEach) return ART.gift;
  if (card.payEach) return ART.treat;
  return (card.cashDelta ?? 0) < 0 ? ART.expense : ART.income;
}

/** The result in a few words, when it is not money. */
function outcome(card: EventCard): string {
  if (card.goToJail) return 'В тюрьму';
  if (card.jailFree) return 'Пропуск сохранён';
  if (card.moveToNearest) return 'Перелёт';
  if (card.moveTo !== undefined) return 'На Старт';
  if (card.moveSteps) return card.moveSteps > 0 ? `${card.moveSteps} клетки вперёд` : `${-card.moveSteps} клетки назад`;
  return card.repairPerHouse ? 'Чинить нечего' : 'Без денег';
}

/** Keeps a sign and its number on one line. */
const glue = (text: string) => text.replace(/([+−-])\s?(\d)/g, '$1\u2060$2').replace(/(\d) (\d{3})/g, '$1\u00a0$2');

export function FortuneCard({
  draw,
  gameState,
  localPlayerId,
  roomy = false,
  onClose,
}: {
  draw: DrawnCardRecord;
  gameState: MonopolyGameState;
  localPlayerId: string;
  /** Desktop: larger type. */
  roomy?: boolean;
  onClose: () => void;
}) {
  const { card, cash } = draw;
  const chance = card.deck === 'chance';
  const who = gameState.players.find((p) => p.id === draw.playerId);
  const you = draw.playerId === localPlayerId;
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={`${chance ? 'Шанс' : 'Казна'}. ${card.title}. ${card.description} Нажмите, чтобы закрыть`}
      className="pb-card fortune-card w-full h-full flex flex-col overflow-hidden text-center animate-draw"
      data-deck={card.deck}
      data-testid="fortune-card"
    >
      <span className="fortune-head shrink-0 w-full flex items-center justify-between gap-2 px-3 h-[32px]">
        <span className="font-display text-[16px] font-extrabold">{chance ? 'Шанс' : 'Казна'}</span>
        <span className="text-[12.5px] font-bold truncate inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border border-white/80 shrink-0" style={{ backgroundColor: who?.color }} />
          {you ? 'Ваша карта' : who?.name}
        </span>
      </span>
      <span className="fortune-art flex-1 min-h-[34px] w-full flex items-center justify-center overflow-hidden" aria-hidden="true">
        <svg viewBox="0 0 64 64" className="h-[78%] max-h-[120px]" fill="currentColor">
          {artOf(card)}
        </svg>
      </span>
      <span className={`shrink-0 w-full px-3 ${roomy ? 'pt-3 pb-3.5' : 'pt-1.5 pb-2'} flex flex-col items-center`}>
        <span className={`font-display font-bold leading-tight ${roomy ? 'text-[22px]' : 'text-[17px]'}`}>{card.title}</span>
        <span className={`leading-snug mt-0.5 text-balance ${roomy ? 'text-[15.5px]' : 'text-[13.5px]'}`}>{glue(card.description)}</span>
        <span className={`fortune-sum font-mono-num font-black leading-none mt-1.5 ${roomy ? 'text-[26px]' : 'text-[20px]'}`} data-sign={cash > 0 ? 'plus' : cash < 0 ? 'minus' : undefined}>
          {cash !== 0 ? `${cash > 0 ? '+' : '−'}${fmt(Math.abs(cash))} ${gameState.currencySymbol || 'M'}` : outcome(card)}
        </span>
      </span>
    </button>
  );
}

/**
 * Which card lies open now. Each one is shown for a while even if it has already
 * moved the figure on; the last one stays until the turn ends. A tap puts it away.
 */
export function useDrawnCard(gameState: MonopolyGameState, localPlayerId: string, rollingAnim: boolean, fast: boolean) {
  const seq = gameState.lastDiceRollSeq ?? 0;
  const draws = gameState.draws ?? [];
  const [at, setAt] = useState({ seq, index: 0, phase: 'wait' as 'wait' | 'open' | 'read' });
  const now = at.seq === seq ? at : { seq, index: 0, phase: 'wait' as const };
  const draw = draws[now.index];
  const has = Boolean(draw) && !rollingAnim;
  const last = now.index === draws.length - 1;

  useEffect(() => {
    if (!has) return;
    const next = () => setAt({ seq, index: now.index + 1, phase: 'open' });
    if (now.phase === 'read') {
      if (!last) next();
      return;
    }
    const t = setTimeout(
      () => setAt({ seq, index: now.index, phase: now.phase === 'wait' ? 'open' : 'read' }),
      now.phase === 'wait' ? CARD_TURN_MS : cardHoldMs(draw, localPlayerId, fast)
    );
    return () => clearTimeout(t);
    // the card itself never changes within a throw
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [has, last, seq, now.index, now.phase, localPlayerId, fast]);

  const turnOver = gameState.phase !== 'awaiting_end_turn' || gameState.players[gameState.currentPlayerIndex]?.id !== draw?.playerId;
  const open = has && (now.phase === 'open' || (now.phase === 'read' && !turnOver));
  return {
    draw: open ? draw : null,
    close: () => setAt({ seq, index: now.index + 1, phase: 'open' }),
  };
}
