import React, { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Link2,
  Loader2,
  Play,
  RotateCcw,
  Send,
  Share2,
  Timer,
  UserX,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { EDITION_LIST, SHOP_ITEMS, getEdition, getShopItemById } from '../game/catalog';
import type {
  ActiveRoomSummary,
  MonopolyEditionId,
  MultiplayerRoom,
  PlayerProfile,
} from '../game/types';
import {
  buildDirectInviteUrl,
  openTelegramRoomShare,
} from '../utils/telegram';
import {
  AvatarWithFrame,
  ChatEmojiSticker,
  NeonDiceFace,
} from './IconsAndSprites';

export function FriendsLobbyModal({
  open,
  profile,
  room,
  rejoinableRoom,
  joiningInviteCode,
  botUsername,
  roomError,
  wsConnected,
  selectedEdition,
  onSelectEdition,
  onCreateRoom,
  onJoinRoom,
  onRejoinRoom,
  onSetRoomEdition,
  onUpdateRoomSettings,
  onAddBot,
  onKickMember,
  onStartRoom,
  onLeaveRoom,
  onSendChat,
  onClose,
}: {
  open: boolean;
  profile: PlayerProfile | null;
  room: MultiplayerRoom | null;
  rejoinableRoom?: ActiveRoomSummary | null;
  joiningInviteCode?: string | null;
  botUsername?: string | null;
  roomError: string | null;
  wsConnected: boolean;
  selectedEdition: MonopolyEditionId;
  onSelectEdition: (editionId: MonopolyEditionId) => void;
  onCreateRoom: (
    roomName: string,
    editionId: MonopolyEditionId,
    options?: { fastStart?: boolean; turnTimerSec?: number }
  ) => void;
  onJoinRoom: (code: string) => void;
  onRejoinRoom?: (code: string) => void;
  onSetRoomEdition: (editionId: MonopolyEditionId) => void;
  onUpdateRoomSettings?: (settings: { fastStart?: boolean; turnTimerSec?: number }) => void;
  onAddBot: () => void;
  onKickMember?: (userId: string) => void;
  onStartRoom: () => void;
  onLeaveRoom: () => void;
  onSendChat: (text?: string, emojiId?: string) => void;
  onClose: () => void;
}) {
  const [joinCode, setJoinCode] = useState('');
  const [roomTitle, setRoomTitle] = useState('');
  const [createFastStart, setCreateFastStart] = useState(false);
  const [createTimerSec, setCreateTimerSec] = useState<number>(60);
  const [chatText, setChatText] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const TIMER_OPTIONS = [
    { value: 0, label: 'Выкл' },
    { value: 30, label: '30с' },
    { value: 45, label: '45с' },
    { value: 60, label: '60с' },
    { value: 90, label: '90с' },
  ];

  if (!open || !profile) return null;

  const isHost = room?.hostId === profile.userId;
  const humanCount = room ? room.members.filter((m) => !m.isBot).length : 0;
  const unlockedEmojis = SHOP_ITEMS.filter(
    (i) => i.category === 'emoji' && profile.ownedItems.includes(i.id)
  );
  const directInviteUrl = room ? buildDirectInviteUrl(room.code, botUsername) : '';

  const handleCopyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyInviteLink = () => {
    if (!room || !directInviteUrl) return;
    navigator.clipboard?.writeText(directInviteUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Игра с друзьями в Telegram"
    >
      <div className="w-full max-w-3xl max-h-[90vh] theme-surface flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 shrink-0"
          style={{ borderBottom: '1px solid var(--t-border)' }}
        >
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold flex items-center gap-2">
              <Users className="w-5 h-5 theme-accent-text" />
              Мультиплеер с друзьями
            </h2>
            <p className="text-xs theme-muted mt-0.5">
              {wsConnected ? 'Подключено к игровому серверу' : 'Подключение к серверу...'} ·
              Очки рейтинга начисляются при 2+ реальных игроках
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно комнаты"
            className="w-11 h-11 btn-theme-surface flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {roomError && (
            <div className="px-4 py-2.5 rounded-xl bg-rose-950/70 border border-rose-500/50 text-xs sm:text-sm text-rose-200">
              {roomError}
            </div>
          )}

          {!room ? (
            <div className="space-y-4">
              {joiningInviteCode && (
                <div className="px-4 py-3 rounded-xl bg-cyan-950/70 border border-cyan-400/50 text-xs sm:text-sm text-cyan-100 flex items-center gap-2.5">
                  <Loader2 className="w-4 h-4 animate-spin text-cyan-300 shrink-0" />
                  <span>
                    Подключаемся к комнате{' '}
                    <strong className="font-mono-num">#{joiningInviteCode}</strong> по
                    ссылке-приглашению...
                  </span>
                </div>
              )}

              {rejoinableRoom && onRejoinRoom && (
                <div className="rounded-2xl bg-emerald-950/70 border border-emerald-400/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-emerald-300 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>
                        {rejoinableRoom.status === 'playing'
                          ? `У вас идёт партия #${rejoinableRoom.code} · Ход ${rejoinableRoom.turnNumber}`
                          : `Ваша открытая комната #${rejoinableRoom.code}`}
                      </span>
                    </div>
                    <div className="text-xs text-emerald-100/80 mt-0.5 truncate">
                      {rejoinableRoom.name} · Игроков: {rejoinableRoom.playersCount}/4 · Прогресс сохранён
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRejoinRoom(rejoinableRoom.code)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Вернуться в игру
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Create Room Card */}
              <div className="theme-surface-elev p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <h3 className="font-display text-lg font-bold">
                    Создать комнату
                  </h3>
                  <p className="text-xs theme-muted leading-relaxed">
                    Создайте приватный стол и отправьте приглашение прямо в чат Telegram, чтобы сразиться за глобальный рейтинг.
                  </p>
                  <div>
                    <label
                      htmlFor="create-room-name"
                      className="block text-xs theme-muted mb-1.5"
                    >
                      Название комнаты (необязательно)
                    </label>
                    <input
                      id="create-room-name"
                      type="text"
                      placeholder={`Стол ${profile.displayName}`}
                      value={roomTitle}
                      onChange={(e) => setRoomTitle(e.target.value)}
                      maxLength={24}
                      className="w-full h-11 px-3.5 theme-surface-deep text-sm focus:outline-none"
                    />
                  </div>
                  <div>
                    <div className="block text-xs theme-muted mb-1.5">
                      Версия Монополии (40 клеток)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {EDITION_LIST.map((ed) => (
                        <button
                          key={ed.id}
                          type="button"
                          onClick={() => onSelectEdition(ed.id)}
                          className={`px-2.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                            selectedEdition === ed.id
                              ? 'tab-theme-active'
                              : 'btn-theme-surface theme-muted hover:text-white'
                          }`}
                        >
                          {ed.shortName}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Fast Start + Turn Timer Controls */}
                  <div className="space-y-2 pt-1 border-t border-white/10">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={createFastStart}
                      onClick={() => setCreateFastStart((v) => !v)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                        createFastStart
                          ? 'bg-amber-500/15 border-amber-400/55 text-amber-200'
                          : 'theme-surface-deep border-white/10 theme-muted hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        Быстрый старт (+2 улицы)
                      </span>
                      <span className="font-mono-num text-[11px] font-bold">
                        {createFastStart ? 'ВКЛ' : 'ВЫКЛ'}
                      </span>
                    </button>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] theme-muted">
                        <span className="inline-flex items-center gap-1">
                          <Timer className="w-3 h-3 theme-accent-text" />
                          Таймер хода (защита от AFK)
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {TIMER_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setCreateTimerSec(opt.value)}
                            className={`py-1.5 rounded-md text-[11px] font-mono-num font-semibold transition-colors ${
                              createTimerSec === opt.value
                                ? 'tab-theme-active'
                                : 'btn-theme-surface theme-muted hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!wsConnected}
                  onClick={() =>
                    onCreateRoom(roomTitle, selectedEdition, {
                      fastStart: createFastStart,
                      turnTimerSec: createTimerSec,
                    })
                  }
                  className="btn-theme-primary w-full py-3 min-h-[46px] font-display text-sm font-bold"
                >
                  Создать комнату
                </button>
              </div>

              {/* Join Room Card */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCode.trim()) onJoinRoom(joinCode.trim());
                }}
                className="theme-surface-elev p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <h3 className="font-display text-lg font-bold">
                    Войти по коду
                  </h3>
                  <p className="text-xs theme-muted leading-relaxed">
                    Введите 6-значный код комнаты от друга из Telegram-чата.
                  </p>
                  <div>
                    <label
                      htmlFor="join-room-code"
                      className="block text-xs theme-muted mb-1.5"
                    >
                      Код комнаты
                    </label>
                    <input
                      id="join-room-code"
                      type="text"
                      placeholder="Например, N7X4KP"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      maxLength={6}
                      className="w-full h-11 px-3.5 theme-surface-deep font-mono-num text-base tracking-widest uppercase focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={!wsConnected || joinCode.trim().length < 4}
                  className="btn-theme-secondary w-full py-3 min-h-[46px] font-display text-sm font-bold"
                >
                  Присоединиться
                </button>
              </form>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Active Room Invite Banner */}
              <div className="rounded-2xl bg-[#11182A] border border-cyan-400/40 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-400">{room.name}</div>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <span
                        data-room-code={room.code}
                        className="font-mono-num text-2xl font-bold tracking-widest text-cyan-300"
                      >
                        {room.code}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        aria-label="Скопировать код комнаты"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                      >
                        {copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copied ? 'Код скопирован' : 'Код'}
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyInviteLink}
                        data-invite-url={directInviteUrl}
                        aria-label="Скопировать прямую ссылку-приглашение"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-cyan-200"
                      >
                        {copiedLink ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Link2 className="w-3.5 h-3.5" />
                        )}
                        {copiedLink ? 'Ссылка скопирована' : 'Ссылка'}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openTelegramRoomShare(room.code, botUsername)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    <Share2 className="w-4 h-4" />
                    Позвать в Telegram
                  </button>
                </div>

                <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                  <span className="truncate">
                    Прямой вход в комнату:{' '}
                    <span className="font-mono-num text-cyan-300/90">
                      {directInviteUrl.replace(/^https?:\/\//, '')}
                    </span>
                  </span>
                  <span className="shrink-0 text-emerald-400/90">
                    Прогресс сохраняется
                  </span>
                </div>
              </div>

              {/* Active Room Official Edition Picker */}
              <div className="rounded-xl bg-[#0D1322] border border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400">Официальная версия стола</span>
                  <span className="font-semibold text-cyan-300">
                    {getEdition(room.editionId).name}
                  </span>
                </div>
                {isHost ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {EDITION_LIST.map((ed) => (
                      <button
                        key={ed.id}
                        type="button"
                        onClick={() => onSetRoomEdition(ed.id)}
                        className={`px-2 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          room.editionId === ed.id
                            ? 'bg-cyan-400 text-slate-950 border-cyan-400'
                            : 'bg-[#070B14] border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {ed.shortName}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-400">
                    {getEdition(room.editionId).ruleTwist}
                  </div>
                )}

                {/* Room Rules: Fast Start & AFK Turn Timer */}
                <div className="pt-2.5 mt-2.5 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#070B14] border border-slate-800">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-200 font-semibold">
                      <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      Быстрый старт (+2 улицы)
                    </span>
                    {isHost && onUpdateRoomSettings ? (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(room.fastStart)}
                        onClick={() =>
                          onUpdateRoomSettings({ fastStart: !room.fastStart })
                        }
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono-num font-bold transition-colors ${
                          room.fastStart
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {room.fastStart ? 'ВКЛ' : 'ВЫКЛ'}
                      </button>
                    ) : (
                      <span
                        className={`text-[11px] font-mono-num font-bold ${
                          room.fastStart ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {room.fastStart ? 'ВКЛ' : 'ВЫКЛ'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#070B14] border border-slate-800">
                    <span className="inline-flex items-center gap-1 text-xs text-slate-200 font-semibold shrink-0">
                      <Timer className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      Таймер
                    </span>
                    {isHost && onUpdateRoomSettings ? (
                      <div className="flex items-center gap-1">
                        {TIMER_OPTIONS.map((opt) => {
                          const currentTimer = room.turnTimerSec ?? 60;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                onUpdateRoomSettings({ turnTimerSec: opt.value })
                              }
                              className={`px-1.5 py-1 rounded text-[10px] font-mono-num font-bold transition-colors ${
                                currentTimer === opt.value
                                  ? 'bg-cyan-400 text-slate-950'
                                  : 'bg-slate-800 text-slate-400 hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="text-[11px] font-mono-num font-bold text-cyan-300">
                        {(room.turnTimerSec ?? 60) > 0
                          ? `${room.turnTimerSec ?? 60}с / ход`
                          : 'Без лимита'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Players in Lobby */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Участники ({room.members.length}/4)</span>
                  <span className={humanCount >= 2 ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
                    {humanCount >= 2
                      ? 'Рейтинговая партия с друзьями'
                      : 'Добавьте друга для очков рейтинга или бота для тренировки'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {room.members.map((member) => {
                    const diceItem = getShopItemById(member.equipped.dice);
                    const isOnline =
                      member.isBot ||
                      !room.connectedUserIds ||
                      room.connectedUserIds.includes(member.userId);
                    return (
                      <div
                        key={member.userId}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0D1322] border border-slate-800"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <AvatarWithFrame
                            name={member.displayName}
                            avatarUrl={member.avatarUrl}
                            frameId={member.equipped.frame}
                            tokenId={member.equipped.token}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate flex items-center gap-1.5">
                              {!member.isBot && (
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    isOnline ? 'bg-emerald-400' : 'bg-amber-400'
                                  }`}
                                  title={isOnline ? 'В сети' : 'Переподключается'}
                                />
                              )}
                              <span className="truncate">
                                {member.displayName}
                                {member.userId === room.hostId && ' · Хост'}
                              </span>
                            </div>
                            <div className="text-xs text-slate-400 truncate">
                              {member.isBot
                                ? 'Бот'
                                : isOnline
                                ? 'В сети'
                                : 'Переподключается...'}{' '}
                              · Кубы: {diceItem?.name || 'Плазма'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <NeonDiceFace
                            value={6}
                            diceSkinId={member.equipped.dice}
                            size={34}
                          />
                          {isHost && member.userId !== room.hostId && onKickMember && (
                            <button
                              type="button"
                              onClick={() => onKickMember(member.userId)}
                              aria-label={`Исключить ${member.displayName} из комнаты`}
                              title={`Кикнуть ${member.displayName}`}
                              className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-xs font-semibold transition-colors whitespace-nowrap"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Кикнуть</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Lobby Chat with Exclusive Emojis */}
              <div className="rounded-2xl bg-[#0D1322] border border-slate-800 p-3.5 space-y-3">
                <div className="text-xs font-semibold text-slate-300">Чат комнаты</div>
                <div className="max-h-36 overflow-y-auto space-y-2 pr-1">
                  {room.chat.map((msg) => (
                    <div key={msg.id} className="text-xs flex items-start gap-2">
                      <span className="font-semibold text-cyan-300 shrink-0">
                        {msg.senderName}:
                      </span>
                      <div className="text-slate-200 flex items-center gap-2 flex-wrap">
                        {msg.text && <span>{msg.text}</span>}
                        {msg.emojiId && <ChatEmojiSticker emojiId={msg.emojiId} size={36} />}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Quick Unlocked Emoji Stickers */}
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
                </div>

                <form onSubmit={handleChatSubmit} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Напишите сообщение..."
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    maxLength={140}
                    className="flex-1 h-10 px-3 rounded-xl bg-[#070B14] border border-slate-700 text-xs sm:text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    aria-label="Отправить сообщение"
                    className="w-10 h-10 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 flex items-center justify-center shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>

              {/* Host Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-900 border border-slate-700 hover:border-rose-400 text-xs sm:text-sm text-slate-300 font-medium"
                >
                  Покинуть комнату
                </button>

                {isHost && (
                  <div className="flex items-center gap-2">
                    {room.members.length < 4 && (
                      <button
                        type="button"
                        onClick={onAddBot}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs sm:text-sm font-semibold whitespace-nowrap"
                      >
                        <Bot className="w-4 h-4 text-cyan-300" />
                        Добавить бота
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={room.members.length < 2}
                      onClick={onStartRoom}
                      className="inline-flex items-center gap-2 px-6 py-2.5 min-h-[44px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display text-xs sm:text-sm font-bold whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-slate-950" />
                      Начать партию
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
