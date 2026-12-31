/**
 * One line of the match's record: a dot in the colour of the player it is about,
 * their name, the streets and the sums set apart, so it can be read at a glance.
 */
import React from 'react';
import { seatInk } from '../game/themes';
import type { GameLogEntry, GamePlayer } from '../game/types';

/** «quoted» streets, and sums with their currency («+1 500 M») */
const PARTS = /(«[^»]+»|[+\-−]?\d[\d\s\u00a0]*\s?(?:M|₽|₿|\$)(?![\wА-Яа-я]))/g;
const PICTOGRAMS = /^[^\p{L}\p{N}«]+/u;

/** The player the line starts with: the longest name wins, «Алина» is not «Али». */
function actorOf(clean: string, players: GamePlayer[]): GamePlayer | undefined {
  return players
    .filter((p) => clean.startsWith(p.name))
    .sort((a, b) => b.name.length - a.name.length)[0];
}

export function FeedText({ text, players }: { text: string; players: GamePlayer[] }) {
  const clean = text.replace(PICTOGRAMS, '');
  const actor = actorOf(clean, players);
  const rest = actor ? clean.slice(actor.name.length) : clean;
  return (
    <>
      {actor && <b style={{ color: seatInk(actor.color) }}>{actor.name}</b>}
      {rest.split(PARTS).map((part, i) =>
        i % 2 === 0 ? (
          part
        ) : (
          <b key={i} className="whitespace-nowrap">
            {part.trim().replace(/^-/, '−').replace(/\s/g, '\u00a0')}
          </b>
        )
      )}
    </>
  );
}

/** Whose colour marks the line: the one it starts with, else anyone named in it. */
export function feedColor(text: string, players: GamePlayer[]): string | undefined {
  const clean = text.replace(PICTOGRAMS, '');
  return (actorOf(clean, players) ?? players.find((p) => clean.includes(p.name)))?.color;
}

export function FeedLine({
  log,
  players,
  className = '',
  style,
  wrap = false,
}: {
  log: GameLogEntry;
  players: GamePlayer[];
  className?: string;
  style?: React.CSSProperties;
  /** Long lines go on to the next row instead of being cut. */
  wrap?: boolean;
}) {
  return (
    <span className={`flex gap-2 ${wrap ? 'items-start' : 'items-center'} ${className}`} style={style}>
      <span
        className={`feed-dot shrink-0 w-[7px] h-[7px] rounded-full ${wrap ? 'mt-[0.42em]' : ''}`}
        style={{ backgroundColor: feedColor(log.text, players) ?? 'var(--t-muted)' }}
      />
      <span className={`min-w-0 flex-1 ${wrap ? '' : 'truncate'}`}>
        <FeedText text={log.text} players={players} />
      </span>
    </span>
  );
}
