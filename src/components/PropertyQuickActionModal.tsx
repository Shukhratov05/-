import React from 'react';
import {
  Briefcase,
  Building2,
  Coins,
  Home,
  Landmark,
  RotateCcw,
  X,
} from 'lucide-react';
import { DISTRICT_COLORS, getBoardTiles } from '../game/catalog';
import { calculateRent, hasFullMonopoly } from '../game/monopolyEngine';
import type { BoardTile, MonopolyGameState, TileOwnership } from '../game/types';
import { CityPhotoTile } from './CityPhotoTile';

export type QuickPropertyActionKind = 'build' | 'mortgage' | 'redeem' | 'sell' | null;

interface OwnedTileEntry {
  tile: BoardTile;
  own: TileOwnership;
}

export function PropertyQuickActionModal({
  mode,
  gameState,
  localPlayerId,
  isMyTurn,
  contained = false,
  onBuildHouse,
  onToggleMortgage,
  onInspectTile,
  onClose,
}: {
  mode: QuickPropertyActionKind;
  gameState: MonopolyGameState;
  localPlayerId: string;
  isMyTurn: boolean;
  contained?: boolean;
  onBuildHouse: (tileId: number) => void;
  onToggleMortgage: (tileId: number) => void;
  onInspectTile: (tileId: number) => void;
  onClose: () => void;
}) {
  if (!mode) return null;

  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || 'M';
  const localPlayer = gameState.players.find((p) => p.id === localPlayerId);
  const myMoney = localPlayer?.money ?? 0;

  const myEntries: OwnedTileEntry[] = Object.entries(gameState.ownership)
    .filter(([, own]) => own.ownerId === localPlayerId)
    .map(([idStr, own]) => ({ tile: tiles[Number(idStr)], own }))
    .filter((e) => Boolean(e.tile))
    .sort((a, b) => a.tile.id - b.tile.id);

  const filteredEntries = myEntries.filter(({ tile, own }) => {
    if (mode === 'build') {
      return tile.kind === 'property' && Boolean(tile.houseCost);
    }
    if (mode === 'mortgage') {
      return !own.mortgaged;
    }
    if (mode === 'redeem') {
      return own.mortgaged;
    }
    return true;
  });

  const meta = {
    build: {
      title: 'Строить дома и отели',
      subtitle: 'Улучшайте города собранного цветового квартала',
      icon: Home,
      emptyText: 'Сначала купите города одного цветового квартала, чтобы строить дома.',
    },
    mortgage: {
      title: 'Заложить недвижимость',
      subtitle: 'Получите +50% от цены города наличными (без домов)',
      icon: Landmark,
      emptyText: 'У вас пока нет свободных активов для залога.',
    },
    redeem: {
      title: 'Выкупить из залога',
      subtitle: 'Верните заложенные города за 55% стоимости',
      icon: RotateCcw,
      emptyText: 'У вас нет заложенных городов.',
    },
    sell: {
      title: 'Ваши города и активы',
      subtitle: 'Нажмите на любой город для полной карточки ренты и улучшений',
      icon: Briefcase,
      emptyText: 'Вы ещё не приобрели ни одного города в этой партии.',
    },
  }[mode];

  const Icon = meta.icon;

  return (
    <div
      className={`${
        contained ? 'absolute' : 'fixed'
      } inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[85%] theme-surface rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        <div
          className="flex items-center justify-between gap-3 px-4 py-3 shrink-0"
          style={{ borderBottom: '1px solid var(--t-border)' }}
        >
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold flex items-center gap-2 truncate">
              <Icon className="w-4 h-4 theme-accent-text shrink-0" />
              <span className="truncate">{meta.title}</span>
            </h3>
            <p className="text-[11px] theme-muted truncate mt-0.5">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно операций с недвижимостью"
            className="w-9 h-9 btn-theme-surface flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
          {filteredEntries.length === 0 ? (
            <div className="py-8 px-4 text-center theme-surface-deep space-y-2">
              <Building2 className="w-6 h-6 theme-muted mx-auto" />
              <div className="text-xs font-medium">{meta.emptyText}</div>
            </div>
          ) : (
            filteredEntries.map(({ tile, own }) => {
              const stripeHex = tile.group
                ? DISTRICT_COLORS[tile.group].hex
                : tile.kind === 'station'
                ? '#38BDF8'
                : '#A3E635';
              const isMono = hasFullMonopoly(gameState, localPlayerId, tile);
              const houseCost = tile.houseCost ?? 0;
              const canBuild =
                isMyTurn &&
                tile.kind === 'property' &&
                !own.mortgaged &&
                own.houses < 5 &&
                isMono &&
                myMoney >= houseCost;
              const mortgageGain = Math.floor(tile.price * 0.5);
              const redeemCost = Math.floor(tile.price * 0.55);
              const canMortgage = isMyTurn && !own.mortgaged && own.houses === 0;
              const canRedeem = isMyTurn && own.mortgaged && myMoney >= redeemCost;
              const rentNow = calculateRent(gameState, tile.id, 7);

              return (
                <div
                  key={tile.id}
                  className="rounded-xl theme-surface-elev overflow-hidden border border-white/10"
                >
                  <div className="h-1.5 w-full" style={{ backgroundColor: stripeHex }} />
                  <div className="p-2.5 flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onInspectTile(tile.id);
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      {tile.photo && (
                        <CityPhotoTile
                          photo={tile.photo}
                          className="w-10 h-10 rounded-lg shrink-0 border border-white/10"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{tile.name}</div>
                        <div className="text-[11px] theme-muted font-mono-num truncate mt-0.5">
                          Цена {tile.price} {cur} · Рента {rentNow} {cur}
                          {own.houses > 0
                            ? own.houses === 5
                              ? ' · Отель ★'
                              : ` · ${own.houses}д`
                            : own.mortgaged
                            ? ' · Залог'
                            : isMono
                            ? ' · Монополия'
                            : ''}
                        </div>
                      </div>
                    </button>

                    <div className="shrink-0">
                      {mode === 'build' && (
                        <button
                          type="button"
                          disabled={!canBuild}
                          onClick={() => onBuildHouse(tile.id)}
                          className="btn-theme-primary px-3 py-1.5 min-h-[34px] text-[11px] font-bold disabled:opacity-40 whitespace-nowrap"
                        >
                          {own.houses >= 5
                            ? 'Отель ★'
                            : !isMono
                            ? 'Нужен квартал'
                            : `+Дом (${houseCost})`}
                        </button>
                      )}
                      {mode === 'mortgage' && (
                        <button
                          type="button"
                          disabled={!canMortgage}
                          onClick={() => onToggleMortgage(tile.id)}
                          className="btn-theme-secondary px-3 py-1.5 min-h-[34px] text-[11px] font-bold disabled:opacity-40 whitespace-nowrap"
                        >
                          {own.houses > 0 ? 'Есть дома' : `+${mortgageGain} ${cur}`}
                        </button>
                      )}
                      {mode === 'redeem' && (
                        <button
                          type="button"
                          disabled={!canRedeem}
                          onClick={() => onToggleMortgage(tile.id)}
                          className="btn-theme-primary px-3 py-1.5 min-h-[34px] text-[11px] font-bold disabled:opacity-40 whitespace-nowrap"
                        >
                          -{redeemCost} {cur}
                        </button>
                      )}
                      {mode === 'sell' && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onInspectTile(tile.id);
                          }}
                          className="btn-theme-surface px-2.5 py-1.5 min-h-[34px] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Coins className="w-3 h-3 theme-accent-text" />
                          Карта
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
