import React from 'react';
import { Coins, Home, Play, RotateCcw, Trophy } from 'lucide-react';
import { getEdition } from '../game/catalog';
import { calculateNetWorth, computeMatchRewards } from '../game/monopolyEngine';
import type { MonopolyGameState } from '../game/types';

export function PauseModal({
  open,
  canFinishEarly = true,
  canRestart = true,
  contained = false,
  onResume,
  onFinishEarly,
  onRestart,
  onExitToTitle,
}: {
  open: boolean;
  canFinishEarly?: boolean;
  canRestart?: boolean;
  contained?: boolean;
  onResume: () => void;
  onFinishEarly: () => void;
  onRestart: () => void;
  onExitToTitle: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className={`${
        contained ? 'absolute' : 'fixed'
      } inset-0 z-50 bg-black/75 flex items-center justify-center p-4`}
      role="dialog"
      aria-modal="true"
      aria-label="Пауза"
    >
      <div className="w-full max-w-sm theme-surface p-6 space-y-5 text-center shadow-2xl">
        <div>
          <h2 className="font-display text-2xl font-bold">Пауза</h2>
          <p className="text-xs theme-muted mt-1">
            Нажмите Esc или «Продолжить», чтобы вернуться к доске.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="btn-theme-primary w-full inline-flex items-center justify-center gap-2 py-3 min-h-[46px] font-display text-base font-bold"
          >
            <Play className="w-4 h-4 fill-current" />
            Продолжить
          </button>

          {canFinishEarly && (
            <button
              type="button"
              onClick={onFinishEarly}
              className="btn-theme-secondary w-full py-3 min-h-[44px] text-sm font-semibold"
            >
              Завершить по капиталу и забрать коины
            </button>
          )}

          {canRestart && (
            <button
              type="button"
              onClick={onRestart}
              className="btn-theme-surface w-full inline-flex items-center justify-center gap-2 py-3 min-h-[44px] text-sm font-semibold"
            >
              <RotateCcw className="w-4 h-4" />
              Начать заново
            </button>
          )}

          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[42px] theme-muted hover:text-white text-sm"
          >
            <Home className="w-4 h-4" />
            В главное меню
          </button>
        </div>
      </div>
    </div>
  );
}

