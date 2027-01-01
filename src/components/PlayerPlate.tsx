/**
 * A player's name card: the figurine stands on it, next to it the name, the cash and
 * the capital. The same card serves the phone (upright and on its side) and the desktop.
 */
import React from 'react';
import { calculateNetWorth } from '../game/monopolyEngine';
import type { GamePlayer, MonopolyGameState } from '../game/types';
import { TokenFigure } from './IconsAndSprites';

const fmt = (n: number) => n.toLocaleString('ru-RU');
const thousands = (n: number) => `${(n / 1000).toFixed(1).replace('.', ',')}к`;

export function PlayerPlate({
  player,
  gameState,
  turn,
  picked = false,
  you,
  wide = false,
  showWorth = true,
  onClick,
  label,
  children,
}: {
  player: GamePlayer;
  gameState: MonopolyGameState;
  /** It is this player's turn. */
  turn: boolean;
  /** Tapped: their streets are lit up on the board. */
  picked?: boolean;
  /** This is the player holding the phone. */
  you: boolean;
  /** Desktop: larger type and figurine. */
  wide?: boolean;
  showWorth?: boolean;
  onClick: () => void;
  label?: string;
  /** Money change that drops out of the card. */
  children?: React.ReactNode;
}) {
  const p = player;
  const worth = showWorth && Boolean(gameState.maxRounds) && !p.bankrupt;
  return (
    <div className="relative min-w-0">
      <button
        type="button"
        onClick={onClick}
        aria-pressed={picked}
        aria-label={label}
        data-turn={turn || undefined}
        data-picked={picked || undefined}
        className={`pb-chip player-plate relative w-full min-w-0 flex items-center text-left ${wide ? 'gap-2 pl-[54px] pr-2 py-2' : 'pl-[31px] pr-1 py-[5px]'} ${p.bankrupt ? 'opacity-45' : ''}`}
        style={{ ['--seat' as string]: p.color, ['--field' as string]: wide ? '48px' : '28px' }}
      >
        <span className={`absolute bottom-[5px] ${wide ? 'left-[26px]' : 'left-[15px]'} w-0 h-0`}>
          <TokenFigure tokenId={p.equipped.token} color={p.color} height={wide ? 58 : 36} />
        </span>
        <span className="min-w-0 flex-1 leading-none">
          <span className={`flex items-center gap-1 font-bold ${wide ? 'text-[13.5px]' : 'text-[11.5px]'}`}>
            <span className="truncate leading-[1.2]">{you ? 'Вы' : p.name}</span>
          </span>
          <span className={`block font-mono-num font-extrabold text-[var(--pb-money)] leading-[1.15] whitespace-nowrap ${wide ? 'text-[18px]' : 'text-[14.5px]'}`}>
            {p.bankrupt ? 'банкрот' : fmt(p.money)}
          </span>
          {(worth || p.inJail) && !p.bankrupt && (
            <span className={`block leading-[1.2] whitespace-nowrap opacity-80 ${wide ? 'text-[12px]' : 'text-[11px]'}`} title="Капитал: деньги, улицы и дома. По нему решается победа">
              {p.inJail ? <b className="text-[var(--pb-card-bad)]">в тюрьме</b> : wide ? `капитал ${thousands(calculateNetWorth(gameState, p.id))}` : `кап. ${thousands(calculateNetWorth(gameState, p.id))}`}
            </span>
          )}
        </span>
      </button>
      {children}
    </div>
  );
}
