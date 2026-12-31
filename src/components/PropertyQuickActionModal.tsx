import React from 'react';
import {
  Briefcase,
  Building2,
  Coins,
  Home,
  Landmark,
  MinusCircle,
  RotateCcw,
  X,
} from 'lucide-react';
import { getBoardTiles } from '../game/catalog';
import {
  calculateRent,
  getPlayerActionHints,
  hasFullMonopoly,
  getBuildBlockReason,
  getSellBlockReason,
  groupHasBuildings,
  canManageAssetsNow,
} from '../game/monopolyEngine';
import type { BoardTile, MonopolyGameState, TileOwnership } from '../game/types';
import { tileAccent } from './Board2D';
import { CityPhotoTile } from './CityPhotoTile';
import { BankStockLine, BuildPlanLine } from './ProHints';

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
  onBuildRound,
  onSellHouse,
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
  /** One house on every street of the colour group of tileId. */
  onBuildRound?: (tileId: number) => void;
  onSellHouse?: (tileId: number) => void;
  onToggleMortgage: (tileId: number) => void;
  onInspectTile: (tileId: number) => void;
  onClose: () => void;
}) {
  if (!mode) return null;

  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || 'M';
  const localPlayer = gameState.players.find((p) => p.id === localPlayerId);
  const myMoney = localPlayer?.money ?? 0;
  const isDebtRecovery =
    gameState.phase === 'awaiting_debt' && gameState.debtorId === localPlayerId;
  // between turns too (board-game rule), as long as no auction or someone else's debt is running
  const canManageAssets = canManageAssetsNow(gameState, localPlayerId);
  const assetsTurn = canManageAssets && !isDebtRecovery;
  const hints = getPlayerActionHints(gameState, localPlayerId);

  const myEntries: OwnedTileEntry[] = Object.entries(gameState.ownership)
    .filter(([, own]) => own.ownerId === localPlayerId)
    .map(([idStr, own]) => ({ tile: tiles[Number(idStr)], own }))
    .filter((e) => Boolean(e.tile))
    .sort((a, b) => a.tile.id - b.tile.id);

  const filteredEntries = myEntries.filter(({ tile, own }) => {
    if (mode === 'build') {
      // Only full colour groups (or streets that still have buildings to sell)
      return (
        tile.kind === 'property' &&
        Boolean(tile.houseCost) &&
        (hasFullMonopoly(gameState, localPlayerId, tile) || own.houses > 0)
      );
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
      title: 'Дома и отели',
      subtitle: 'Стройте дома в собранном квартале или продавайте их за 50%',
      icon: Home,
      emptyText: 'Сначала купите города одного цветового квартала, чтобы строить дома.',
    },
    mortgage: {
      title: 'Заложить недвижимость',
      subtitle: 'Банк даёт половину цены улицы; рента с неё не берётся, пока не выкупите',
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
      subtitle: 'Ваши улицы, кварталы и что на них построено. Нажмите «Карта», чтобы найти улицу на поле.',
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

        {isDebtRecovery && (
          <div className="px-4 py-2 bg-rose-950/80 border-b border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2 shrink-0">
            <span>Погасите долг, чтобы остаться в партии</span>
            <span className="font-mono-num font-bold text-rose-300">
              {myMoney.toLocaleString('ru-RU')} {cur}
            </span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
          {filteredEntries.length === 0 ? (
            <div className="py-8 px-4 text-center theme-surface-deep space-y-2">
              <Building2 className="w-6 h-6 theme-muted mx-auto" />
              <div className="text-xs font-medium">{meta.emptyText}</div>
            </div>
          ) : (
            <>
            {mode === 'build' && onBuildRound && assetsTurn && (() => {
              // "+1 дом на квартал" for every full colour group that can take a round
              const groups = Array.from(
                new Map(
                  filteredEntries
                    .filter(({ tile }) => tile.group && hasFullMonopoly(gameState, localPlayerId, tile))
                    .map(({ tile }) => [tile.group as string, tile])
                ).values()
              );
              if (groups.length === 0) return null;
              return (
                <div className="flex flex-wrap gap-1.5 pb-1" data-testid="build-round">
                  {groups.map((t) => {
                    const groupTiles = tiles.filter((g) => g.kind === 'property' && g.group === t.group);
                    const canAny = groupTiles.some((g) => !getBuildBlockReason(gameState, g.id, localPlayerId));
                    return (
                      <button
                        key={t.group}
                        type="button"
                        disabled={!canAny}
                        onClick={() => onBuildRound(t.id)}
                        className="btn-theme-primary px-3 min-h-[44px] text-[11px] font-bold inline-flex items-center gap-1.5"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm"
                          style={{ backgroundColor: tileAccent(t) }}
                        />
                        +1 дом на квартал ({groupTiles.length * (t.houseCost ?? 0)} {cur})
                      </button>
                    );
                  })}
                  {groups.map((t) => (
                    <BuildPlanLine
                      key={`plan_${t.group}`}
                      gameState={gameState}
                      localPlayerId={localPlayerId}
                      tileId={t.id}
                      label={groups.length > 1 ? t.shortName : undefined}
                    />
                  ))}
                </div>
              );
            })()}
            {mode === 'build' && <BankStockLine gameState={gameState} />}
            {filteredEntries.map(({ tile, own }) => {
              const stripeHex = tileAccent(tile, true);
              const isMono = hasFullMonopoly(gameState, localPlayerId, tile);
              const groupProg = tile.group ? hints.colorGroupProgress[tile.group] : null;
              const houseCost = tile.houseCost ?? 0;
              const sellRefund = Math.floor(houseCost * 0.5);
              const canBuild =
                assetsTurn &&
                !isDebtRecovery &&
                !getBuildBlockReason(gameState, tile.id, localPlayerId);
              const buildReason = assetsTurn ? getBuildBlockReason(gameState, tile.id, localPlayerId) : null;
              const canSellHouse =
                canManageAssets &&
                Boolean(onSellHouse) &&
                !getSellBlockReason(gameState, tile.id, localPlayerId);
              const mortgageGain = Math.floor(tile.price * 0.5);
              const redeemCost = Math.floor(tile.price * 0.55);
              const canMortgage = canManageAssets && !own.mortgaged && !groupHasBuildings(gameState, tile.id);
              const canRedeem = assetsTurn && own.mortgaged && myMoney >= redeemCost;
              const rentNow = calculateRent(gameState, tile.id, 7);

              return (
                <div
                  key={tile.id}
                  className={`paper paper-flat rounded-xl theme-surface-elev overflow-hidden border ${
                    isMono ? 'border-amber-400/50' : 'border-white/10'
                  }`}
                >
                  <div className="h-2.5 w-full" style={{ backgroundColor: stripeHex }} />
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
                        <div className="text-[14px] font-bold truncate flex items-center gap-1.5">
                          <span className="truncate">{tile.name}</span>
                          {groupProg && (
                            <span
                              className={`text-[10px] font-mono-num font-bold px-1 py-0.5 rounded shrink-0 ${
                                groupProg.isMonopoly
                                  ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                                  : 'bg-white/5 theme-muted'
                              }`}
                            >
                              {groupProg.isMonopoly
                                ? `★ ${groupProg.owned}/${groupProg.total}`
                                : `${groupProg.owned}/${groupProg.total}`}
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] theme-muted font-mono-num truncate mt-0.5">
                          Цена {tile.price} {cur} · Рента {rentNow} {cur}
                          {own.houses > 0
                            ? own.houses === 5
                              ? ' · отель'
                              : ` · домов: ${own.houses}`
                            : own.mortgaged
                            ? ' · залог'
                            : ''}
                        </div>
                      </div>
                    </button>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {mode === 'build' && (
                        <>
                          {canSellHouse && onSellHouse && (
                            <button
                              type="button"
                              onClick={() => onSellHouse(tile.id)}
                              title={`Продать дом за +${sellRefund} ${cur}`}
                              className="px-2 py-1.5 min-h-[44px] rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <MinusCircle className="w-3 h-3" />
                              +{sellRefund}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!canBuild}
                            title={buildReason ?? undefined}
                            onClick={() => onBuildHouse(tile.id)}
                            className="btn-theme-primary px-2.5 py-1.5 min-h-[44px] text-[11px] font-bold disabled:opacity-40 whitespace-nowrap"
                          >
                            {own.houses >= 5
                              ? 'Отель ★'
                              : !isMono
                              ? 'Нужен квартал'
                              : buildReason?.startsWith('Стройте')
                              ? 'Равномерно'
                              : buildReason?.startsWith('В банке')
                              ? 'Нет в банке'
                              : `+Дом (${houseCost})`}
                          </button>
                        </>
                      )}
                      {mode === 'mortgage' && (
                        <>
                          {own.houses > 0 && canSellHouse && onSellHouse ? (
                            <button
                              type="button"
                              onClick={() => onSellHouse(tile.id)}
                              className="px-2.5 py-1.5 min-h-[44px] rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-[11px] font-bold whitespace-nowrap"
                            >
                              Продать дом (+{sellRefund})
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canMortgage}
                              onClick={() => onToggleMortgage(tile.id)}
                              className="btn-theme-secondary px-3 py-1.5 min-h-[44px] text-[11px] font-bold disabled:opacity-40 whitespace-nowrap"
                            >
                              {own.houses > 0 ? 'Есть дома' : `+${mortgageGain} ${cur}`}
                            </button>
                          )}
                        </>
                      )}
                      {mode === 'redeem' && (
                        <button
                          type="button"
                          disabled={!canRedeem}
                          onClick={() => onToggleMortgage(tile.id)}
                          className="btn-theme-primary px-3 py-1.5 min-h-[44px] text-[11px] font-bold disabled:opacity-40 whitespace-nowrap"
                        >
                          -{redeemCost} {cur}
                        </button>
                      )}
                      {mode === 'sell' && (
                        <>
                          {canSellHouse && onSellHouse && (
                            <button
                              type="button"
                              onClick={() => onSellHouse(tile.id)}
                              className="px-2.5 py-1.5 min-h-[44px] rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-bold whitespace-nowrap"
                            >
                              -Дом (+{sellRefund})
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onInspectTile(tile.id);
                            }}
                            className="btn-theme-surface px-2.5 py-1.5 min-h-[44px] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Coins className="w-3 h-3 theme-accent-text" />
                            Карта
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
