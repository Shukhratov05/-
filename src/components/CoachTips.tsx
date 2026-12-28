import { Lightbulb, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

/**
 * One-time tips for new players, shown when the situation first comes up
 * in a match (first roll, first free street, first full colour group...).
 * Each tip is shown once; "Без подсказок" turns them all off.
 */

export type CoachTipId =
  | 'roll'
  | 'buy'
  | 'end_turn'
  | 'build'
  | 'trade'
  | 'jail'
  | 'debt'
  | 'auction';

export const COACH_TIPS: Record<CoachTipId, { title: string; text: string }> = {
  roll: {
    title: 'Ваш ход',
    text: 'Нажмите «Бросить кубики». Фишка пройдёт столько клеток, сколько выпало. Дубль — ещё один бросок.',
  },
  buy: {
    title: 'Свободная улица',
    text: '«Купить» — улица ваша, и с соперников, вставших на неё, будет рента. «Аукцион» — её разыграют все игроки.',
  },
  end_turn: {
    title: 'Конец хода',
    text: 'Если делать больше нечего, ход закончится сам через пару секунд. Можно нажать «Готово» сразу.',
  },
  build: {
    title: 'Весь квартал ваш!',
    text: 'Откройте «Строить»: дома и отель поднимают ренту в разы. Стройте равномерно по всем улицам квартала.',
  },
  trade: {
    title: 'Торг',
    text: 'Не хватает улицы до квартала? «Торг» — предложите обмен улицами или доплату другому игроку.',
  },
  jail: {
    title: 'Тюрьма',
    text: 'Выйти можно дублем, штрафом 500 или картой «Выход из тюрьмы». Рента с ваших улиц идёт и в тюрьме.',
  },
  debt: {
    title: 'Не хватает денег',
    text: 'Продайте дома или заложите улицы в «Заложить», чтобы закрыть долг. Иначе — банкротство.',
  },
  auction: {
    title: 'Аукцион',
    text: 'Ставьте больше соперников или пасуйте. Улица уйдёт тому, кто дал больше всех.',
  },
};

const STORAGE_KEY = 'neon_coach_tips';

interface CoachState {
  off: boolean;
  seen: CoachTipId[];
}

function load(): CoachState {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && Array.isArray(raw.seen)) return { off: raw.off === true, seen: raw.seen };
  } catch {
    /* storage unavailable */
  }
  return { off: false, seen: [] };
}

function save(state: CoachState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* private mode: tips come back next time */
  }
}

/** Which tips are still to show, and how to mark them. */
export function useCoachTips() {
  const [state, setState] = useState<CoachState>(load);
  const isPending = useCallback((id: CoachTipId) => !state.off && !state.seen.includes(id), [state]);
  const markSeen = useCallback((id: CoachTipId) => {
    setState((prev) => {
      if (prev.seen.includes(id)) return prev;
      const next = { ...prev, seen: [...prev.seen, id] };
      save(next);
      return next;
    });
  }, []);
  const turnOff = useCallback(() => {
    setState((prev) => {
      const next = { ...prev, off: true };
      save(next);
      return next;
    });
  }, []);
  return { isPending, markSeen, turnOff };
}

export function CoachTipCard({
  tipId,
  onDismiss,
  onTurnOff,
  raised = false,
  inline = false,
}: {
  tipId: CoachTipId;
  /** Part of the turn panel (phones held upright) instead of floating over the board. */
  inline?: boolean;
  /** The turn panel under the board is taller (buy, auction): sit higher on phones. */
  raised?: boolean;
  onDismiss: () => void;
  onTurnOff: () => void;
}) {
  const tip = COACH_TIPS[tipId];
  // Gone by itself after a while: a tip should never sit on the board
  useEffect(() => {
    const t = setTimeout(onDismiss, 8000);
    return () => clearTimeout(t);
  }, [tipId, onDismiss]);
  return (
    <div
      role="status"
      data-testid="coach-tip"
      data-tip={tipId}
      style={inline ? undefined : { ['--coach-bottom' as string]: raised ? '300px' : '216px' }}
      className={inline ? 'theme-surface-deep border border-[var(--t-accent)]/40 rounded-lg px-2.5 py-1 animate-pop-in' : 'fixed z-40 left-3 right-3 bottom-[var(--coach-bottom,216px)] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[380px] sm:bottom-28 [@media(max-height:520px)]:left-[176px] [@media(max-height:520px)]:translate-x-0 [@media(max-height:520px)]:bottom-[76px] [@media(max-height:520px)]:w-[300px] theme-surface border border-[var(--t-accent)]/50 rounded-lg shadow-xl px-2.5 py-1.5 animate-pop-in'}
    >
      <div className="flex items-center gap-2">
        <Lightbulb className="w-4 h-4 shrink-0 theme-accent-text" />
        <p className="min-w-0 flex-1 text-[11px] leading-snug theme-muted">
          <span className="font-bold text-white">{tip.title}.</span> {tip.text}{' '}
          <button type="button" onClick={onTurnOff} className="underline underline-offset-2 hover:text-white">
            Без подсказок
          </button>
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Закрыть подсказку"
          className="w-10 h-10 flex items-center justify-center rounded-lg theme-muted hover:text-white shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
