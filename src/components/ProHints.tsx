/**
 * What a strong player counts in the head, said in plain words at the moment
 * of the decision: who gains from a deal, how dangerous the next throw is,
 * up to what price a street is worth it, when houses pay off. One short line
 * each; nothing is shown when there is nothing to say.
 */
import { Minus, Plus, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { buildPlan, dangerAhead, fairPrice } from '../game/boardMath';
import { evaluateBotTradeDecision, tradeOutlook, type Deal } from '../game/bots';
import { BANK_HOTELS, BANK_HOUSES, countBuildingsInUse } from '../game/monopolyEngine';
import type { MonopolyGameState } from '../game/types';

const fmt = (n: number) => n.toLocaleString('ru-RU');
const percent = (n: number) => `${Math.round(n * 100)}%`;

/** 1 раунд, 2 раунда, 5 раундов. */
export function plural(n: number, one: string, few: string, many: string): string {
  const tens = n % 100;
  const last = n % 10;
  if (last === 1 && tens !== 11) return one;
  return last >= 2 && last <= 4 && (tens < 12 || tens > 14) ? few : many;
}

/** Who gains from a deal and whose colour group it closes; for a bot, what it is going to say. */
export function TradeOutlookHint({
  gameState,
  localPlayerId,
  deal,
  onPaper = false,
}: {
  gameState: MonopolyGameState;
  localPlayerId: string;
  deal: Deal;
  /** On a paper card the inks are darker than on the panels. */
  onPaper?: boolean;
}) {
  const outlook = useMemo(() => tradeOutlook(gameState, deal), [gameState, deal]);
  const iAmFrom = deal.fromPlayerId === localPlayerId;
  const partner = gameState.players.find((p) => p.id === (iAmFrom ? deal.toPlayerId : deal.fromPlayerId));
  if (!partner) return null;
  const mine = iAmFrom ? outlook.from : outlook.to;
  const [before, after] = iAmFrom ? outlook.fromChances : outlook.toChances;
  const [hisBefore, hisAfter] = iAmFrom ? outlook.toChances : outlook.fromChances;
  const myGroup = (iAmFrom ? outlook.completesFrom : outlook.completesTo).length > 0;
  const hisGroup = (iAmFrom ? outlook.completesTo : outlook.completesFrom).length > 0;
  // Both may gain, but a rival who gains far more is the one to fear next
  const lopsided = mine > 0.03 && hisAfter - hisBefore > 0.08 && hisAfter - hisBefore > 2.5 * (after - before);
  const verdict = lopsided
    ? `Вам чуть выгодно, ${partner.name} выиграет больше`
    : mine > 0.03
      ? 'Вам выгодно'
      : mine < -0.03
        ? 'Вам невыгодно'
        : 'Для вас почти без разницы';
  const tone = lopsided ? '' : mine > 0.03 ? 'good' : mine < -0.03 ? 'bad' : '';
  const groups =
    myGroup && hisGroup
      ? 'оба соберут по кварталу'
      : myGroup
        ? 'вы соберёте квартал'
        : hisGroup
          ? `${partner.name} соберёт квартал`
          : '';
  const says =
    iAmFrom && partner.isBot
      ? evaluateBotTradeDecision(gameState, {
          id: '',
          createdAt: 0,
          ...deal,
          offerJailCards: deal.offerJailCards ?? 0,
          requestJailCards: deal.requestJailCards ?? 0,
        })
        ? 'скорее всего согласится'
        : 'скорее всего откажется'
      : '';
  return (
    <div className="rounded-lg theme-surface-deep px-3 py-2 text-[12.5px] leading-snug" data-testid="trade-outlook">
      <div className="font-bold">
        <span style={tone ? { color: `var(--pb-${onPaper ? 'card-' : ''}${tone})` } : undefined}>{verdict}</span>
        {groups && <span>: {groups}</span>}
      </div>
      <div className="theme-muted">
        Шансы на победу: вы {percent(before)} → {percent(after)}, {partner.name} {percent(hisBefore)} → {percent(hisAfter)}
      </div>
      {says && (
        <div className="theme-muted">
          {partner.name} {says}
        </div>
      )}
    </div>
  );
}

/** The one number that matters for the decision the player faces now, or nothing. */
export function DecisionHint({
  gameState,
  localPlayerId,
  quiet = false,
  otherwise = null,
}: {
  gameState: MonopolyGameState;
  localPlayerId: string;
  /** The dice are still rolling: the hint would give the result away. */
  quiet?: boolean;
  /** Shown when there is nothing to warn about. */
  otherwise?: ReactNode;
}) {
  const cur = gameState.currencySymbol || 'M';
  const me = gameState.players.find((p) => p.id === localPlayerId);
  const text = useMemo((): { text: string; bad?: boolean } | null => {
    if (!me || me.bankrupt) return null;
    const auction = gameState.phase === 'awaiting_auction' ? gameState.auction : null;
    if (auction) {
      if (auction.activeBidderIds[auction.turnBidderIndex] !== me.id) return null;
      const limit = fairPrice(gameState, me.id, auction.tileId);
      return { text: `Вам выгодно до ${fmt(limit)} ${cur}`, bad: auction.currentBid >= limit };
    }
    if (gameState.players[gameState.currentPlayerIndex]?.id !== me.id) return null;
    const inJail = me.inJail && gameState.phase === 'awaiting_roll';
    if (!inJail && gameState.phase !== 'awaiting_buy' && gameState.phase !== 'awaiting_end_turn') return null;
    // In jail the question is what waits outside
    const seen = inJail
      ? { ...gameState, players: gameState.players.map((p) => (p.id === me.id ? { ...p, inJail: false } : p)) }
      : gameState;
    const { chance, worst } = dangerAhead(seen, me.id);
    if (!worst) return inJail ? { text: 'Если выйти: ренты рядом нет' } : null;
    return {
      text: `${inJail ? 'Если выйти: риск' : 'Риск ренты'} ${percent(chance)}, до ${fmt(worst.rent)} ${cur}`,
      bad: worst.rent > me.money,
    };
  }, [gameState, me, cur]);
  if (!text || quiet) return <>{otherwise}</>;
  return (
    <span
      className={`truncate font-semibold ${text.bad ? 'pb-text-bad' : 'theme-muted'}`}
      title="Подсказка: что ждёт на следующем броске или сколько стоит отдать за улицу"
      data-testid="decision-hint"
    >
      {text.text}
    </span>
  );
}

/** Houses and hotels still in the bank: when they run out, nobody builds. */
export function BankStockLine({ gameState }: { gameState: MonopolyGameState }) {
  const used = countBuildingsInUse(gameState);
  const houses = Math.max(0, BANK_HOUSES - used.houses);
  const hotels = Math.max(0, BANK_HOTELS - used.hotels);
  return (
    <p className={`text-[12.5px] px-1 ${houses <= 6 ? 'pb-text-warn font-bold' : 'theme-muted'}`} data-testid="bank-stock">
      {houses === 0
        ? 'В банке кончились дома: новые появятся, когда кто-то поставит отель или продаст дом'
        : `В банке ${houses} ${plural(houses, 'дом', 'дома', 'домов')} и ${hotels} ${plural(hotels, 'отель', 'отеля', 'отелей')}${houses <= 6 ? ': скоро кончатся на всех' : ''}`}
    </p>
  );
}

/** What the next step of a colour group costs, what it gives and when it pays off. */
export function BuildPlanLine({
  gameState,
  localPlayerId,
  tileId,
  label,
  onPaper = false,
}: {
  gameState: MonopolyGameState;
  localPlayerId: string;
  tileId: number;
  /** Names the group where several are listed. */
  label?: string;
  onPaper?: boolean;
}) {
  const plan = buildPlan(gameState, localPlayerId, tileId);
  if (!plan) return null;
  return (
    <p className="text-[12px] leading-snug theme-muted px-3 py-1.5" data-testid="build-plan">
      {label && <b>{label}. </b>}
      {plan.level === 5 ? 'Отели на всех улицах' : `По ${plan.level} дома на каждой улице`} за {fmt(plan.cost)}: рента{' '}
      {fmt(plan.rentNow)} → <b style={{ color: `var(--pb-${onPaper ? 'card-' : ''}good)` }}>{fmt(plan.rentThen)}</b>, окупится примерно за {plan.rounds}{' '}
      {plural(plan.rounds, 'раунд', 'раунда', 'раундов')}
    </p>
  );
}

/** One's own bid in an auction: step it or type it. Takes the place of the action buttons. */
export function CustomBid({
  min,
  max,
  step,
  narrow = false,
  onBid,
  onClose,
}: {
  min: number;
  max: number;
  step: number;
  /** No room for one row: the button goes under the number. */
  narrow?: boolean;
  onBid: (amount: number) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(String(min));
  const value = Math.floor(Number(text) || 0);
  const ok = value >= min && value <= max;
  const move = (by: number) => setText(String(Math.min(max, Math.max(min, value + by))));
  const small = 'btn-theme-surface w-11 min-h-[54px] shrink-0 flex items-center justify-center disabled:opacity-40';
  return (
    <form
      className={`flex-1 min-w-0 flex items-stretch gap-1.5 ${narrow ? 'flex-wrap basis-full' : ''}`}
      data-testid="custom-bid"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onBid(value);
      }}
    >
      <button type="button" className={small} onClick={onClose} aria-label="Закрыть свою ставку">
        <X className="w-4 h-4" />
      </button>
      <button type="button" className={small} disabled={value <= min} onClick={() => move(-step)} aria-label={`Меньше на ${step}`}>
        <Minus className="w-4 h-4" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        maxLength={7}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
        onFocus={(e) => e.target.select()}
        aria-label="Ваша ставка"
        aria-invalid={!ok}
        className={`flex-1 min-w-0 min-h-[54px] rounded-lg theme-surface-deep text-center font-mono-num text-[17px] font-bold focus:outline-none ${ok ? '' : 'pb-text-bad'}`}
      />
      <button type="button" className={small} disabled={value + step > max} onClick={() => move(step)} aria-label={`Больше на ${step}`}>
        <Plus className="w-4 h-4" />
      </button>
      <button type="submit" disabled={!ok} className={`btn-theme-primary min-h-[54px] px-3 text-[14px] font-display font-bold whitespace-nowrap disabled:opacity-40 ${narrow ? 'basis-full' : ''}`}>
        {value < min ? `От ${fmt(min)}` : value > max ? 'Мало денег' : 'Поставить'}
      </button>
    </form>
  );
}
