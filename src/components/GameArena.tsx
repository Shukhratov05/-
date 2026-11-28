import React, { useState } from 'react';
import {
  Building2,
  Coins,
  Dices,
  Flag,
  MessageSquare,
  Pause,
  Send,
  ShoppingBag,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DISTRICT_COLORS,
  JAIL_BAIL,
  SHOP_ITEMS,
  getBoardTiles,
  getEdition,
  getShopItemById,
} from '../game/catalog';
import {
  calculateNetWorth,
  calculateRent,
  hasFullMonopoly,
} from '../game/monopolyEngine';
import type {
  ChatMessage,
  MonopolyGameState,
  PlayerProfile,
} from '../game/types';
import { getUiTheme } from '../game/themes';
import {
  AvatarWithFrame,
  ChatEmojiSticker,
  NeonDiceFace,
  getArenaBackgroundClass,
} from './IconsAndSprites';
import { CityPhotoTile } from './CityPhotoTile';
import type { HubTab } from './HubOverlay';
import { BoardViewMode, MonopolyBoard } from './MonopolyBoard';

export function GameArena({
  gameState,
  profile,
  localPlayerId,
  rollingAnim,
  muted,
  chatMessages,
  onToggleMute,
  onOpenPause,
  onOpenHub,
  onRoll,
  onBuy,
  onDecline,
  onPayBail,
  onUseJailCard,
  onBuildHouse,
  onToggleMortgage,
  onEndTurn,
  onSendChat,
}: {
  gameState: MonopolyGameState;
  profile: PlayerProfile;
  localPlayerId: string;
  rollingAnim: boolean;
  muted: boolean;
  chatMessages: ChatMessage[];
  onToggleMute: () => void;
  onOpenPause: () => void;
  onOpenHub: (tab: HubTab) => void;
  onRoll: () => void;
  onBuy: () => void;
  onDecline: () => void;
  onPayBail: () => void;
  onUseJailCard: () => void;
  onBuildHouse: (tileId: number) => void;
  onToggleMortgage: (tileId: number) => void;
  onEndTurn: () => void;
  onSendChat: (text?: string, emojiId?: string) => void;
}) {
  const [viewMode, setViewMode] = useState<BoardViewMode>('3d');
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [dockTab, setDockTab] = useState<'controls' | 'chat'>('controls');
  const [chatInput, setChatInput] = useState('');

  const tiles = getBoardTiles(gameState.editionId);
  const edition = getEdition(gameState.editionId);
  const cur = gameState.currencySymbol || edition.currencySymbol;
  const activePlayer = gameState.players[gameState.currentPlayerIndex];
  const isMyTurn = activePlayer?.id === localPlayerId && !activePlayer.isBot;
  const activeDiceSkin = activePlayer?.equipped.dice || profile.equipped.dice;
  const activeDiceMeta = getShopItemById(activeDiceSkin);
  const pendingTile =
    gameState.pendingTileId !== null ? tiles[gameState.pendingTileId] : null;
  const inspectedTile =
    selectedTileId !== null ? tiles[selectedTileId] : null;
  const inspectedOwn =
    inspectedTile ? gameState.ownership[inspectedTile.id] : undefined;
  const inspectedOwner = inspectedOwn
    ? gameState.players.find((p) => p.id === inspectedOwn.ownerId)
    : null;

  const unlockedEmojis = SHOP_ITEMS.filter(
    (i) => i.category === 'emoji' && profile.ownedItems.includes(i.id)
  );

  const canBuildOnInspected = Boolean(
    isMyTurn &&
      inspectedTile &&
      inspectedTile.kind === 'property' &&
      inspectedTile.houseCost &&
      inspectedOwn &&
      inspectedOwn.ownerId === localPlayerId &&
      !inspectedOwn.mortgaged &&
      inspectedOwn.houses < 5 &&
      activePlayer.money >= inspectedTile.houseCost &&
      hasFullMonopoly(gameState, localPlayerId, inspectedTile)
  );

  const canToggleMortgageOnInspected = Boolean(
    isMyTurn &&
      inspectedTile &&
      inspectedOwn &&
      inspectedOwn.ownerId === localPlayerId &&
      (!inspectedOwn.mortgaged
        ? inspectedOwn.houses === 0
        : activePlayer.money >= Math.floor(inspectedTile.price * 0.55))
  );

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  const uiTheme = getUiTheme(profile.equipped.theme);
  const arenaBgStyle: React.CSSProperties =
    profile.equipped.background === 'bg_obsidian'
      ? {
          background: `radial-gradient(circle at 18% 12%, ${uiTheme.accentHex}1A, transparent 42%), radial-gradient(circle at 86% 88%, ${uiTheme.secondaryHex}1A, transparent 48%), ${uiTheme.bgHex}`,
        }
      : getArenaBackgroundClass(profile.equipped.background);

  return (
    <div
      className="min-h-screen w-full flex flex-col"
      style={{ ...arenaBgStyle, color: 'var(--t-text)' }}
    >
      {/* Compact Perimeter Top HUD Strip (<= 15% mobile height cap) */}
      <div
        className="sticky top-0 z-30 flex items-center justify-between gap-2 px-3 sm:px-5 h-14 shrink-0"
        style={{
          backgroundColor: `${uiTheme.surfaceHex}F0`,
          borderBottom: '1px solid var(--t-border)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <AvatarWithFrame
            name={activePlayer.name}
            frameId={activePlayer.equipped.frame}
            tokenId={activePlayer.equipped.token}
            color={activePlayer.color}
            size="sm"
          />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate">
              Ход: <span style={{ color: activePlayer.color }}>{activePlayer.name}</span>
            </div>
            <div className="text-[11px] theme-muted truncate">
              {edition.shortName} · {uiTheme.shortName} · {activeDiceMeta?.name || 'Плазма'}
            </div>
          </div>
        </div>

        {/* Utility Icon Buttons (Game Shell top-right cluster) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenHub('shop')}
            aria-label={`Кошелёк ${profile.coins} коинов, открыть магазин`}
            className="inline-flex items-center gap-1.5 px-2.5 h-10 btn-theme-surface text-xs font-mono-num font-bold theme-accent-text whitespace-nowrap"
          >
            <Coins className="w-3.5 h-3.5" />
            {profile.coins}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHub('leaderboard');
            }}
            aria-label="Таблица лидеров"
            className="w-10 h-10 btn-theme-surface flex items-center justify-center theme-muted hover:text-white"
          >
            <Trophy className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            className="w-10 h-10 btn-theme-surface flex items-center justify-center theme-muted hover:text-white"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPause();
            }}
            aria-label="Пауза"
            className="w-10 h-10 btn-theme-surface flex items-center justify-center theme-muted hover:text-white"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Panoramic Arena: Desktop 2-Col | Mobile Vertical Stack */}
      <div className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 py-3 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT / PRIMARY: Interactive 3D & 2D Monopoly Board */}
        <div className="lg:col-span-8 flex flex-col">
          <MonopolyBoard
            gameState={gameState}
            boardSkinId={profile.equipped.board}
            uiThemeId={profile.equipped.theme}
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
            onSelectTile={setSelectedTileId}
            selectedTileId={selectedTileId}
          />
        </div>

        {/* RIGHT / PERIMETER DOCK: Dice Tray, Actions, Players, Chat */}
        <aside className="lg:col-span-4 flex flex-col gap-3.5 pb-4">
          {/* Active Turn & Custom Dice Tray */}
          <div className="theme-surface p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs theme-muted">
                  {isMyTurn ? 'Ваш ход' : `Ходит ${activePlayer.name}`}
                </div>
                <div className="font-display text-base font-bold mt-0.5">
                  {gameState.phase === 'awaiting_roll'
                    ? activePlayer.inJail
                      ? 'В Кибер-Тюрьме'
                      : 'Бросок кубиков'
                    : gameState.phase === 'awaiting_buy' && pendingTile
                    ? `Сделка: ${pendingTile.name}`
                    : 'Завершение хода'}
                </div>
              </div>

              {/* Active Player's Unique Equipped Dice Display */}
              <div className="flex items-center gap-2">
                <NeonDiceFace
                  value={gameState.lastDice?.[0] ?? 5}
                  diceSkinId={activeDiceSkin}
                  rolling={rollingAnim}
                  size={46}
                />
                <NeonDiceFace
                  value={gameState.lastDice?.[1] ?? 6}
                  diceSkinId={activeDiceSkin}
                  rolling={rollingAnim}
                  size={46}
                />
              </div>
            </div>

            {/* Contextual Primary Action Controls (Ergonomic >= 48px touch targets) */}
            {isMyTurn ? (
              <div className="space-y-2.5">
                {gameState.phase === 'awaiting_roll' && (
                  <>
                    <button
                      type="button"
                      disabled={rollingAnim}
                      onClick={onRoll}
                      className="btn-theme-primary w-full inline-flex items-center justify-center gap-2 py-3.5 min-h-[50px] font-display text-base font-bold"
                    >
                      <Dices className="w-5 h-5" />
                      {rollingAnim ? 'Бросаем...' : 'Бросить кубики'}
                    </button>

                    {activePlayer.inJail && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={activePlayer.money < JAIL_BAIL}
                          onClick={onPayBail}
                          className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-amber-400/20 border border-amber-400/50 hover:bg-amber-400/30 disabled:opacity-40 text-amber-200 text-xs font-bold"
                        >
                          Залог {JAIL_BAIL} {cur}
                        </button>
                        {activePlayer.jailFreeCards > 0 && (
                          <button
                            type="button"
                            onClick={onUseJailCard}
                            className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-pink-500/20 border border-pink-500/50 hover:bg-pink-500/30 text-pink-200 text-xs font-bold"
                          >
                            Использовать пропуск
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}

                {gameState.phase === 'awaiting_buy' && pendingTile && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl bg-[#070B14] border border-cyan-400/35 overflow-hidden">
                      {pendingTile.photo && (
                        <CityPhotoTile photo={pendingTile.photo} className="w-full h-24">
                          <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-transparent to-black/30" />
                          {pendingTile.country && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#070B14]/85 text-[10px] font-semibold text-cyan-200">
                              {pendingTile.country}
                            </span>
                          )}
                        </CityPhotoTile>
                      )}
                      <div className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-semibold text-white">{pendingTile.name}</div>
                          <div className="text-slate-400 mt-0.5">
                            Базовая рента:{' '}
                            <span className="font-mono-num text-slate-200">
                              {Math.round((pendingTile.rents?.[0] ?? 300) * gameState.rentMultiplier)}{' '}
                              {cur}
                            </span>
                          </div>
                        </div>
                        <div className="font-mono-num text-base font-bold text-amber-300">
                          {pendingTile.price} {cur}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={onBuy}
                        className="btn-theme-primary py-3 min-h-[48px] font-display text-sm font-bold"
                      >
                        Купить
                      </button>
                      <button
                        type="button"
                        onClick={onDecline}
                        className="btn-theme-surface py-3 min-h-[48px] text-xs sm:text-sm font-semibold"
                      >
                        Пропустить
                      </button>
                    </div>
                  </div>
                )}

                {gameState.phase === 'awaiting_end_turn' && (
                  <button
                    type="button"
                    onClick={onEndTurn}
                    className="btn-theme-primary w-full inline-flex items-center justify-center gap-2 py-3.5 min-h-[50px] font-display text-base font-bold"
                  >
                    <Flag className="w-4 h-4" />
                    {gameState.consecutiveDoubles > 0 && !activePlayer.inJail
                      ? 'Бросить ещё раз (Дубль!)'
                      : 'Завершить ход'}
                  </button>
                )}
              </div>
            ) : (
              <div className="py-3 px-4 theme-surface-deep text-xs theme-muted text-center">
                {activePlayer.isBot
                  ? `${activePlayer.name} обдумывает следующий шаг...`
                  : `Ожидаем действия игрока ${activePlayer.name}...`}
              </div>
            )}
          </div>

          {/* Dock Switcher: Players & Log vs Live Chat & Exclusive Emojis */}
          <div className="theme-surface overflow-hidden">
            <div
              className="grid grid-cols-2"
              style={{ borderBottom: '1px solid var(--t-border)' }}
            >
              <button
                type="button"
                onClick={() => setDockTab('controls')}
                className={`py-2.5 text-xs font-semibold transition-colors ${
                  dockTab === 'controls'
                    ? 'tab-theme-active'
                    : 'theme-muted hover:text-white'
                }`}
              >
                Игроки и События
              </button>
              <button
                type="button"
                onClick={() => setDockTab('chat')}
                className={`py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  dockTab === 'chat'
                    ? 'tab-theme-active'
                    : 'theme-muted hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Чат и Стикеры
              </button>
            </div>

            {dockTab === 'controls' ? (
              <div className="p-3.5 space-y-3.5">
                {/* Players List with Equipped Frames & Balances */}
                <div className="space-y-2">
                  {gameState.players.map((p, idx) => {
                    const isTurn = idx === gameState.currentPlayerIndex;
                    const propCount = Object.values(gameState.ownership).filter(
                      (o) => o.ownerId === p.id
                    ).length;

                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border ${
                          p.bankrupt
                            ? 'bg-slate-950/60 border-slate-900 opacity-50'
                            : isTurn
                            ? 'bg-[#121D34] border-cyan-400/50'
                            : 'bg-[#080C17] border-slate-800/80'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AvatarWithFrame
                            name={p.name}
                            frameId={p.equipped.frame}
                            tokenId={p.equipped.token}
                            color={p.color}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {p.name}
                              {p.id === localPlayerId && ' (Вы)'}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {p.bankrupt
                                ? 'Банкрот'
                                : `${tiles[p.position].shortName} · Активов: ${propCount}`}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-sm font-bold text-amber-300">
                            {p.money.toLocaleString('ru-RU')} {cur}
                          </div>
                          <div className="font-mono-num text-[10px] text-slate-500">
                            Кап: {calculateNetWorth(gameState, p.id).toLocaleString('ru-RU')}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Recent Turn Events */}
                <div className="border-t border-slate-800/80 pt-3">
                  <div className="text-[11px] font-semibold text-slate-400 mb-2">
                    Хроника партии
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {gameState.logs.slice(0, 8).map((log) => (
                      <div
                        key={log.id}
                        className={`text-xs leading-snug ${
                          log.tone === 'combo'
                            ? 'text-cyan-300 font-medium'
                            : log.tone === 'cash'
                            ? 'text-amber-200'
                            : log.tone === 'alert'
                            ? 'text-rose-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {log.text}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Live Emoji & Message Chat */
              <div className="p-3.5 space-y-3">
                <div className="h-44 overflow-y-auto space-y-2 pr-1">
                  {chatMessages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center">
                      Отправьте сообщение или неоновый стикер из вашей коллекции
                    </div>
                  ) : (
                    chatMessages.map((msg) => (
                      <div key={msg.id} className="text-xs flex items-start gap-2">
                        <span className="font-semibold text-cyan-300 shrink-0">
                          {msg.senderName}:
                        </span>
                        <div className="text-slate-200 flex items-center gap-2 flex-wrap">
                          {msg.text && <span>{msg.text}</span>}
                          {msg.emojiId && (
                            <ChatEmojiSticker emojiId={msg.emojiId} size={36} />
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Unlocked Exclusive Chat Stickers */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {unlockedEmojis.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => onSendChat(undefined, em.id)}
                      aria-label={`Отправить стикер ${em.name}`}
                      className="p-1 rounded-xl bg-[#070B14] border border-slate-800 hover:border-cyan-400 shrink-0 transition-transform active:scale-95"
                    >
                      <ChatEmojiSticker emojiId={em.id} size={34} />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onOpenHub('shop')}
                    aria-label="Купить ещё стикеры в магазине"
                    className="h-10 px-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-amber-400 text-[11px] text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Ещё
                  </button>
                </div>

                <form onSubmit={handleChatSubmit} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Написать в чат..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    maxLength={140}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#070B14] border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    aria-label="Отправить сообщение в чат"
                    className="w-10 h-10 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 flex items-center justify-center shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Property Inspector Sheet / Modal with Real City Photo */}
      {inspectedTile && (
        <div
          className="fixed inset-0 z-40 bg-black/70 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Карточка клетки ${inspectedTile.name}`}
        >
          <div className="w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#0D1322] border border-slate-700 overflow-hidden shadow-2xl">
            {inspectedTile.photo && (
              <CityPhotoTile photo={inspectedTile.photo} className="w-full h-36">
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D1322] via-[#0D1322]/25 to-black/30" />
                <button
                  type="button"
                  onClick={() => setSelectedTileId(null)}
                  aria-label="Закрыть карточку города"
                  className="absolute top-3 right-3 w-9 h-9 rounded-lg bg-[#070B14]/85 border border-slate-600 flex items-center justify-center text-slate-200 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
                {inspectedTile.photo.landmark && (
                  <div className="absolute bottom-2.5 left-4 text-[11px] font-medium text-slate-200 drop-shadow">
                    {inspectedTile.country ? `${inspectedTile.country} · ` : ''}
                    {inspectedTile.photo.landmark}
                  </div>
                )}
              </CityPhotoTile>
            )}

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  {inspectedTile.group && (
                    <div
                      className="text-xs font-semibold mb-0.5"
                      style={{ color: DISTRICT_COLORS[inspectedTile.group].hex }}
                    >
                      {DISTRICT_COLORS[inspectedTile.group].name}
                    </div>
                  )}
                  <h3 className="font-display text-lg font-bold text-white">
                    {inspectedTile.name}
                  </h3>
                </div>
                {!inspectedTile.photo && (
                  <button
                    type="button"
                    onClick={() => setSelectedTileId(null)}
                    aria-label="Закрыть карточку клетки"
                    className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {inspectedTile.price > 0 ? (
                <div className="space-y-3 text-xs">
                  <div className="flex justify-between py-2 border-y border-slate-800">
                    <span className="text-slate-400">Стоимость</span>
                    <span className="font-mono-num font-bold text-amber-300">
                      {inspectedTile.price} {cur}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-slate-400">Владелец</span>
                    <span className="font-semibold text-white">
                      {inspectedOwner ? inspectedOwner.name : 'Свободно'}
                      {inspectedOwn?.mortgaged ? ' (В залоге)' : ''}
                    </span>
                  </div>

                  {inspectedOwn && (
                    <div className="flex justify-between">
                      <span className="text-slate-400">Текущая рента</span>
                      <span className="font-mono-num font-bold text-cyan-300">
                        {calculateRent(gameState, inspectedTile.id, 7)} {cur}
                      </span>
                    </div>
                  )}

                  {inspectedTile.rents && inspectedTile.kind === 'property' && (
                    <div className="rounded-xl bg-[#070B14] border border-slate-800 p-3 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-400 mb-1">
                        Шкала ренты (постройка: {inspectedTile.houseCost} {cur})
                      </div>
                      {inspectedTile.rents.map((r, i) => (
                        <div
                          key={i}
                          className={`flex justify-between font-mono-num ${
                            inspectedOwn?.houses === i
                              ? 'text-cyan-300 font-bold'
                              : 'text-slate-300'
                          }`}
                        >
                          <span>
                            {i === 0 ? 'Без домов' : i === 5 ? 'Неон-Отель' : `${i} дом(а)`}
                          </span>
                          <span>
                            {Math.round(r * gameState.rentMultiplier)} {cur}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {inspectedOwn?.ownerId === localPlayerId && (
                    <div className="flex gap-2 pt-1">
                      {inspectedTile.kind === 'property' && (
                        <button
                          type="button"
                          disabled={!canBuildOnInspected}
                          onClick={() => onBuildHouse(inspectedTile.id)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[42px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold"
                        >
                          <Building2 className="w-4 h-4" />
                          Построить
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!canToggleMortgageOnInspected}
                        onClick={() => onToggleMortgage(inspectedTile.id)}
                        className="flex-1 py-2.5 min-h-[42px] rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 font-semibold"
                      >
                        {inspectedOwn.mortgaged ? 'Выкупить' : 'Заложить'}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-300 leading-relaxed">
                  {inspectedTile.kind === 'corner_go' &&
                    `Проходя Старт, вы получаете +${gameState.goSalary} ${cur}. Точная остановка даёт ещё +500 ${cur}.`}
                  {inspectedTile.kind === 'corner_parking' &&
                    `Все штрафы и налоги копятся здесь. Текущий фонд: ${gameState.parkingPool} ${cur}.`}
                  {inspectedTile.kind === 'corner_jail' &&
                    `Тюрьма. Выйдите по дублю, оплатите залог ${JAIL_BAIL} ${cur} или используйте пропуск.`}
                  {inspectedTile.kind === 'corner_goto_jail' &&
                    'Мгновенная отправка в Тюрьму без бонуса старта.'}
                  {inspectedTile.kind === 'chance' &&
                    'Вытяните неожиданную карту «Шанс» с бонусами, перелётом или испытанием.'}
                  {inspectedTile.kind === 'treasury' &&
                    'Казна Общего Бота: дивиденды, бонусы или налоги экосистемы.'}
                  {inspectedTile.kind === 'tax' &&
                    `Налог: ${inspectedTile.taxAmount} ${cur} отправляются в фонд Бонус-Зоны.`}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