export function GameOverModal({
  open,
  gameState,
  localPlayerId,
  contained = false,
  onPlayAgain,
  onExitToTitle,
}: {
  open: boolean;
  gameState: MonopolyGameState | null;
  localPlayerId: string;
  contained?: boolean;
  onPlayAgain: () => void;
  onExitToTitle: () => void;
}) {
  if (!open || !gameState) return null;

  const winner = gameState.players.find((p) => p.id === gameState.winnerId);
  const localWon = gameState.winnerId === localPlayerId;
  const reward = computeMatchRewards(gameState, localPlayerId);
  const netWorth = calculateNetWorth(gameState, localPlayerId);
  const byRounds = Boolean(gameState.maxRounds) && gameState.turnNumber > (gameState.maxRounds ?? 0);
  const reason = byRounds
    ? `Сыграно ${gameState.maxRounds} раундов — побеждает самый богатый.`
    : gameState.endedEarly
      ? 'Партия завершена досрочно — победа по капиталу.'
      : 'Все соперники обанкротились.';
  // Standings: the living by net worth, then the bankrupt
  const standings = gameState.players
    .map((p) => ({ p, worth: calculateNetWorth(gameState, p.id) }))
    .sort((a, b) => {
      if (a.p.id === gameState.winnerId) return -1;
      if (b.p.id === gameState.winnerId) return 1;
      if (a.p.bankrupt !== b.p.bankrupt) return a.p.bankrupt ? 1 : -1;
      return b.worth - a.worth;
    });
  const cur = gameState.currencySymbol || 'M';

  return (
    <div
      className={`${
        contained ? 'absolute' : 'fixed'
      } inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-label="Итоги партии"
    >
      {localWon && (
        // celebration: a short burst of confetti behind the card
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 36 }, (_, i) => (
            <span
              key={i}
              className="confetti-piece"
              style={{
                left: `${(i * 37) % 100}%`,
                backgroundColor: ['#22D3EE', '#F472B6', '#FACC15', '#A3E635', '#C084FC'][i % 5],
                animationDelay: `${(i % 9) * 0.12}s`,
                animationDuration: `${2.2 + (i % 5) * 0.35}s`,
              }}
            />
          ))}
        </div>
      )}
      {/* scrolls on short phones instead of cutting off the title and buttons */}
      <div className="relative w-full max-w-md max-h-full overflow-y-auto overscroll-contain theme-surface p-4 sm:p-6 space-y-3 sm:space-y-5 text-center shadow-2xl">
        <div className="space-y-1">
          <div className="text-xs font-semibold theme-accent-text">
            {getEdition(gameState.editionId).name} ·{' '}
            {gameState.mode === 'friends'
              ? 'Рейтинговая партия с друзьями'
              : 'Партия с ботами'}
          </div>
          <h2 className="font-display text-2xl font-bold">
            {localWon ? (byRounds || gameState.endedEarly ? 'Победа по капиталу!' : 'Победа Монополиста!') : 'Партия завершена'}
          </h2>
          <p className="text-sm theme-muted">
            Победитель: <strong className="theme-accent-text">{winner?.name || '—'}</strong>
          </p>
          <p className="text-xs theme-muted">{reason}</p>
        </div>

        {/* Net worth by round */}
        {gameState.worthHistory && Object.values(gameState.worthHistory).some((h) => h.length > 1) && (() => {
          const series = gameState.players.map((p) => ({ p, h: gameState.worthHistory?.[p.id] ?? [] }));
          const len = Math.max(...series.map((x) => x.h.length));
          const all = series.flatMap((x) => x.h);
          const max = Math.max(1, ...all);
          const min = Math.min(...all) * 0.9; // stretch the lines over the chart height
          const W = 320;
          const H = 90;
          const pt = (i: number, v: number) =>
            `${((i / Math.max(1, len - 1)) * W).toFixed(1)},${(H - ((v - min) / Math.max(1, max - min)) * (H - 6) - 3).toFixed(1)}`;
          return (
            <div className="theme-surface-deep rounded-lg p-2" data-testid="worth-chart">
              <div className="text-[10px] theme-muted text-left mb-1">Капитал по раундам</div>
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[90px]" role="img" aria-label="График капитала игроков по раундам">
                {series.map(({ p, h }) =>
                  h.length > 1 ? (
                    <polyline
                      key={p.id}
                      points={h.map((v, i) => pt(i, v)).join(' ')}
                      fill="none"
                      stroke={p.color}
                      strokeWidth={p.id === localPlayerId ? 2.6 : 1.6}
                      strokeLinejoin="round"
                      opacity={p.bankrupt ? 0.45 : 1}
                    />
                  ) : null
                )}
              </svg>
              {/* legend: who is which line */}
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[10px] theme-muted">
                {series.map(({ p }) => (
                  <span key={p.id} className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-[3px] rounded-full" style={{ backgroundColor: p.color }} />
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Final standings */}
        <ol className="space-y-1.5 text-left" data-testid="final-standings">
          {standings.map(({ p, worth }, i) => (
            <li
              key={p.id}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg theme-surface-deep ${
                p.id === localPlayerId ? 'ring-1 ring-[var(--t-accent)]' : ''
              }`}
            >
              <span className="w-6 text-center text-base leading-none">{['🥇', '🥈', '🥉'][i] ?? <span className="font-mono-num text-sm font-bold text-white/80">{i + 1}</span>}</span>
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
              <span className="flex-1 min-w-0">
                <span className="block truncate text-sm font-semibold">{p.name}</span>
                {/* what each player did: rent collected, streets bought, houses built */}
                <span className="block text-[10px] theme-muted truncate">
                  рента {p.matchStats.rentCollected.toLocaleString('ru-RU')} · улиц {p.matchStats.propertiesBought} · домов {p.matchStats.housesBuilt}
                </span>
              </span>
              <span className="font-mono-num text-sm font-bold whitespace-nowrap">
                {p.bankrupt ? <span className="text-rose-300">банкрот</span> : `${worth.toLocaleString('ru-RU')} ${cur}`}
              </span>
            </li>
          ))}
        </ol>

        {/* 3 Tabular-Nums Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 theme-surface-deep">
            <div className="text-[11px] theme-muted">Коины бота</div>
            <div className="font-mono-num text-lg font-bold text-amber-300 mt-1 inline-flex items-center gap-1">
              <Coins className="w-4 h-4" />+{reward.coinsEarned}
            </div>
          </div>
          <div className="p-3 theme-surface-deep">
            <div className="text-[11px] theme-muted">Рейтинг</div>
            {reward.rankedPointsEarned > 0 ? (
              <div className="font-mono-num text-lg font-bold theme-accent-text mt-1 inline-flex items-center gap-1">
                <Trophy className="w-4 h-4" />+{reward.rankedPointsEarned}
              </div>
            ) : (
              // bot matches don't count for the leaderboard: say so instead of a bare +0
              <div className="text-[11px] leading-tight theme-muted mt-1">только в игре с друзьями</div>
            )}
          </div>
          <div className="p-3 theme-surface-deep">
            <div className="text-[11px] theme-muted">Капитал</div>
            <div className="font-mono-num text-lg font-bold mt-1">
              {netWorth.toLocaleString('ru-RU')}
            </div>
          </div>
        </div>

        {gameState.mode === 'bots' && (
          <p className="text-xs theme-muted">
            Коины и сезонные очки зачислены в общий кошелёк. Для очков в глобальной таблице лидеров пригласите друзей!
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="btn-theme-primary flex-1 py-3 min-h-[46px] font-display text-base font-bold whitespace-nowrap"
          >
            Реванш
          </button>
          <button
            type="button"
            onClick={() => {
              const place = standings.findIndex(({ p }) => p.id === localPlayerId) + 1;
              const text = localWon
                ? `Я выиграл партию в «Неон Монополию» с капиталом ${netWorth.toLocaleString('ru-RU')} ${cur}! Сыграем?`
                : `Я занял ${place}-е место в «Неон Монополии». Сыграем?`;
              const url = window.location.origin;
              const tg = (window as unknown as { Telegram?: { WebApp?: { openTelegramLink?: (u: string) => void } } }).Telegram?.WebApp;
              const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
              if (tg?.openTelegramLink) tg.openTelegramLink(share);
              else if (navigator.share) navigator.share({ text, url }).catch(() => {});
              else window.open(share, '_blank', 'noopener');
            }}
            className="btn-theme-surface py-3 px-5 min-h-[46px] text-sm font-semibold whitespace-nowrap"
          >
            Поделиться
          </button>
          <button
            type="button"
            onClick={onExitToTitle}
            className="btn-theme-surface py-3 px-5 min-h-[46px] text-sm font-semibold whitespace-nowrap"
          >
            В меню
          </button>
        </div>
      </div>
    </div>
  );
}
