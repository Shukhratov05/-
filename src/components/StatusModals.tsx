import React from 'react';
import { Coins, Home, Play, RotateCcw } from 'lucide-react';
import { getEdition } from '../game/catalog';
import { calculateNetWorth, computeMatchRewards } from '../game/monopolyEngine';
import type { MonopolyGameState } from '../game/types';
import { TokenFigure } from './IconsAndSprites';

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
            Нажмите «Продолжить», чтобы вернуться к доске.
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
      ? 'Партия завершена досрочно, победа по капиталу.'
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
                backgroundColor: ['#DDB05A', '#C23B2E', '#F3E8D0', '#3E8E4E', '#2F6DB5'][i % 5],
                animationDelay: `${(i % 9) * 0.12}s`,
                animationDuration: `${2.2 + (i % 5) * 0.35}s`,
              }}
            />
          ))}
        </div>
      )}
      <div className="paper theme-surface title-deed relative w-full max-w-md max-h-full flex flex-col shadow-2xl animate-deal">
        <div className="deed-inner flex flex-col min-h-0">
          {/* scrolls on short phones; the buttons below stay in sight */}
          <div className="min-h-0 overflow-y-auto overscroll-contain px-3.5 pt-3 pb-3 space-y-3">
            <div className="text-center">
              <div className="text-[12px] theme-muted">
                {getEdition(gameState.editionId).name} · {gameState.mode === 'friends' ? 'партия с друзьями' : 'партия с ботами'}
              </div>
              <h2 className="font-display text-[28px] font-extrabold leading-[1.1] theme-accent-text">
                {localWon ? 'Победа!' : winner ? `Победитель: ${winner.name}` : 'Партия завершена'}
              </h2>
              <p className="text-[13px] theme-muted mt-0.5">{reason}</p>
            </div>

            {/* The first three on the steps, the winner in the middle */}
            <div className="podium" aria-hidden="true">
              {[1, 0, 2].map((place) => {
                const at = standings[place];
                if (!at) return null;
                return (
                  <div key={at.p.id} data-place={place + 1}>
                    <span className="podium-figure relative block w-0 h-0 mx-auto" style={{ animationDelay: `${(2 - place) * 180}ms` }}>
                      <TokenFigure tokenId={at.p.equipped.token} color={at.p.color} height={place === 0 ? 108 : 76} />
                    </span>
                    <span className="podium-step font-display">{place + 1}</span>
                  </div>
                );
              })}
            </div>

            {/* Final standings */}
            <ol data-testid="final-standings">
              {standings.map(({ p, worth }, i) => (
                <li key={p.id} className="deed-row py-1" data-mine={p.id === localPlayerId || undefined}>
                  <div className="leader-row text-[15px]">
                    <span className="min-w-0 flex items-baseline gap-1.5">
                      <span className="w-4 font-mono-num theme-muted">{i + 1}</span>
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                      <b className="truncate">{p.id === localPlayerId ? 'Вы' : p.name}</b>
                    </span>
                    <b className="font-mono-num">{p.bankrupt ? <span className="text-[var(--pb-card-bad)]">банкрот</span> : `${worth.toLocaleString('ru-RU')} ${cur}`}</b>
                  </div>
                  {/* what each player did: rent collected, streets bought, houses built */}
                  <div className="pl-[38px] text-[12px] theme-muted leading-tight">
                    рента {p.matchStats.rentCollected.toLocaleString('ru-RU')} · улиц {p.matchStats.propertiesBought} · домов {p.matchStats.housesBuilt}
                  </div>
                </li>
              ))}
            </ol>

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
                <div data-testid="worth-chart">
                  <div className="text-[13px] font-bold">Как рос капитал</div>
                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[90px] border-b border-l border-[var(--t-border-strong)]" preserveAspectRatio="none" role="img" aria-label="График капитала игроков по раундам">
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
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[12px] theme-muted">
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

            <p className="text-center text-[13px] leading-snug border-t border-[var(--t-border)] pt-2.5">
              <b className="text-[17px] theme-accent-text inline-flex items-center gap-1 align-baseline">
                <Coins className="w-4 h-4 self-center" />+{reward.coinsEarned}
              </b>{' '}
              коинов в кошелёк
              {reward.rankedPointsEarned > 0 ? (
                <>
                  {' '}
                  · <b className="text-[17px] theme-accent-text">+{reward.rankedPointsEarned}</b> к рейтингу
                </>
              ) : (
                // bot matches don't count for the leaderboard: say so instead of a bare +0
                <span className="block text-[12px] theme-muted">Очки рейтинга дают партии с друзьями</span>
              )}
            </p>
          </div>

          <div className="shrink-0 grid grid-cols-2 [@media(max-height:480px)]:grid-cols-4 gap-2 p-3 border-t border-[var(--t-border-strong)]">
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="col-span-2 btn-theme-primary min-h-[50px] font-display text-[17px] font-bold whitespace-nowrap"
            >
              Реванш
            </button>
            <button
              type="button"
              onClick={() => {
                const place = standings.findIndex(({ p }) => p.id === localPlayerId) + 1;
                const text = localWon
                  ? `Я выиграл партию в «Квартал» с капиталом ${netWorth.toLocaleString('ru-RU')} ${cur}! Сыграем?`
                  : `Я занял ${place}-е место в игре «Квартал». Сыграем?`;
                const url = window.location.origin;
                const tg = (window as unknown as { Telegram?: { WebApp?: { openTelegramLink?: (u: string) => void } } }).Telegram?.WebApp;
                const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
                if (tg?.openTelegramLink) tg.openTelegramLink(share);
                else if (navigator.share) navigator.share({ text, url }).catch(() => {});
                else window.open(share, '_blank', 'noopener');
              }}
              className="btn-theme-surface min-h-[46px] text-[14px] font-bold whitespace-nowrap"
            >
              Поделиться
            </button>
            <button
              type="button"
              onClick={onExitToTitle}
              className="btn-theme-surface min-h-[46px] text-[14px] font-bold whitespace-nowrap"
            >
              В меню
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
