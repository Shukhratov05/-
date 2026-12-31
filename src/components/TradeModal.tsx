import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Coins,
  KeyRound,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { getBoardTiles } from '../game/catalog';
import { getPlayerActionHints, groupHasBuildings, type ProposeTradeInput } from '../game/monopolyEngine';
import type { BoardTile, MonopolyGameState, TradeOffer } from '../game/types';
import { tileAccent } from './Board2D';
import { TradeOutlookHint } from './ProHints';

export interface TradeModalProps {
  open: boolean;
  gameState: MonopolyGameState;
  localPlayerId: string;
  contained?: boolean;
  initialCounterOffer?: TradeOffer | null;
  onSubmitTrade: (input: Omit<ProposeTradeInput, 'fromPlayerId'>) => void;
  onClose: () => void;
}

export function TradeModal({
  open,
  gameState,
  localPlayerId,
  contained = false,
  initialCounterOffer = null,
  onSubmitTrade,
  onClose,
}: TradeModalProps) {
  const opponents = useMemo(
    () => gameState.players.filter((p) => !p.bankrupt && p.id !== localPlayerId),
    [gameState.players, localPlayerId]
  );

  const [targetId, setTargetId] = useState<string>('');
  const [offerTileIds, setOfferTileIds] = useState<number[]>([]);
  const [requestTileIds, setRequestTileIds] = useState<number[]>([]);
  const [offerMoney, setOfferMoney] = useState<number>(0);
  const [requestMoney, setRequestMoney] = useState<number>(0);
  const [offerJailCards, setOfferJailCards] = useState<number>(0);
  const [requestJailCards, setRequestJailCards] = useState<number>(0);

  useEffect(() => {
    if (!open) return;
    if (initialCounterOffer) {
      const counterTarget =
        initialCounterOffer.fromPlayerId === localPlayerId
          ? initialCounterOffer.toPlayerId
          : initialCounterOffer.fromPlayerId;
      setTargetId(counterTarget);
      // Swap sides for counter-offer
      setOfferTileIds([...initialCounterOffer.requestTileIds]);
      setRequestTileIds([...initialCounterOffer.offerTileIds]);
      setOfferMoney(initialCounterOffer.requestMoney);
      setRequestMoney(initialCounterOffer.offerMoney);
      setOfferJailCards(initialCounterOffer.requestJailCards);
      setRequestJailCards(initialCounterOffer.offerJailCards);
    } else {
      setTargetId((prev) =>
        opponents.some((o) => o.id === prev) ? prev : opponents[0]?.id ?? ''
      );
      setOfferTileIds([]);
      setRequestTileIds([]);
      setOfferMoney(0);
      setRequestMoney(0);
      setOfferJailCards(0);
      setRequestJailCards(0);
    }
  }, [open, initialCounterOffer, localPlayerId, opponents]);

  if (!open) return null;

  const tiles = getBoardTiles(gameState.editionId);
  const cur = gameState.currencySymbol || 'M';
  const me = gameState.players.find((p) => p.id === localPlayerId);
  const target = opponents.find((p) => p.id === targetId) ?? opponents[0];

  if (!me || !target) return null;

  const myHints = getPlayerActionHints(gameState, me.id);
  const targetHints = getPlayerActionHints(gameState, target.id);

  const getTradableTiles = (playerId: string): BoardTile[] =>
    Object.entries(gameState.ownership)
      .filter(([id, own]) => own.ownerId === playerId && !groupHasBuildings(gameState, Number(id)))
      .map(([idStr]) => tiles[Number(idStr)])
      .filter((t): t is BoardTile => Boolean(t))
      .sort((a, b) => a.id - b.id);

  const myTiles = getTradableTiles(me.id);
  const targetTiles = getTradableTiles(target.id);

  const toggleId = (list: number[], setList: (next: number[]) => void, tileId: number) => {
    setList(list.includes(tileId) ? list.filter((x) => x !== tileId) : [...list, tileId]);
  };

  const myMaxCash = Math.max(0, me.money);
  const targetMaxCash = Math.max(0, target.money);

  const hasOffer = offerTileIds.length > 0 || offerMoney > 0 || offerJailCards > 0;
  const hasRequest = requestTileIds.length > 0 || requestMoney > 0 || requestJailCards > 0;
  const canSubmit = hasOffer || hasRequest;

  const handleSelectTarget = (nextId: string) => {
    setTargetId(nextId);
    setRequestTileIds([]);
    setRequestMoney(0);
    setRequestJailCards(0);
  };

  const handleSubmit = () => {
    if (!canSubmit) return;
    onSubmitTrade({
      toPlayerId: target.id,
      offerTileIds,
      requestTileIds,
      offerMoney: Math.min(myMaxCash, Math.max(0, Math.floor(offerMoney))),
      requestMoney: Math.min(targetMaxCash, Math.max(0, Math.floor(requestMoney))),
      offerJailCards,
      requestJailCards,
    });
    onClose();
  };

  const renderTilePicker = (
    list: BoardTile[],
    selectedIds: number[],
    onToggle: (id: number) => void,
    hints: ReturnType<typeof getPlayerActionHints>,
    emptyText: string
  ) => {
    if (list.length === 0) {
      return (
        <div className="text-[11px] theme-muted py-3 px-2.5 text-center rounded-lg bg-black/20 border border-white/5">
          {emptyText}
        </div>
      );
    }
    return (
      <div className="grid grid-cols-1 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
        {list.map((tile) => {
          const own = gameState.ownership[tile.id];
          const selected = selectedIds.includes(tile.id);
          const stripeHex = tileAccent(tile, true);
          const prog = tile.group ? hints.colorGroupProgress[tile.group] : null;

          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => onToggle(tile.id)}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                selected
                  ? 'bg-cyan-500/20 border-cyan-400 text-white'
                  : 'theme-surface-deep border-white/10 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-6 rounded-sm shrink-0"
                  style={{ backgroundColor: stripeHex }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate flex items-center gap-1">
                    <span className="truncate">{tile.shortName}</span>
                    {own?.mortgaged && (
                      <span className="text-[9px] text-amber-300 font-semibold shrink-0">
                        Залог
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] theme-muted font-mono-num">
                    {tile.price} {cur}
                    {prog && ` · ${prog.isMonopoly ? '★ ' : ''}${prog.owned}/${prog.total}`}
                  </div>
                </div>
              </div>
              <span
                className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] font-bold shrink-0 ${
                  selected
                    ? 'tab-theme-active border-transparent'
                    : 'border-white/25 text-transparent'
                }`}
              >
                ✓
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div
      className={`${
        contained ? 'absolute' : 'fixed'
      } inset-0 z-50 bg-black/78 flex items-end sm:items-center justify-center sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-label="Торг и обмен между игроками"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92%] theme-surface rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div
          className="flex items-center justify-between gap-2 px-4 py-3 shrink-0"
          style={{ borderBottom: '1px solid var(--t-border)' }}
        >
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 theme-accent-text shrink-0" />
              <span className="truncate">
                {initialCounterOffer ? 'Встречное предложение' : 'Торг и обмен'}
              </span>
            </h3>
            <p className="text-[11px] theme-muted truncate mt-0.5">
              Города без домов, наличные и пропуски из тюрьмы
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно торга"
            className="w-9 h-9 btn-theme-surface flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Opponent Selector */}
        <div className="px-4 pt-3 pb-2 shrink-0 flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] theme-muted shrink-0 mr-1">Партнёр:</span>
          {opponents.map((opp) => {
            const active = opp.id === target.id;
            return (
              <button
                key={opp.id}
                type="button"
                onClick={() => handleSelectTarget(opp.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'tab-theme-active border-transparent'
                    : 'theme-surface-deep border-white/10 theme-muted hover:text-white'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: opp.color }}
                />
                <span>{opp.name}</span>
                {opp.isBot && <span className="text-[10px] opacity-75">· Бот</span>}
              </button>
            );
          })}
        </div>

        {/* Two-sided Trade Builder */}
        <div className="flex-1 overflow-y-auto px-4 py-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* LEFT: MY OFFER */}
          <div className="paper paper-flat theme-surface-elev p-3 space-y-2.5 rounded-xl border border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: me.color }}
                />
                Вы отдаёте
              </div>
              <span className="font-mono-num text-[11px] theme-accent-text font-semibold">
                {me.money.toLocaleString('ru-RU')} {cur}
              </span>
            </div>

            {renderTilePicker(
              myTiles,
              offerTileIds,
              (id) => toggleId(offerTileIds, setOfferTileIds, id),
              myHints,
              'Нет городов без домов для обмена'
            )}

            {/* Cash input + quick chips */}
            <div className="space-y-1.5 pt-1 border-t border-white/10">
              <div className="flex items-center justify-between text-[11px] theme-muted">
                <span className="inline-flex items-center gap-1">
                  <Coins className="w-3 h-3 text-amber-300" />
                  Доплата ({cur})
                </span>
                {offerMoney > 0 && (
                  <button
                    type="button"
                    onClick={() => setOfferMoney(0)}
                    className="text-[10px] text-rose-300 hover:underline"
                  >
                    Сброс
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={myMaxCash}
                  step={50}
                  value={offerMoney || ''}
                  placeholder="0"
                  onChange={(e) =>
                    setOfferMoney(
                      Math.min(myMaxCash, Math.max(0, Number(e.target.value) || 0))
                    )
                  }
                  className="w-24 h-8 px-2 rounded-lg theme-surface-deep font-mono-num text-xs focus:outline-none"
                />
                {[200, 500, 1000].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    disabled={offerMoney + inc > myMaxCash}
                    onClick={() => setOfferMoney((v) => Math.min(myMaxCash, v + inc))}
                    className="px-2 h-8 rounded-lg btn-theme-surface text-[11px] font-mono-num font-semibold disabled:opacity-35"
                  >
                    +{inc}
                  </button>
                ))}
              </div>

              {me.jailFreeCards > 0 && (
                <button
                  type="button"
                  onClick={() => setOfferJailCards((c) => (c > 0 ? 0 : 1))}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                    offerJailCards > 0
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'theme-surface-deep border-white/10 theme-muted'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    Пропуск из Тюрьмы (у вас {me.jailFreeCards})
                  </span>
                  <span>{offerJailCards > 0 ? 'Включён' : 'Добавить'}</span>
                </button>
              )}
            </div>
          </div>

          {/* RIGHT: REQUEST FROM PARTNER */}
          <div className="paper paper-flat theme-surface-elev p-3 space-y-2.5 rounded-xl border border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: target.color }}
                />
                {target.name} отдаёт
              </div>
              <span className="font-mono-num text-[11px] theme-accent-text font-semibold">
                {target.money.toLocaleString('ru-RU')} {cur}
              </span>
            </div>

            {renderTilePicker(
              targetTiles,
              requestTileIds,
              (id) => toggleId(requestTileIds, setRequestTileIds, id),
              targetHints,
              'Нет городов без домов для обмена'
            )}

            {/* Cash input + quick chips */}
            <div className="space-y-1.5 pt-1 border-t border-white/10">
              <div className="flex items-center justify-between text-[11px] theme-muted">
                <span className="inline-flex items-center gap-1">
                  <Coins className="w-3 h-3 text-emerald-300" />
                  Запросить ({cur})
                </span>
                {requestMoney > 0 && (
                  <button
                    type="button"
                    onClick={() => setRequestMoney(0)}
                    className="text-[10px] text-rose-300 hover:underline"
                  >
                    Сброс
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={targetMaxCash}
                  step={50}
                  value={requestMoney || ''}
                  placeholder="0"
                  onChange={(e) =>
                    setRequestMoney(
                      Math.min(targetMaxCash, Math.max(0, Number(e.target.value) || 0))
                    )
                  }
                  className="w-24 h-8 px-2 rounded-lg theme-surface-deep font-mono-num text-xs focus:outline-none"
                />
                {[200, 500, 1000].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    disabled={requestMoney + inc > targetMaxCash}
                    onClick={() => setRequestMoney((v) => Math.min(targetMaxCash, v + inc))}
                    className="px-2 h-8 rounded-lg btn-theme-surface text-[11px] font-mono-num font-semibold disabled:opacity-35"
                  >
                    +{inc}
                  </button>
                ))}
              </div>

              {target.jailFreeCards > 0 && (
                <button
                  type="button"
                  onClick={() => setRequestJailCards((c) => (c > 0 ? 0 : 1))}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                    requestJailCards > 0
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'theme-surface-deep border-white/10 theme-muted'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    Пропуск из Тюрьмы (есть {target.jailFreeCards})
                  </span>
                  <span>{requestJailCards > 0 ? 'Включён' : 'Попросить'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer Summary + Submit */}
        <div
          className="px-4 py-3 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          style={{ borderTop: '1px solid var(--t-border)' }}
        >
          {canSubmit ? (
            <div className="flex-1 min-w-0">
              <TradeOutlookHint
                gameState={gameState}
                localPlayerId={me.id}
                deal={{ fromPlayerId: me.id, toPlayerId: target.id, offerTileIds, requestTileIds, offerMoney, requestMoney, offerJailCards, requestJailCards }}
              />
            </div>
          ) : (
            <div className="text-[11px] theme-muted flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 theme-accent-text shrink-0" />
              <span className="truncate">
                {target.isBot
                  ? 'Бот оценит выгоду сделки и ответит мгновенно'
                  : `${target.name} получит уведомление и сможет принять или сделать встречное`}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="btn-theme-surface px-3.5 py-2 min-h-[40px] text-xs font-semibold"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              data-testid="submit-trade-btn"
              onClick={handleSubmit}
              className="btn-theme-primary px-4 py-2 min-h-[40px] font-display text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Отправить сделку
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
