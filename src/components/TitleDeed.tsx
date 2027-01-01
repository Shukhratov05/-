/**
 * The title deed of a street, as printed: coloured head, photo, the list of rents with
 * dotted leaders, the bank's terms below. What the owner can do goes under it (children).
 */
import React from 'react';
import { X } from 'lucide-react';
import { DISTRICT_COLORS, JAIL_BAIL, getBoardTiles } from '../game/catalog';
import { calculateRent, hasFullMonopoly } from '../game/monopolyEngine';
import type { BoardTile, MonopolyGameState } from '../game/types';
import { bandInk, fmt, tileAccent } from './Board2D';
import { CityPhotoTile } from './CityPhotoTile';
import { TokenFigure } from './IconsAndSprites';
import { CornerMark, HotelMark, HouseMark } from './TableIcons';

function Row({ label, value, on }: { label: React.ReactNode; value: string; on?: boolean }) {
  return (
    <div className="leader-row deed-row" data-on={on || undefined}>
      <span className="inline-flex items-center gap-[3px]">{label}</span>
      <span className="font-mono-num font-bold">{value}</span>
    </div>
  );
}

export function TitleDeed({
  tile,
  gameState,
  localPlayerId,
  onClose,
  children,
}: {
  tile: BoardTile;
  gameState: MonopolyGameState;
  localPlayerId: string;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || 'M';
  const sum = (n: number) => `${fmt(Math.round(n))} ${cur}`;
  const mult = gameState.rentMultiplier || 1;
  const own = gameState.ownership[tile.id];
  const owner = own ? gameState.players.find((p) => p.id === own.ownerId) : undefined;
  const full = Boolean(own && tile.group && hasFullMonopoly(gameState, own.ownerId, tile));
  const live = Boolean(own && !own.mortgaged);
  const sameKind = tiles.filter((t) => (tile.group ? t.group === tile.group && t.kind === 'property' : t.kind === tile.kind));
  // airports and energy: a pledged one does not count for the rent
  const working = own ? sameKind.filter((t) => gameState.ownership[t.id]?.ownerId === own.ownerId && !gameState.ownership[t.id]?.mortgaged).length : 0;
  const accent = tileAccent(tile, true);
  const band = bandInk(accent);
  const kindName = tile.group
    ? `${DISTRICT_COLORS[tile.group].name} улица`
    : tile.kind === 'station'
    ? tile.country === 'Вокзал' ? 'Вокзал' : 'Аэропорт'
    : tile.kind === 'utility'
    ? 'Энергия'
    : 'Поле доски';

  const about: Partial<Record<BoardTile['kind'], string>> = {
    corner_go: `Кто проходит «Старт», получает ${sum(gameState.goSalary)}.`,
    corner_parking: `Здесь копятся штрафы и налоги. Сейчас лежит ${sum(gameState.parkingPool)}.`,
    corner_jail: `Попали сюда ходом: вы просто в гостях. Под стражу отправляет клетка «Арест». Выйти можно дублем, за штраф ${sum(JAIL_BAIL)} или по карте пропуска.`,
    corner_goto_jail: 'Фишка сразу отправляется в тюрьму, зарплата за круг не платится.',
    chance: 'Возьмите верхнюю карту колоды «Шанс»: деньги, переход или штраф.',
    treasury: 'Возьмите верхнюю карту колоды «Казна»: выплаты, сборы и подарки.',
    tax: `Налог ${sum(tile.taxAmount ?? 0)} в фонд стоянки.`,
  };

  return (
    <div className="paper theme-surface title-deed relative w-full max-w-[400px] max-h-[92%] overflow-y-auto overscroll-contain shadow-2xl animate-deal">
      <button type="button" onClick={onClose} aria-label="Закрыть карточку города" className="absolute z-10 top-2 right-2 w-11 h-11 flex items-center justify-center" style={{ color: band.ink }}>
        <X className="w-5 h-5" />
      </button>
      <div className="deed-inner">
        <div className="px-12 py-2.5 text-center" style={{ backgroundColor: band.bg, color: band.ink }}>
          <div className="text-[12px] font-bold opacity-90">{kindName}</div>
          <h3 className="font-display text-[23px] font-extrabold leading-[1.1]">{tile.name}</h3>
        </div>
        {tile.photo ? (
          <div className="p-2 pb-0">
            <CityPhotoTile photo={tile.photo} className="deed-photo w-full h-[124px]" />
            {(tile.country || tile.photo.landmark) && (
              <div className="text-center text-[12px] italic theme-muted mt-1">
                {[tile.country, tile.photo.landmark].filter(Boolean).join(', ')}
              </div>
            )}
          </div>
        ) : (
          tile.side === 'corner' && (
            <div className="flex justify-center pt-4" style={{ color: accent }}>
              <CornerMark kind={tile.kind} size={56} ink="#3B2D1F" />
            </div>
          )
        )}

        <div className="px-4 pt-2 pb-3 text-[14px]">
          {about[tile.kind] && <p className="py-3 text-center text-[14.5px] leading-relaxed">{about[tile.kind]}</p>}

          {tile.kind === 'property' && tile.rents && (
            <>
              <Row label="Рента с земли" value={sum(tile.rents[0] * mult)} on={live && own!.houses === 0 && !full} />
              <Row label="Весь квартал собран" value={sum(tile.rents[0] * 2 * mult)} on={live && own!.houses === 0 && full} />
              {tile.rents.slice(1).map((rent, i) => (
                <Row
                  key={i}
                  label={
                    i === 4 ? (
                      <>
                        <HotelMark size={12} /> <span className="ml-1">отель</span>
                      </>
                    ) : (
                      <>
                        {Array.from({ length: i + 1 }, (_, k) => (
                          <HouseMark key={k} size={11} />
                        ))}
                        <span className="ml-1">{i === 0 ? '1 дом' : `${i + 1} дома`}</span>
                      </>
                    )
                  }
                  value={sum(rent * mult)}
                  on={live && own!.houses === i + 1}
                />
              ))}
            </>
          )}
          {tile.kind === 'station' &&
            [1, 2, 3, 4].map((n) => (
              <Row key={n} label={tile.country === 'Вокзал' ? (n === 1 ? '1 вокзал' : `${n} вокзала`) : n === 1 ? '1 аэропорт' : `${n} аэропорта`} value={sum(250 * 2 ** (n - 1) * mult)} on={live && working === n} />
            ))}
          {tile.kind === 'utility' && (
            <>
              <Row label="Одна компания" value="бросок × 40" on={live && working === 1} />
              <Row label="Обе компании" value="бросок × 100" on={live && working >= 2} />
            </>
          )}

          {tile.price > 0 && (
            <dl className="deed-terms">
              <div>
                <dt>Цена</dt>
                <dd>{sum(tile.price)}</dd>
              </div>
              {tile.houseCost ? (
                <div>
                  <dt>Дом</dt>
                  <dd>{sum(tile.houseCost)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Залог</dt>
                <dd>{sum(Math.floor(tile.price * 0.5))}</dd>
              </div>
              <div>
                <dt>Выкуп</dt>
                <dd>{sum(Math.floor(tile.price * 0.55))}</dd>
              </div>
            </dl>
          )}

          {tile.price > 0 && (
            <div className="relative flex items-center gap-2 min-h-[44px]">
              {owner ? (
                <>
                  <span className="relative w-[36px] h-[40px] shrink-0">
                    <TokenFigure tokenId={owner.equipped.token} color={owner.color} height={46} />
                  </span>
                  <span className="min-w-0 leading-tight">
                    <span className="block font-bold truncate">{owner.id === localPlayerId ? 'Ваша карта' : owner.name}</span>
                    <span className="block text-[12.5px] theme-muted">
                      {own!.mortgaged ? 'в залоге, ренты нет' : tile.kind === 'utility' ? 'рента зависит от броска' : `сейчас берёт ${sum(calculateRent(gameState, tile.id, 7))}`}
                    </span>
                  </span>
                </>
              ) : (
                <span className="font-bold text-[var(--pb-card-good)]">Улица свободна</span>
              )}
              {own?.mortgaged && <span className="deed-stamp">Залог</span>}
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
