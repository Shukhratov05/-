/**
 * «Мои улицы»: everything one can do with one's streets in a single sheet
 * (build, sell houses, mortgage, redeem), grouped by colour. On the phone 2D
 * screen it stands in for four separate windows.
 */
import React from 'react';
import { ArrowLeftRight, Minus, Plus, X } from 'lucide-react';
import { getBoardTiles } from '../game/catalog';
import {
  calculateRent,
  canManageAssetsNow,
  getBuildBlockReason,
  getSellBlockReason,
  groupHasBuildings,
  hasFullMonopoly,
} from '../game/monopolyEngine';
import type { BoardTile, MonopolyGameState } from '../game/types';
import { bandInk, tileAccent } from './Board2D';
import { BankStockLine, BuildPlanLine, plural } from './ProHints';

const fmt = (n: number) => n.toLocaleString('ru-RU');

export function PhoneStreetsSheet({
  gameState,
  localPlayerId,
  onBuild,
  onBuildRound,
  onSellHouse,
  onToggleMortgage,
  onTrade,
  onClose,
}: {
  gameState: MonopolyGameState;
  localPlayerId: string;
  onBuild: (tileId: number) => void;
  onBuildRound?: (tileId: number) => void;
  onSellHouse: (tileId: number) => void;
  onToggleMortgage: (tileId: number) => void;
  onTrade: () => void;
  onClose: () => void;
}) {
  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || 'M';
  const cash = gameState.players.find((p) => p.id === localPlayerId)?.money ?? 0;
  const debt = gameState.phase === 'awaiting_debt' && gameState.debtorId === localPlayerId;
  const open = canManageAssetsNow(gameState, localPlayerId);
  const owns = (t: BoardTile) => gameState.ownership[t.id]?.ownerId === localPlayerId;

  const groups = new Map<string, BoardTile[]>();
  for (const t of tiles) {
    if (t.price <= 0) continue;
    const key = t.group ?? t.kind;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  // Colour groups nearest to complete come first
  const mine = Array.from(groups.values())
    .filter((g) => g.some(owns))
    .sort((a, b) => b.filter(owns).length / b.length - a.filter(owns).length / a.length);

  return (
    <div
      className="fixed inset-0 z-40 bg-black/70 flex items-end"
      role="dialog"
      aria-modal="true"
      aria-label="Мои улицы"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-lg mx-auto max-h-[86%] theme-surface rounded-t-2xl flex flex-col overflow-hidden" data-testid="phone-streets">
        <div className="shrink-0 flex items-center justify-between pl-4 pr-2 py-2 border-b border-[var(--pb-line)]">
          <div>
            <h2 className="font-display text-[16px] font-bold">Мои улицы</h2>
            <p className={`text-[12.5px] ${debt ? 'pb-text-bad font-bold' : 'theme-muted'}`}>
              {debt && cash < 0 ? `Осталось собрать ${fmt(-cash)} ${cur}` : `Наличные ${fmt(cash)} ${cur}`}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="w-11 h-11 flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 space-y-2.5 pb-[max(12px,env(safe-area-inset-bottom))]">
          {!open && (
            <p className="text-[12.5px] pb-text-warn px-1">Сейчас идёт аукцион или чужой долг: управлять улицами можно будет после него.</p>
          )}
          {mine.length === 0 && (
            <p className="py-8 text-center text-[13.5px] theme-muted">Улиц пока нет. Встаньте на свободную и купите её.</p>
          )}
          {mine.some((g) => hasFullMonopoly(gameState, localPlayerId, g[0])) && <BankStockLine gameState={gameState} />}
          {mine.map((group) => {
            const first = group.find(owns)!;
            const count = group.filter(owns).length;
            const full = hasFullMonopoly(gameState, localPlayerId, first);
            const roundCost = group.reduce((n, t) => n + (getBuildBlockReason(gameState, t.id, localPlayerId) ? 0 : t.houseCost ?? 0), 0);
            const missing = group.filter((t) => !owns(t));
            const band = bandInk(tileAccent(first, true));
            return (
              <section key={first.id} className="paper paper-flat rounded-xl bg-[var(--pb-press)] ring-1 ring-[var(--pb-line)] overflow-hidden">
                <div className="flex items-center gap-2 px-3 min-h-[40px]" style={{ backgroundColor: band.bg, color: band.ink }}>
                  <span className="text-[13.5px] font-bold flex-1 min-w-0 truncate">
                    {first.kind === 'station' ? (first.country === 'Вокзал' ? 'Вокзалы' : 'Аэропорты') : first.kind === 'utility' ? 'Энергия' : full ? 'Квартал собран' : 'Квартал'} {count}/{group.length}
                    {missing.length > 0 && <span className="font-normal opacity-90"> · нет: {missing.map((t) => t.shortName).join(', ')}</span>}
                  </span>
                  {full && onBuildRound && roundCost > 0 && open && !debt ? (
                    <button type="button" onClick={() => onBuildRound(first.id)} className="btn-theme-primary min-h-[38px] px-2.5 my-1 text-[11.5px] font-bold whitespace-nowrap">
                      По дому всем
                    </button>
                  ) : missing.some((t) => gameState.ownership[t.id]) && first.kind === 'property' ? (
                    <button type="button" onClick={onTrade} className="min-h-[40px] px-1 text-[13px] font-bold inline-flex items-center gap-1 whitespace-nowrap">
                      <ArrowLeftRight className="w-3.5 h-3.5" /> Обмен
                    </button>
                  ) : null}
                </div>
                {full && !debt && <BuildPlanLine gameState={gameState} localPlayerId={localPlayerId} tileId={first.id} onPaper />}
                {group.filter(owns).map((t) => {
                  const own = gameState.ownership[t.id]!;
                  const buildBlock = getBuildBlockReason(gameState, t.id, localPlayerId);
                  const canBuild = open && !debt && !buildBlock;
                  const canSell = open && !getSellBlockReason(gameState, t.id, localPlayerId);
                  const redeem = Math.floor(t.price * 0.55);
                  const canMortgage = open && (own.mortgaged ? !debt && cash >= redeem : !groupHasBuildings(gameState, t.id));
                  const showHouses = t.kind === 'property' && (full || own.houses > 0);
                  return (
                    <div key={t.id} className="flex items-center gap-2 px-3 py-1.5 border-t border-[var(--pb-line)]">
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-bold truncate">{t.shortName}</div>
                        <div className="text-[12.5px] theme-muted truncate">
                          {own.mortgaged ? 'В залоге, ренты нет' : t.kind === 'utility' ? 'Рента от броска' : `Рента ${fmt(calculateRent(gameState, t.id, 7))} ${cur}`}
                        </div>
                      </div>
                      {showHouses && (
                        <div className="flex items-center rounded-lg ring-1 ring-[var(--pb-line)]" title={buildBlock ?? undefined}>
                          <button type="button" disabled={!canSell} onClick={() => onSellHouse(t.id)} aria-label={`${t.shortName}: продать дом`} className="w-10 h-11 flex items-center justify-center disabled:opacity-30">
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-9 text-center leading-tight">
                            <span className="block text-[13px] font-bold">{own.houses === 5 ? 'Отель' : own.houses}</span>
                            {own.houses < 5 && <span className="block text-[10.5px] theme-muted">{plural(own.houses, 'дом', 'дома', 'домов')}</span>}
                          </span>
                          <button type="button" disabled={!canBuild} onClick={() => onBuild(t.id)} aria-label={`${t.shortName}: построить дом за ${t.houseCost}`} className="h-11 px-2 flex items-center gap-0.5 text-[13px] font-bold theme-accent-text disabled:opacity-30">
                            <Plus className="w-4 h-4" />
                            {own.houses < 5 && t.houseCost}
                          </button>
                        </div>
                      )}
                      {!groupHasBuildings(gameState, t.id) && (
                        <button type="button" disabled={!canMortgage} onClick={() => onToggleMortgage(t.id)} className="btn-theme-surface min-h-[44px] min-w-[78px] px-2 text-[12.5px] font-bold leading-tight disabled:opacity-40">
                          {own.mortgaged ? 'Выкупить' : 'Заложить'}
                          <span className={`block font-mono-num ${own.mortgaged ? 'pb-text-bad' : 'pb-text-good'}`}>
                            {own.mortgaged ? `−${fmt(redeem)}` : `+${fmt(Math.floor(t.price * 0.5))}`}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
