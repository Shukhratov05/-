import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Coins,
  Globe2,
  Palette,
  Play,
  RotateCcw,
  X,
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
import { AvatarWithFrame, GameLogo } from './IconsAndSprites';
import type { HubTab } from './HubOverlay';
import { BagIcon, CupIcon, GiftIcon, PawnsIcon, RulesIcon } from './TableIcons';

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
      if (e.key === 'Escape') setSettingsOpen(false);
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

  const rulesLine = matchRules
    ? [
        currentEdition.shortName,
        matchRules.classicRules ? 'классические правила' : 'домашние правила',
        matchRules.maxRounds ? `${matchRules.maxRounds}\u00A0раундов` : 'до\u00A0последнего',
        `${matchRules.botCount}\u00A0${matchRules.botCount === 1 ? 'бот' : 'бота'}`,
        ...(fastStart ? ['быстрый старт'] : []),
      ].join(' · ')
    : currentEdition.shortName;

  return (
    <main className="title-screen relative h-dvh min-h-[480px] w-full overflow-hidden" style={{ backgroundColor: activeTheme.bgHex }}>
      {/* The table (or the art of another style) fills the screen */}
      <div className="absolute inset-0 pointer-events-none">
        {!bgFailed ? (
          <picture>
            {activeTheme.heroImageTall && <source media="(max-aspect-ratio: 9/10)" srcSet={activeTheme.heroImageTall} />}
            <img
              src={activeTheme.heroImage}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBgFailed(true)}
              className="title-hero w-full h-full object-cover"
            />
          </picture>
        ) : (
          <div
            className="w-full h-full"
            style={{
              background: `radial-gradient(circle at 60% 45%, ${activeTheme.accentHex}33, transparent 52%), ${activeTheme.bgHex}`,
            }}
          />
        )}
        <div
          className="title-shade absolute inset-0"
          style={
            {
              '--shade-bg': activeTheme.bgHex,
              '--shade-left': activeTheme.scrimLeft,
              '--shade-mid': activeTheme.scrimMid,
            } as React.CSSProperties
          }
        />
      </div>

      <div className="title-grid relative z-10 h-full">
        {/* Player and purse */}
        <header className="title-top flex items-center justify-between gap-3">
          {profile ? (
            <button type="button" onClick={() => onOpenHub('bot')} className="inline-flex items-center gap-2.5 text-left rounded-xl min-w-0">
              <AvatarWithFrame
                name={profile.displayName}
                avatarUrl={profile.avatarUrl}
                frameId={profile.equipped.frame}
                tokenId={profile.equipped.token}
                size="sm"
              />
              <span className="leading-tight min-w-0">
                <b className="block text-[14px] truncate">{profile.displayName}</b>
                <span className="block text-[12px] theme-muted">Побед над ботами: {profile.botWins ?? 0}</span>
              </span>
            </button>
          ) : (
            <div className="text-xs theme-muted">Подключение профиля…</div>
          )}
          {profile && (
            <button
              type="button"
              onClick={() => onOpenHub('shop')}
              aria-label={`Баланс ${profile.coins} коинов, открыть магазин`}
              className="btn-theme-surface h-11 px-3.5 inline-flex items-center gap-2 text-[14px] font-bold font-mono-num shrink-0"
            >
              <Coins className="w-4 h-4 theme-accent-text" />
              {profile.coins.toLocaleString('ru-RU')}
            </button>
          )}
        </header>

        <GameLogo className="title-logo" />

        {/* Everything to press is in one stack under the thumb */}
        <section className="title-actions" aria-label="Главное меню">
          {rejoinableRoom && onRejoinRoom && (
            <button
              type="button"
              data-rejoin-room="true"
              onClick={() => onRejoinRoom(rejoinableRoom.code)}
              className="title-wide btn-theme-secondary w-full min-h-[56px] px-4 py-2 flex items-center gap-3 text-left"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-300 animate-pulse shrink-0" />
              <span className="min-w-0 flex-1 leading-tight">
                <b className="block text-[14px] truncate">
                  {rejoinableRoom.status === 'playing' ? 'Вернуться в партию' : 'Вернуться в комнату'} #{rejoinableRoom.code}
                </b>
                <span className="block text-[12px] opacity-85 truncate">
                  {rejoinableRoom.isMyTurn
                    ? 'Сейчас ваш ход'
                    : `Игроков: ${rejoinableRoom.playersCount} из 4${rejoinableRoom.status === 'playing' ? ` · ход ${rejoinableRoom.turnNumber}` : ''}`}
                </span>
              </span>
              <ChevronRight className="w-5 h-5 shrink-0" />
            </button>
          )}

          {savedSoloTurn && onResumeSolo && (
            <button
              type="button"
              data-resume-solo="true"
              onClick={onResumeSolo}
              className="title-wide btn-theme-primary w-full min-h-[56px] px-4 font-display text-[17px] font-bold inline-flex items-center justify-center gap-2.5"
            >
              <RotateCcw className="w-5 h-5" /> Продолжить · ход {savedSoloTurn}
            </button>
          )}
          <button
            type="button"
            data-start="true"
            onClick={onStartBots}
            className={`${
              savedSoloTurn ? 'btn-theme-surface min-h-[50px] text-[15px]' : 'btn-theme-primary min-h-[58px] text-[18px]'
            } title-play px-4 font-display font-bold inline-flex items-center justify-center gap-2.5`}
          >
            <Play className="w-5 h-5 fill-current" />
            {savedSoloTurn ? 'Новая игра' : 'Играть с ботами'}
          </button>
          <button
            type="button"
            onClick={onOpenFriends}
            className={`btn-theme-surface title-friends min-h-[50px] px-4 font-bold inline-flex items-center justify-center gap-2.5 text-[15px]`}
          >
            <PawnsIcon className="w-6 h-6 theme-accent-text" /> С друзьями
          </button>

          {/* What the next match is like; opens the settings */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-expanded={settingsOpen}
            data-testid="match-settings-toggle"
            className="title-wide title-rules w-full min-h-[44px] px-3 flex items-center gap-2 text-left text-[12.5px] leading-snug"
          >
            <span className="flex-1 min-w-0" data-testid="rules-summary">
              {rulesLine}
            </span>
            <span className="theme-accent-text font-bold shrink-0">Изменить</span>
          </button>

          <nav className="title-wide grid grid-cols-4 gap-2" aria-label="Разделы">
            {(
              [
                [RulesIcon, 'Правила', () => setSettingsOpen(true)],
                [BagIcon, 'Магазин', () => onOpenHub('shop')],
                [CupIcon, 'Рейтинг', () => onOpenHub('leaderboard')],
                [GiftIcon, 'Награды', () => onOpenHub('quests')],
              ] as Array<[typeof GiftIcon, string, () => void]>
            ).map(([Icon, label, act]) => (
              <button key={label} type="button" onClick={act} className="title-mini">
                <Icon className="w-6 h-6 theme-accent-text" />
                {label}
              </button>
            ))}
          </nav>
        </section>
      </div>

      {/* Match settings */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 flex items-end sm:items-center justify-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Настройки партии"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false);
          }}
        >
          <div className="theme-surface w-full max-w-lg max-h-[92dvh] flex flex-col rounded-b-none sm:rounded-b-[var(--t-radius)] shadow-2xl">
            <div className="flex items-center justify-between gap-3 pl-4 pr-1.5 pt-1.5 shrink-0">
              <h2 className="font-display text-[18px] font-bold">Настройки партии</h2>
              <button type="button" onClick={() => setSettingsOpen(false)} aria-label="Закрыть настройки" className="w-11 h-11 flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto px-4 pb-3 space-y-4">
          {/* Which board */}
          <div className="w-full space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold theme-muted">
              <span className="inline-flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 theme-accent-text" />
                Версия поля
              </span>
            </div>
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 theme-surface"
              role="radiogroup"
              aria-label="Версия поля"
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
                      ? 'dock-action-available'
                      : 'btn-theme-surface theme-muted'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 theme-accent-text" />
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
            <div className="w-full grid grid-cols-2 gap-2.5 text-[12px]">
              <div className="flex flex-col gap-1">
                <span className="theme-muted font-semibold">Правила</span>
                <div className="flex p-0.5 theme-surface rounded-md" role="radiogroup" aria-label="Правила партии">
                  {([
                    [false, 'Домашние', 'Джекпот стоянки, бонусы за кубики и Старт'],
                    [true, 'Классика', 'Как в настольной игре: без домашних правил'],
                  ] as const).map(([classic, label, hint]) => (
                    <button
                      key={label}
                      type="button"
                      role="radio"
                      aria-checked={matchRules.classicRules === classic}
                      title={hint}
                      data-testid={`rules-${classic ? 'classic' : 'house'}`}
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
                  : 'Домашние: джекпот на стоянке, +500 за точный Старт, бонусы за кубики.'}{' '}
                {matchRules.maxRounds
                  ? `После ${matchRules.maxRounds} раундов побеждает самый богатый.`
                  : 'Играем до последнего игрока.'}
              </p>
            </div>
          )}

              {/* Styles the player already owns */}
              {ownedThemes.length > 1 && (
                <div className="space-y-1.5 text-[12px]">
                  <div className="flex items-center gap-1.5 font-semibold theme-muted">
                    <Palette className="w-3.5 h-3.5 theme-accent-text" /> Стиль
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ownedThemes.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onQuickEquipTheme(t.id)}
                        className={`px-3 min-h-[40px] rounded-md font-semibold whitespace-nowrap ${
                          t.id === activeTheme.id ? 'tab-theme-active' : 'btn-theme-surface theme-muted'
                        }`}
                      >
                        {t.shortName}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="p-3 pb-[max(12px,env(safe-area-inset-bottom))] shrink-0" style={{ borderTop: '1px solid var(--t-border)' }}>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onStartBots();
                }}
                className="btn-theme-primary w-full min-h-[52px] font-display text-[16px] font-bold inline-flex items-center justify-center gap-2.5"
              >
                <Play className="w-5 h-5 fill-current" /> Играть с ботами
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
