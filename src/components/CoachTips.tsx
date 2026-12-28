import { Lightbulb, X } from 'lucide-react';
import { useCallback, useState } from 'react';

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
    text: 'Выйти можно дублем, залогом или картой «Выход из тюрьмы». Рента с ваших улиц идёт и в тюрьме.',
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
}: {
  tipId: CoachTipId;
  onDismiss: () => void;
  onTurnOff: () => void;
}) {
  const tip = COACH_TIPS[tipId];
  return (
    <div
      role="status"
      data-testid="coach-tip"
      data-tip={tipId}
      className="fixed z-40 left-3 right-3 bottom-[200px] sm:bottom-auto sm:left-auto sm:right-6 sm:top-24 sm:w-[360px] [@media(max-height:520px)]:top-2 [@media(max-height:520px)]:bottom-auto theme-surface border border-[var(--t-accent)]/60 rounded-xl shadow-2xl p-3 animate-pop-in"
    >
      <div className="flex items-start gap-2.5">
        <Lightbulb className="w-5 h-5 shrink-0 mt-0.5 theme-accent-text" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-white">{tip.title}</div>
          <p className="text-xs theme-muted leading-snug mt-0.5">{tip.text}</p>
          <div className="flex items-center gap-2 mt-2">
            <button
              type="button"
              onClick={onDismiss}
              className="btn-theme-primary px-4 min-h-[40px] text-xs font-bold"
            >
              Понятно
            </button>
            <button
              type="button"
              onClick={onTurnOff}
              className="px-2 min-h-[40px] text-[11px] theme-muted hover:text-white underline underline-offset-2"
            >
              Без подсказок
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Закрыть подсказку"
          className="w-9 h-9 -mr-1 -mt-1 flex items-center justify-center rounded-lg theme-muted hover:text-white shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
