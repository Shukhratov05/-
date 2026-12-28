import React, { useEffect, useState } from 'react';
import {
  Coins,
  Globe2,
  Palette,
  Play,
  RotateCcw,
  ShoppingBag,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { EDITION_LIST, getEdition } from '../game/catalog';
import { UI_THEME_LIST, getUiTheme } from '../game/themes';
import type {
  ActiveRoomSummary,
  MatchRules,
  MonopolyEditionId,
  PlayerProfile,
  ShopCategory,
} from '../game/types';
import { MATCH_ROUND_OPTIONS } from '../game/types';
import { AvatarWithFrame, ThemedMonopolyLogo } from './IconsAndSprites';
import type { HubTab } from './HubOverlay';

export function TitleScreen({
  profile,
  selectedEdition,
  fastStart = false,
  matchRules,
  onChangeMatchRules,
  rejoinableRoom,
  savedSoloTurn,
  onSelectEdition,
  onToggleFastStart,
  onQuickEquipTheme,
  onRejoinRoom,
  onResumeSolo,
  onStartBots,
  onOpenFriends,
  onOpenHub,
}: {
  profile: PlayerProfile | null;
  selectedEdition: MonopolyEditionId;
  fastStart?: boolean;
  matchRules?: MatchRules;
  onChangeMatchRules?: (next: MatchRules) => void;
  rejoinableRoom?: ActiveRoomSummary | null;
  savedSoloTurn?: number | null;
  onSelectEdition: (id: MonopolyEditionId) => void;
  onToggleFastStart?: (next: boolean) => void;
  onQuickEquipTheme: (themeId: string) => void;
  onRejoinRoom?: (code: string) => void;
  onResumeSolo?: () => void;
  onStartBots: () => void;
  onOpenFriends: () => void;
  onOpenHub: (tab: HubTab, category?: ShopCategory) => void;
}) {
  const [bgFailed, setBgFailed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const currentEdition = getEdition(selectedEdition);
  const activeTheme = getUiTheme(profile?.equipped.theme);

  const ownedThemes = profile
    ? UI_THEME_LIST.filter((t) => profile.ownedItems.includes(t.id))
    : [activeTheme];

  useEffect(() => {
    setBgFailed(false);
  }, [activeTheme.heroImage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        if (document.querySelector('[role="dialog"]')) return;
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        e.preventDefault();
        onStartBots();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStartBots]);

  return (
    <main
      className="relative min-h-screen w-full overflow-hidden flex flex-col justify-between"
      style={{ backgroundColor: activeTheme.bgHex }}
    >
      {/* Bespoke Theme-Matched Illustrated Key Art Backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        {!bgFailed ? (
          <img
            src={activeTheme.heroImage}
            alt={`Оформление ${activeTheme.name}`}
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="w-full h-full object-cover object-right opacity-95"
          />
        ) : (
          <div
            className="w-full h-full"
            style={{
              background: `radial-gradient(circle at 75% 45%, ${activeTheme.accentHex}33, transparent 52%), radial-gradient(circle at 80% 75%, ${activeTheme.secondaryHex}28, transparent 45%), ${activeTheme.bgHex}`,
            }}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(90deg, ${activeTheme.scrimLeft} 0%, ${activeTheme.scrimMid} 44%, ${activeTheme.scrimRight} 100%)`,
          }}
        />
        <div
          className="absolute inset-0 sm:hidden"
          style={{
            background: `linear-gradient(0deg, ${activeTheme.bgHex} 0%, transparent 55%, ${activeTheme.scrimMid} 100%)`,
          }}
        />
      </div>

      {/* Minimal Top Perimeter Wallet & Profile Strip */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-5 sm:px-10 pt-5 sm:pt-7">
        {profile ? (
          <button
            type="button"
            onClick={() => onOpenHub('bot')}
            className="inline-flex items-center gap-3 text-left group focus-visible:outline-2 rounded-xl"
          >
            <AvatarWithFrame
              name={profile.displayName}
              avatarUrl={profile.avatarUrl}
              frameId={profile.equipped.frame}
              tokenId={profile.equipped.token}
              color={activeTheme.accentHex}
              size="sm"
            />
            <div>
              <div className="text-sm font-semibold group-hover:opacity-90 transition-opacity">
                {profile.displayName}
              </div>
              <div className="text-xs theme-muted">
                Побед над ботами: {profile.botWins ?? 0}
              </div>
            </div>
          </button>
        ) : (
          <div className="text-xs theme-muted">Подключение профиля...</div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenHub('shop', 'theme')}
            aria-label={`Текущий стиль: ${activeTheme.name}. Открыть выбор стилей в магазине`}
            className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] btn-theme-surface text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Palette className="w-4 h-4 theme-accent-text" />
            <span>Стиль: {activeTheme.shortName}</span>
          </button>

          {profile && (
            <button
              type="button"
              onClick={() => onOpenHub('shop', 'theme')}
              aria-label={`Баланс ${profile.coins} коинов, открыть магазин`}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] btn-theme-surface whitespace-nowrap shrink-0"
            >
              <Coins className="w-4 h-4 theme-accent-text" />
              <span className="font-mono-num text-sm font-bold theme-accent-text">
                {profile.coins.toLocaleString('ru-RU')}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Left-Third Asymmetric Title Lockup, Official Edition Picker & Themed Controls */}
      <div className="relative z-10 flex-1 flex items-center px-5 sm:px-10 lg:px-16 py-6">
        <div className="w-full max-w-2xl flex flex-col items-start gap-5 [@media(max-height:520px)]:gap-3">
          {/* Order: logo, description, play buttons, then the match settings, so
              "Играть" is always on the first screen */}
          <ThemedMonopolyLogo
            themeId={activeTheme.id}
            className="w-full max-w-[360px] sm:max-w-[440px] [@media(max-height:520px)]:max-w-[260px] h-auto -order-3"
          />

          <p className="text-sm sm:text-base theme-muted leading-relaxed max-w-lg -order-2 [@media(max-height:520px)]:hidden">
            3D-доска на 40 клеток с фото городов и объёмными фигурками.
            Играйте с ботами или с друзьями прямо в Telegram.
          </p>

          {/* Match settings folded into one line; "Изменить" opens them */}
          <div className="w-full max-w-lg">
            <button
              type="button"
              onClick={(e) => {
                const opening = !settingsOpen;
                setSettingsOpen(opening);
                // bring the opened settings into view (they unfold below the play buttons)
                if (opening) {
                  const el = e.currentTarget;
                  setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
                }
              }}
              aria-expanded={settingsOpen}
              data-testid="match-settings-toggle"
              className="w-full flex items-center justify-between gap-2 px-3 min-h-[44px] rounded-lg btn-theme-surface text-xs"
            >
              <span className="text-left leading-snug">
                <span className="theme-muted">Партия: </span>
                <span className="font-semibold text-white">
                  {currentEdition.shortName}
                  {matchRules
                    ? ` · ${matchRules.classicRules ? 'Классика' : 'Неон'} · ${matchRules.maxRounds ? `${matchRules.maxRounds} раундов` : 'без лимита'} · ${
                        { easy: 'боты-новички', normal: 'боты-дельцы', hard: 'боты-магнаты' }[matchRules.botLevel]
                      } ×${matchRules.botCount}`
                    : ''}
                  {fastStart ? ' · быстрый старт' : ''}
                </span>
              </span>
              <span className="theme-accent-text font-semibold shrink-0">{settingsOpen ? 'Свернуть' : 'Изменить'}</span>
            </button>
            {/* the default house rules, said plainly before the first match */}
            {matchRules && !settingsOpen && (
              <p className="mt-1 text-[11px] theme-muted leading-snug text-left px-1" data-testid="rules-summary">
                {matchRules.classicRules
                  ? 'Правила настольной игры, без бонусов.'
                  : 'Неон: джекпот на стоянке, бонусы за дубли и точный Старт.'}{' '}
                {matchRules.maxRounds
                  ? `После ${matchRules.maxRounds} раундов побеждает самый богатый.`
                  : 'Играем до последнего игрока.'}
              </p>
            )}
          </div>
          {settingsOpen && (
            <>
          {/* Official Monopoly Edition Selector */}
          <div className="w-full max-w-lg space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold theme-muted">
              <span className="inline-flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 theme-accent-text" />
                Версия поля
              </span>
              <span className="text-[11px]">Стиль: {activeTheme.shortName}</span>
            </div>
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 theme-surface"
              role="radiogroup"
              aria-label="Выбор версии Монополии"
            >
              {EDITION_LIST.map((ed) => {
                const active = ed.id === selectedEdition;
                return (
                  <button
                    key={ed.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectEdition(ed.id)}
                    className={`px-2.5 py-2 min-h-[40px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap text-center ${
                      active
                        ? 'tab-theme-active'
                        : 'theme-muted hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {ed.shortName}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs theme-muted leading-snug">
              <div>
                <span className="font-semibold text-white/95">{currentEdition.name}:</span>{' '}
                {currentEdition.ruleTwist}
              </div>
              {onToggleFastStart && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={fastStart}
                  data-testid="fast-start-toggle"
                  onClick={() => onToggleFastStart(!fastStart)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    fastStart
                      ? 'bg-amber-500/20 border-amber-400/65 text-amber-200'
                      : 'theme-surface border-white/15 theme-muted hover:text-white'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>Быстрый старт (+2 улицы)</span>
                  <span className="font-mono-num text-[10px] font-bold">
                    {fastStart ? 'ВКЛ' : 'ВЫКЛ'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Rule set and match length */}
          {matchRules && onChangeMatchRules && (
            <div className="w-full max-w-lg grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex flex-col gap-1">
                <span className="theme-muted font-semibold">Правила</span>
                <div className="flex p-0.5 theme-surface rounded-md" role="radiogroup" aria-label="Правила партии">
                  {([
                    [false, 'Неон', 'Джекпот стоянки, бонусы за кубики и Старт'],
                    [true, 'Классика', 'Как в настольной игре: без домашних правил'],
                  ] as const).map(([classic, label, hint]) => (
                    <button
                      key={label}
                      type="button"
                      role="radio"
                      aria-checked={matchRules.classicRules === classic}
                      title={hint}
                      data-testid={`rules-${classic ? 'classic' : 'neon'}`}
                      onClick={() => onChangeMatchRules({ ...matchRules, classicRules: classic })}
                      className={`flex-1 min-h-[40px] rounded font-semibold transition-colors ${
                        matchRules.classicRules === classic ? 'tab-theme-active' : 'theme-muted hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <span className="theme-muted font-semibold">Длина партии</span>
                <div className="flex p-0.5 theme-surface rounded-md" role="radiogroup" aria-label="Длина партии">
                  {MATCH_ROUND_OPTIONS.map((rounds) => (
                    <button
                      key={rounds}
                      type="button"
                      role="radio"
                      aria-checked={matchRules.maxRounds === rounds}
                      title={rounds ? `${rounds} раундов, затем победа по капиталу` : 'До последнего игрока'}
                      data-testid={`rounds-${rounds}`}
                      onClick={() => onChangeMatchRules({ ...matchRules, maxRounds: rounds })}
                      className={`flex-1 min-h-[40px] rounded font-semibold transition-colors ${
                        matchRules.maxRounds === rounds ? 'tab-theme-active' : 'theme-muted hover:text-white'
                      }`}
                    >
                      {rounds ? `${rounds} р.` : '∞'}
                    </button>
                  ))}
                </div>
              </div>
              {(
                [
                  {
                    label: 'Боты',
                    key: 'botLevel',
                    options: [
                      ['easy', 'Новичок'],
                      ['normal', 'Делец'],
                      ['hard', 'Магнат'],
                    ],
                  },
                  {
                    label: 'Соперников',
                    key: 'botCount',
                    options: [
                      [1, '1'],
                      [2, '2'],
                      [3, '3'],
                    ],
                  },
                  {
                    label: 'Стартовые деньги',
                    key: 'startMoneyFactor',
                    options: [
                      [0.5, '×0,5'],
                      [1, '×1'],
                      [1.5, '×1,5'],
                    ],
                  },
                  {
                    label: 'Аукционы',
                    key: 'auctions',
                    options: [
                      [true, 'Да'],
                      [false, 'Нет'],
                    ],
                  },
                  {
                    label: 'Комиссия 10% за залог в обмене',
                    key: 'mortgageFee',
                    options: [
                      [false, 'Нет'],
                      [true, 'Да'],
                    ],
                  },
                ] as const
              ).map((row) => (
                <div key={row.key} className="flex flex-col gap-1">
                  <span className="theme-muted font-semibold">{row.label}</span>
                  <div className="flex p-0.5 theme-surface rounded-md" role="radiogroup" aria-label={row.label}>
                    {row.options.map(([value, text]) => {
                      const active = matchRules[row.key] === value;
                      return (
                        <button
                          key={String(value)}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => onChangeMatchRules({ ...matchRules, [row.key]: value })}
                          className={`flex-1 min-h-[40px] rounded font-semibold transition-colors ${
                            active ? 'tab-theme-active' : 'theme-muted hover:text-white'
                          }`}
                        >
                          {text}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <p className="col-span-2 text-[11px] theme-muted leading-snug" data-testid="rules-caption">
                {matchRules.classicRules
                  ? 'Классика: как в настольной игре, без бонусов.'
                  : 'Неон: джекпот на стоянке, +500 за точный Старт, бонусы за кубики.'}{' '}
                {matchRules.maxRounds
                  ? `После ${matchRules.maxRounds} раундов побеждает самый богатый.`
                  : 'Играем до последнего игрока.'}
              </p>
            </div>
          )}

            </>
          )}

          {/* Seamless Rejoin Banner for Active Multiplayer Room */}
          {rejoinableRoom && onRejoinRoom && (
            <div className="w-full max-w-lg rounded-2xl bg-emerald-950/75 border border-emerald-400/55 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span>
                    {rejoinableRoom.status === 'playing'
                      ? `Активная партия #${rejoinableRoom.code} · Ход ${rejoinableRoom.turnNumber}`
                      : `Комната ожидания #${rejoinableRoom.code}`}
                  </span>
                  {rejoinableRoom.isMyTurn && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-bold">
                      Ваш ход!
                    </span>
                  )}
                </div>
                <div className="text-xs text-emerald-100/80 truncate mt-0.5">
                  {rejoinableRoom.name} · Участников: {rejoinableRoom.playersCount}/4 · Прогресс сохранён
                </div>
              </div>
              <button
                type="button"
                data-rejoin-room="true"
                onClick={() => onRejoinRoom(rejoinableRoom.code)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Вернуться в игру
              </button>
            </div>
          )}

          {/* Core World-Styled Menu Actions */}
          <div className="w-full sm:w-auto flex flex-col sm:flex-row flex-wrap gap-3 pt-1 -order-1">
            {savedSoloTurn && onResumeSolo && (
              <button
                type="button"
                data-resume-solo="true"
                onClick={onResumeSolo}
                className="btn-theme-primary inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[52px] font-display text-sm sm:text-base font-bold tracking-wide whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                Продолжить (Ход {savedSoloTurn})
              </button>
            )}

            <button
              type="button"
              data-start="true"
              onClick={onStartBots}
              className={`${
                savedSoloTurn ? 'btn-theme-secondary text-sm' : 'btn-theme-primary text-base sm:text-lg'
              } inline-flex items-center justify-center gap-2.5 px-7 py-3.5 min-h-[52px] font-display font-bold tracking-wide whitespace-nowrap shrink-0`}
            >
              <Play className="w-4 h-4 fill-current" />
              {savedSoloTurn ? 'Новая игра с ботами' : 'Играть с ботами'}
            </button>

            <button
              type="button"
              onClick={onOpenFriends}
              className="btn-theme-secondary inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[52px] font-semibold text-sm whitespace-nowrap shrink-0"
            >
              <Users className="w-4 h-4 theme-accent-text" />
              С друзьями
            </button>

            <button
              type="button"
              onClick={() => onOpenHub('shop', 'theme')}
              className="btn-theme-surface inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[52px] font-semibold text-sm whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-4 h-4 theme-accent-text" />
              Магазин и Стили
            </button>
          </div>

          {/* Owned Theme Quick Switcher (when player has unlocked 2+ themes) */}
          {ownedThemes.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="theme-muted mr-1">Ваши стили:</span>
              {ownedThemes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onQuickEquipTheme(t.id)}
                  className={`px-2.5 py-1 min-h-[32px] rounded-md font-semibold transition-colors whitespace-nowrap ${
                    t.id === activeTheme.id
                      ? 'tab-theme-active'
                      : 'btn-theme-surface theme-muted hover:text-white'
                  }`}
                >
                  {t.shortName}
                </button>
              ))}
            </div>
          )}

          {/* Clean unboxed secondary links */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm theme-muted">
            <button
              type="button"
              onClick={() => onOpenHub('shop', 'theme')}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors py-1"
            >
              <Palette className="w-3.5 h-3.5 theme-accent-text" />
              6 тем оформления
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenHub('leaderboard')}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors py-1"
            >
              <Trophy className="w-3.5 h-3.5 theme-accent-text" />
              Таблица лидеров
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenHub('quests')}
              className="hover:text-white transition-colors py-1"
            >
              Награды и достижения
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenHub('season')}
              className="hover:text-white transition-colors py-1"
            >
              Сезон «Зимний Неон»
            </button>
          </div>
        </div>
      </div>

      {/* Single flat borderless control-hint line */}
      <div className="relative z-10 px-5 sm:px-10 pb-5 text-xs theme-muted flex items-center justify-between">
        {/* Keyboard hints only where there is a mouse and keyboard */}
        <span className="hidden lg:inline">
          Enter / Space — Старт · Вращайте 3D-доску мышью · Esc — Пауза
        </span>
        <span className="lg:hidden">Крутите 3D-доску пальцем</span>
        <span className="hidden sm:inline">
          Telegram Mini App · 40 клеток · 6 стилей · 8 3D-досок
        </span>
      </div>
    </main>
  );
}
