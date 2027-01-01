/**
 * How the bots play. Three levels:
 *  - easy «Новичок»: saves its money, builds late, judges a trade by the prices
 *    on the cards and may hand the partner a whole colour without noticing;
 *  - normal «Делец»: bids and builds with a fixed cash cushion, knows what a
 *    whole colour group is worth, asks for the last street of its colours;
 *  - hard «Магнат»: weighs every decision by the table as a whole (see
 *    positionStrength): goes for three houses, mortgages lone streets to get
 *    them, keeps as much cash as the next throws may cost, bids to block,
 *    sits in jail when the board is dangerous, holds on to scarce houses.
 * People and bots are treated alike: the same prices, the same questions.
 * Bots see only what every player sees: never the card order or future dice.
 */
import { JAIL_BAIL, JAIL_TILE_ID, getBoardTiles, getEdition } from './catalog.ts';
import {
  cheapestWayToRaiseCash,
  copyTable,
  dangerAhead,
  getBoardSets,
  hitChance,
  horizonRounds,
  rentAtLevel,
  tilesOfSet,
  viewTable,
  winShares,
  type TableView,
} from './boardMath.ts';
import {
  BANK_HOUSES,
  acceptTrade,
  buildHouse,
  buildHouseRound,
  buyCurrentProperty,
  countBuildingsInUse,
  declineCurrentProperty,
  declineTrade,
  endTurn,
  getBuildBlockReason,
  groupHasBuildings,
  mortgagedStreetsFee,
  passAuction,
  payJailBail,
  placeAuctionBid,
  proposeTrade,
  rollDiceAndMove,
  toggleMortgage,
  useJailFreeCard,
  type ProposeTradeInput,
} from './monopolyEngine.ts';
import type { BoardTile, BotLevel, GamePlayer, MonopolyGameState, TradeOffer } from './types.ts';

export type BotActionType =
  | { type: 'jail_card' }
  | { type: 'jail_bail' }
  | { type: 'roll' }
  | { type: 'buy' }
  | { type: 'decline' }
  | { type: 'auction_bid'; playerId: string; amount: number }
  | { type: 'auction_pass'; playerId: string }
  | { type: 'trade_accept'; playerId: string }
  | { type: 'trade_propose'; playerId: string }
  | { type: 'trade_decline'; playerId: string }
  /** Turns an offer down and names the bot's own price for the same streets. */
  | { type: 'trade_counter'; playerId: string }
  | { type: 'build'; tileId: number }
  /** One house on every street of the colour at once. */
  | { type: 'build_round'; tileId: number }
  /** Mortgage a street, or redeem it if it is mortgaged. */
  | { type: 'mortgage'; tileId: number }
  | { type: 'end_turn' };

interface BotTuning {
  /** Cash cushion against the standard one (15% of the starting money). */
  reserve: number;
  /** Auction ceiling against the street's price. */
  auction: number;
  /** How much better off a deal must leave the bot (share of its chances). */
  margin: number;
  /** How many times more than the bot the partner may gain from a deal the bot agrees to. */
  yields: number;
  /** What its own offers leave the partner against the bot's own gain: 1 = an equal split. */
  split: number;
  /** Rounds between two offers for the same street. */
  repeat: number;
  /** Rounds a bot waits after its own offer before it makes another one. */
  pause: number;
  /** First round with offers: before it everybody is busy buying from the bank (halved after a fast start). */
  opens: number;
  /** Asks only for what completes a colour, not for its second street. */
  lastOnly: boolean;
}

/**
 * Found by playing thousands of matches with models of people in one seat: a
 * beginner should win two matches in five against three «Новичок», a casual
 * player about one in four to one in three against «Делец» (an even share is
 * one in four) and one in twelve to one in six against «Магнат».
 */
const BOT_LEVEL_TUNING: Record<BotLevel, BotTuning> = {
  easy: { reserve: 1.6, auction: 0.6, margin: 0, yields: 0, split: 0, repeat: 8, pause: 5, opens: 8, lastOnly: true },
  normal: { reserve: 1.4, auction: 1, margin: 0.03, yields: 3, split: 1.2, repeat: 6, pause: 3, opens: 6, lastOnly: true },
  hard: { reserve: 0.5, auction: 1.1, margin: 0.015, yields: 1.3, split: 0.8, repeat: 4, pause: 1, opens: 4, lastOnly: false },
};

const levelOf = (state: Pick<MonopolyGameState, 'botLevel'>): BotLevel =>
  state.botLevel === 'easy' || state.botLevel === 'hard' ? state.botLevel : 'normal';
const botTuning = (state: Pick<MonopolyGameState, 'botLevel'>) => BOT_LEVEL_TUNING[levelOf(state)];

/** Fixed cash cushion: 15% of the starting money, at least 1 500 (scaled by level). */
function botCashReserve(state: MonopolyGameState): number {
  const start = state.startingMoney ?? getEdition(state.editionId).startingMoney;
  return Math.round(Math.max(1500, start * 0.15) * botTuning(state).reserve);
}

/** Whether two streets of the same colour (or more) are already the player's. */
function ownsInGroup(state: MonopolyGameState, tileId: number, playerId: string): boolean {
  const tiles = getBoardTiles(state.editionId);
  const tile = tiles[tileId];
  return tile.kind === 'property' && tilesOfSet(tiles, tile).some((t) => state.ownership[t.id]?.ownerId === playerId);
}

/**
 * The strong player's cushion: enough for nine throws out of ten, less what
 * lone streets could raise if it came to that.
 */
function dangerReserve(state: MonopolyGameState, playerId: string): number {
  const { hits, expected } = dangerAhead(state, playerId, true);
  let tail = 0;
  let need = 0;
  for (const h of hits) {
    tail += h.chance;
    if (tail > 0.1) {
      need = h.rent;
      break;
    }
  }
  need = Math.max(need, expected * 1.5);
  const tiles = getBoardTiles(state.editionId);
  let spare = 0;
  for (const [key, own] of Object.entries(state.ownership)) {
    const tile = tiles[Number(key)];
    if (own.ownerId !== playerId || own.mortgaged) continue;
    if (!tilesOfSet(tiles, tile).every((t) => state.ownership[t.id]?.ownerId === playerId)) spare += tile.price * 0.5;
  }
  return Math.max(300, Math.round(need - spare * 0.5));
}

/* ---------- trades ---------- */

export type Deal = Pick<
  TradeOffer,
  'fromPlayerId' | 'toPlayerId' | 'offerTileIds' | 'requestTileIds' | 'offerMoney' | 'requestMoney'
> & { offerJailCards?: number; requestJailCards?: number };

/** The table after the deal. */
function tableAfter(state: MonopolyGameState, before: TableView, deal: Deal): TableView {
  const v = copyTable(before);
  const from = v.ids.indexOf(deal.fromPlayerId);
  const to = v.ids.indexOf(deal.toPlayerId);
  for (const id of deal.offerTileIds) v.owner[id] = to;
  for (const id of deal.requestTileIds) v.owner[id] = from;
  const cash = deal.requestMoney - deal.offerMoney;
  v.money[from] += cash - mortgagedStreetsFee(state, deal.requestTileIds);
  v.money[to] -= cash + mortgagedStreetsFee(state, deal.offerTileIds);
  const passes = (deal.requestJailCards ?? 0) - (deal.offerJailCards ?? 0);
  v.passes[from] += passes;
  v.passes[to] -= passes;
  return v;
}

export interface TradeOutlook {
  /** Change of each side's chances: 0.1 = ten percent better than before. */
  from: number;
  to: number;
  /** Chances to win (0-1) before and after the deal. */
  fromChances: [number, number];
  toChances: [number, number];
  /** Colour groups the deal completes, as a tile of the group. */
  completesFrom: number[];
  completesTo: number[];
}

/** Who gains from a deal, and whose colour group it closes. Works for any two players. */
export function tradeOutlook(state: MonopolyGameState, deal: Deal): TradeOutlook {
  const before = viewTable(state);
  const after = tableAfter(state, before, deal);
  const a = winShares(before);
  const b = winShares(after);
  const from = before.ids.indexOf(deal.fromPlayerId);
  const to = before.ids.indexOf(deal.toPlayerId);
  const closes = (seat: number) =>
    before.sets.groups
      .filter((g) => g.every((id) => after.owner[id] === seat) && !g.every((id) => before.owner[id] === seat))
      .map((g) => g[0]);
  const gain = (seat: number) => (seat < 0 || !a[seat] ? 0 : b[seat] / a[seat] - 1);
  const chances = (seat: number): [number, number] => [a[seat] ?? 0, b[seat] ?? 0];
  return {
    from: gain(from),
    to: gain(to),
    fromChances: chances(from),
    toChances: chances(to),
    completesFrom: closes(from),
    completesTo: closes(to),
  };
}

/**
 * What a beginner sees: prices on the cards, and that the last street of a
 * colour is worth more, above all when it goes to somebody else. Giving a
 * street always counts for at least as much as getting it did, so nobody can
 * earn by selling a street to the bot and buying it back.
 */
function faceValue(state: MonopolyGameState, tileIds: number[], giverId: string, receiverId: string, giving: boolean): number {
  const tiles = getBoardTiles(state.editionId);
  return tileIds.reduce((sum, id) => {
    const tile = tiles[id];
    const price = state.ownership[id]?.mortgaged ? tile.price * 0.5 : tile.price;
    const set = tile.kind === 'property' ? tilesOfSet(tiles, tile) : [];
    const closes = set.length > 0 && set.every((t) => tileIds.includes(t.id) || state.ownership[t.id]?.ownerId === receiverId);
    const breaks = set.length > 0 && set.every((t) => state.ownership[t.id]?.ownerId === giverId);
    return sum + price * (giving && (closes || breaks) ? 2 : closes ? 1.5 : 1);
  }, 0);
}

/**
 * Does the bot take the deal? It must come out of it with better chances than
 * before, and not make the partner far stronger in return: the last street of
 * a winning group does not go for a small gain, whoever asks.
 */
export function evaluateBotTradeDecision(state: MonopolyGameState, offer: TradeOffer): boolean {
  const gets = offer.offerMoney + offer.offerJailCards * 500;
  const gives = offer.requestMoney + offer.requestJailCards * 500;
  const getsAll = gets + faceValue(state, offer.offerTileIds, offer.fromPlayerId, offer.toPlayerId, false);
  const givesAll = gives + faceValue(state, offer.requestTileIds, offer.toPlayerId, offer.fromPlayerId, true);
  if (givesAll <= 0) return getsAll > 0;
  if (getsAll <= 0) return false;
  if (levelOf(state) === 'easy') return getsAll >= givesAll;
  const { margin, yields } = botTuning(state);
  return agrees(tradeOutlook(state, offer), margin, yields);
}

/** The receiver's side of a deal: a real gain, and a fair part of what the two win from the others. */
function agrees(outlook: TradeOutlook, margin: number, yields: number): boolean {
  const mine = outlook.toChances[1] - outlook.toChances[0];
  const his = outlook.fromChances[1] - outlook.fromChances[0];
  return outlook.to >= margin && his <= mine * yields;
}

/** Last search result per state: the server asks for the same decision several times per step. */
const proposalMemo = new WeakMap<MonopolyGameState, { key: string; deal: ProposeTradeInput | null }>();

/** Round of an earlier offer, kept in `botTradeAttempts` under this key. */
const lastOffer = (state: MonopolyGameState, key: string) => state.botTradeAttempts?.[key] ?? -99;

/**
 * A deal the bot wants to make: streets that complete or build up its colour
 * group against a street the partner needs and cash either way, priced so
 * that both come out ahead. People and bots are asked on the same terms. A
 * bot does not come back for the same street for a few rounds.
 */
export function findBotTradeProposal(state: MonopolyGameState, botId: string): ProposeTradeInput | null {
  const bot = state.players.find((p) => p.id === botId && !p.bankrupt);
  const { pause, opens } = botTuning(state);
  if (!bot || state.pendingTrade || state.turnNumber < (state.fastStart ? opens / 2 : opens)) return null;
  // One offer a round at the whole table, so that a person can follow who trades what
  if (lastOffer(state, 'table') === state.turnNumber || state.turnNumber - lastOffer(state, `turn:${botId}`) < pause) return null;
  const key = `${botId}|${state.turnNumber}|${state.botLevel}|${state.players.map((p) => p.money).join()}|${JSON.stringify(state.ownership)}|${JSON.stringify(state.botTradeAttempts ?? null)}`;
  const memo = proposalMemo.get(state);
  if (memo?.key === key) return memo.deal;
  const deal = levelOf(state) === 'easy' ? simpleDeal(state, bot) : searchDeal(state, bot);
  proposalMemo.set(state, { key, deal });
  return deal;
}

/** Rounds a person is left alone after the first offer of a bot, whoever made it; each next one adds a round. */
const PERSON_OFFER_GAP = 3;

/**
 * May this bot ask that rival for the street now? A person is asked rarely,
 * for one street by one bot at a time, and after every no the pause before
 * the next question about that street gets longer.
 */
function mayAsk(state: MonopolyGameState, bot: GamePlayer, rival: GamePlayer, tileId: number): boolean {
  const since = (key: string) => state.turnNumber - lastOffer(state, key);
  const { repeat } = botTuning(state);
  if (since(`${bot.id}:${tileId}`) < repeat) return false;
  if (rival.isBot) return true;
  const times = (key: string) => state.botTradeAttempts?.[`times:${key}`] ?? 0;
  return (
    since(`person:${rival.id}`) >= PERSON_OFFER_GAP - 1 + times(rival.id) &&
    since(`asked:${rival.id}:${tileId}`) >= repeat * times(`${rival.id}:${tileId}`)
  );
}

/**
 * The most a bot names for streets, whatever its sums say: a person stops
 * believing a price far over the card. The fixed part is for the cheap
 * colours, whose last street is worth several times its card.
 */
const priceCap = (tiles: BoardTile[], ids: number[]) => (ids.length ? 2500 + ids.reduce((sum, id) => sum + tiles[id].price * 2, 0) : 0);

/** How much better a deal with another bot must be to be made before one with a person. */
const PERSON_FIRST = 1.3;

function searchDeal(state: MonopolyGameState, bot: GamePlayer): ProposeTradeInput | null {
  const view = viewTable(state);
  const me = view.ids.indexOf(bot.id);
  const { groups, tiles } = view.sets;
  const tradable = (id: number) => !groupHasBuildings(state, id);
  const now = winShares(view);
  const reserve = Math.max(300, levelOf(state) === 'hard' ? dangerReserve(state, bot.id) * 0.6 : botCashReserve(state) * 0.6);
  const { margin, split, lastOnly } = botTuning(state);

  // Two bots swapping streets that close nothing look like a plot to the person watching:
  // between themselves they only make deals that complete a colour for one of them
  const closes = (him: number, want: number[], give: number[]) =>
    groups.some((g) => {
      const whole = (who: number, gets: number[]) => g.some((id) => gets.includes(id)) && g.every((id) => gets.includes(id) || view.owner[id] === who);
      return whole(me, want) || whole(him, give);
    });

  const ideas: Array<{ deal: ProposeTradeInput; surplus: number }> = [];
  for (const rival of state.players) {
    if (rival.id === bot.id || rival.bankrupt) continue;
    const him = view.ids.indexOf(rival.id);
    // Wanted: the rival's streets in the colours the bot has started
    const wants = groups
      .filter((g) => g.some((id) => view.owner[id] === me) && (!lastOnly || g.every((id) => view.owner[id] === me || view.owner[id] === him)))
      .map((g) => g.filter((id) => view.owner[id] === him))
      .filter((ids) => ids.length > 0 && ids.every(tradable) && mayAsk(state, bot, rival, ids[0]));
    if (!wants.length) continue;
    // To give: nothing but cash, or the bot's streets in a colour the rival has started
    const gives: number[][] = [[]];
    for (const g of groups) {
      const mine = g.filter((id) => view.owner[id] === me);
      if (mine.length && mine.every(tradable) && g.some((id) => view.owner[id] === him)) gives.push(mine);
    }
    for (const id of view.sets.stations.concat(view.sets.utilities)) {
      if (view.owner[id] === me) {
        gives.push([id]);
        break;
      }
    }
    for (const want of wants) {
      for (const give of gives) {
        if (give.some((id) => tiles[id].group && tiles[id].group === tiles[want[0]].group)) continue;
        if (rival.isBot && !closes(him, want, give)) continue;
        const deal: ProposeTradeInput = {
          fromPlayerId: bot.id,
          toPlayerId: rival.id,
          offerTileIds: give,
          requestTileIds: want,
          offerMoney: 0,
          requestMoney: 0,
        };
        const after = winShares(tableAfter(state, view, deal));
        // Only deals that leave the two of them, taken together, stronger at the table
        const surplus = after[me] + after[him] - now[me] - now[him];
        // of two deals about as good, the one with the person at the table
        if (surplus > 0.004) ideas.push({ deal, surplus: rival.isBot ? surplus : surplus * PERSON_FIRST });
      }
    }
  }
  ideas.sort((a, b) => b.surplus - a.surplus);

  let best: ProposeTradeInput | null = null;
  let bestGain = margin * now[me];
  for (const { deal } of ideas.slice(0, 5)) {
    const rival = state.players.find((p) => p.id === deal.toPlayerId)!;
    const him = view.ids.indexOf(rival.id);
    const withCash = (cash: number): ProposeTradeInput => ({
      ...deal,
      offerMoney: Math.max(0, cash),
      requestMoney: Math.max(0, -cash),
    });
    const gains = (cash: number) => {
      const s = winShares(tableAfter(state, view, withCash(cash)));
      return { him: s[him] - now[him], me: s[me] - now[me] };
    };
    // The least cash that splits the gain as the bot likes it (negative: the partner pays)
    const pleases = (cash: number) => {
      const g = gains(cash);
      return g.him >= now[him] * 0.04 && g.him >= g.me * split;
    };
    const cash = leastCash(
      -Math.min(rival.money * 0.6, priceCap(tiles, deal.offerTileIds)),
      Math.min(bot.money - reserve, priceCap(tiles, deal.requestTileIds)),
      pleases
    );
    if (cash === null) continue;
    const gain = gains(cash).me * (rival.isBot ? 1 : PERSON_FIRST);
    if (gain > bestGain) {
      best = withCash(cash);
      bestGain = gain;
    }
  }
  return best;
}

/** The least sum between the two (in 50s) that is enough, or null when even the most is not. */
function leastCash(from: number, to: number, enough: (cash: number) => boolean): number | null {
  let low = Math.ceil(from / 50);
  let high = Math.floor(to / 50);
  if (high < low || !enough(high * 50)) return null;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (enough(mid * 50)) high = mid;
    else low = mid + 1;
  }
  return high * 50;
}

/**
 * A beginner's offer for the last street of a colour, by the prices on the
 * cards alone: a street to match, topped up with cash, or one and a half
 * prices. It likes to offer what the partner collects and does not notice
 * when that closes the partner's colour: the mistake a beginner makes.
 */
function simpleDeal(state: MonopolyGameState, bot: GamePlayer): ProposeTradeInput | null {
  const { groups, tiles } = getBoardSets(state.editionId);
  const ownerOf = (id: number) => state.ownership[id]?.ownerId;
  for (const g of groups) {
    const missing = g.filter((id) => ownerOf(id) !== bot.id);
    const owner = state.players.find((p) => p.id === ownerOf(missing[0]));
    if (missing.length !== 1 || !owner || groupHasBuildings(state, missing[0]) || !mayAsk(state, bot, owner, missing[0])) continue;
    const price = tiles[missing[0]].price;
    const purse = bot.money - botCashReserve(state) * 0.5;
    const his = (set: number[]) => set.filter((id) => ownerOf(id) === owner.id).length / set.length;
    // A street of its own it has no plans for, no dearer than what it asks and not too far below
    const [spare] = groups
      .filter((set) => set !== g && his(set) > 0 && set.filter((id) => ownerOf(id) === bot.id).length === 1)
      .sort((a, b) => his(b) - his(a))
      .map((set) => set.find((id) => ownerOf(id) === bot.id)!)
      .filter((id) => tiles[id].price <= price * 1.2 && price * 1.2 - tiles[id].price <= purse);
    if (spare === undefined && purse < price * 1.5) continue;
    return {
      fromPlayerId: bot.id,
      toPlayerId: owner.id,
      offerTileIds: spare === undefined ? [] : [spare],
      requestTileIds: missing,
      offerMoney: Math.round((spare === undefined ? price * 1.5 : price * 1.2 - tiles[spare].price) / 50) * 50,
      requestMoney: 0,
    };
  }
  return null;
}

/** The bot makes its trade offer (see findBotTradeProposal) and remembers it. */
export function botProposeTrade(prevState: MonopolyGameState, botId: string): MonopolyGameState {
  const input = findBotTradeProposal(prevState, botId);
  if (!input) return prevState;
  const next = proposeTrade(prevState, input);
  const marked = next === prevState ? { ...prevState } : next;
  const round = marked.turnNumber;
  const before = marked.botTradeAttempts ?? {};
  const { toPlayerId, requestTileIds } = input;
  const person = !marked.players.find((p) => p.id === toPlayerId)?.isBot;
  marked.botTradeAttempts = {
    ...before,
    table: round,
    [`turn:${botId}`]: round,
    [`${botId}:${requestTileIds[0]}`]: round,
  };
  if (person) {
    marked.botTradeAttempts[`person:${toPlayerId}`] = round;
    marked.botTradeAttempts[`times:${toPlayerId}`] = (before[`times:${toPlayerId}`] ?? 0) + 1;
    for (const id of requestTileIds) {
      marked.botTradeAttempts[`asked:${toPlayerId}:${id}`] = round;
      marked.botTradeAttempts[`times:${toPlayerId}:${id}`] = (before[`times:${toPlayerId}:${id}`] ?? 0) + 1;
    }
  }
  return marked;
}

/**
 * Instead of a bare no to a person: the same streets for the cash at which the
 * bot would agree. Once a round for each person, and only when they still gain.
 */
export function findCounterOffer(state: MonopolyGameState, offer: TradeOffer): ProposeTradeInput | null {
  const person = state.players.find((p) => p.id === offer.fromPlayerId);
  const bot = state.players.find((p) => p.id === offer.toPlayerId);
  if (!person || !bot || person.isBot || levelOf(state) === 'easy') return null;
  if (!offer.requestTileIds.length || lastOffer(state, `counter:${bot.id}:${person.id}`) === state.turnNumber) return null;
  const { margin, yields } = botTuning(state);
  const tiles = getBoardTiles(state.editionId);
  const paying = (cash: number): TradeOffer => ({ ...offer, offerMoney: Math.max(0, cash), requestMoney: Math.max(0, -cash) });
  const cash = leastCash(
    offer.offerMoney - offer.requestMoney,
    Math.min(person.money, priceCap(getBoardTiles(state.editionId), offer.requestTileIds)),
    (sum) => agrees(tradeOutlook(state, paying(sum)), margin, yields)
  );
  if (cash === null || tradeOutlook(state, paying(cash)).from < 0.03) return null;
  return {
    fromPlayerId: bot.id,
    toPlayerId: person.id,
    offerTileIds: offer.requestTileIds,
    requestTileIds: offer.offerTileIds,
    offerMoney: Math.max(0, -cash),
    requestMoney: Math.max(0, cash),
    offerJailCards: offer.requestJailCards,
    requestJailCards: offer.offerJailCards,
  };
}

/** The bot turns the offer down and names its own price (see findCounterOffer). */
function botCounterOffer(state: MonopolyGameState, botId: string): MonopolyGameState {
  const counter = state.pendingTrade && findCounterOffer(state, state.pendingTrade);
  const declined = declineTrade(state, botId);
  if (!counter) return declined;
  const next = proposeTrade(declined, counter);
  next.botTradeAttempts = { ...(next.botTradeAttempts ?? {}), [`counter:${botId}:${counter.toPlayerId}`]: next.turnNumber };
  return next;
}

/* ---------- one's own turn ---------- */

/** Rent per round that one more step on this street brings; houses 1-2 are judged by the jump to three. */
function houseWorth(state: MonopolyGameState, tileId: number, rivals: number): number {
  const tile = getBoardTiles(state.editionId)[tileId];
  const now = state.ownership[tileId].houses;
  const goal = Math.max(3, now + 1);
  return (rivals * hitChance(tileId) * (rentAtLevel(state, tile, goal) - rentAtLevel(state, tile, now))) / (goal - now);
}

/** A house on this street, or on the whole colour at once while the cushion allows it: nobody likes to watch nine single houses. */
function buildStep(state: MonopolyGameState, player: GamePlayer, tileId: number, reserve: number): BotActionType {
  const tiles = getBoardTiles(state.editionId);
  const group = tilesOfSet(tiles, tiles[tileId]);
  const even = group.every((t) => state.ownership[t.id].houses === state.ownership[tileId].houses);
  return { type: even && player.money - group.length * (tiles[tileId].houseCost ?? 0) >= reserve ? 'build_round' : 'build', tileId };
}

/** The strong player's investment: houses, or the mortgage that pays for them, or a redeemed street. */
function investHard(state: MonopolyGameState, player: GamePlayer): BotActionType | null {
  const { tiles, groups } = getBoardSets(state.editionId);
  const rivals = state.players.filter((p) => !p.bankrupt && p.id !== player.id);
  const reserve = dangerReserve(state, player.id);
  const rounds = horizonRounds(state);
  const mine = groups.filter((g) => g.every((id) => state.ownership[id]?.ownerId === player.id));
  // Houses the rivals still need: then four houses on a street are better than a hotel that frees them
  const rivalNeeds = groups.some(
    (g) =>
      rivals.some((r) => g.every((id) => state.ownership[id]?.ownerId === r.id)) &&
      g.some((id) => state.ownership[id].houses < 4)
  );
  const housesLeft = BANK_HOUSES - countBuildingsInUse(state).houses;

  let best: { tileId: number; ratio: number; worth: number } | null = null;
  let wantsHouses = false;
  for (const g of mine) {
    for (const id of g) {
      const own = state.ownership[id];
      const cost = tiles[id].houseCost ?? 0;
      if (own.houses >= 5 || !cost) continue;
      if (own.houses === 4 && rivalNeeds && housesLeft < 10) continue;
      const worth = houseWorth(state, id, rivals.length);
      // A house keeps half its price (all of it in a match decided by capital)
      if (worth * rounds < cost * (state.maxRounds ? 0.15 : 0.5)) continue;
      const block = getBuildBlockReason(state, id, player.id);
      if (block && !block.startsWith('Недостаточно')) continue;
      if (own.houses < 3) wantsHouses = true;
      const ratio = worth / cost;
      if (!best || ratio > best.ratio) best = { tileId: id, ratio, worth };
    }
  }
  if (best) {
    const cost = tiles[best.tileId].houseCost ?? 0;
    if (player.money - cost >= reserve) return buildStep(state, player, best.tileId, reserve);
    // Up to the third house it pays to mortgage lone streets for it
    if (wantsHouses && state.ownership[best.tileId].houses < 3) {
      const need = cost + reserve - player.money;
      const step = cheapestWayToRaiseCash(state, player.id, need, (id) => mine.some((g) => g.includes(id)));
      if (step && step.kind === 'mortgage' && step.loss / step.cash < (best.worth * rounds) / cost) {
        return { type: 'mortgage', tileId: step.tileId };
      }
    }
  }
  if (wantsHouses) return null;

  // Nothing better to build: redeem, whole groups first, then what earns the most
  let redeem: { tileId: number; ratio: number } | null = null;
  for (const [key, own] of Object.entries(state.ownership)) {
    if (own.ownerId !== player.id || !own.mortgaged) continue;
    const id = Number(key);
    const price = Math.floor(tiles[id].price * 0.55);
    const inGroup = mine.some((g) => g.includes(id));
    if (player.money - price < (inGroup ? reserve : reserve * 1.5 + 800)) continue;
    const rent = hitChance(id) * (tiles[id].rents?.[0] ?? 280);
    // The bank keeps a tenth of the mortgage: with the last round near it does not come back
    if (state.maxRounds && rent * rivals.length * rounds < tiles[id].price * 0.05) continue;
    const ratio = (inGroup ? 10 : 0) + rent / price;
    if (!redeem || ratio > redeem.ratio) redeem = { tileId: id, ratio };
  }
  return redeem ? { type: 'mortgage', tileId: redeem.tileId } : null;
}

/** The dealer's rule of thumb: out while the bank still sells streets, in when three quarters of them are gone. */
function streetsLeftToBuy(state: MonopolyGameState): boolean {
  const all = getBoardTiles(state.editionId).filter((t) => t.price > 0).length;
  return Object.keys(state.ownership).length < all * 0.75;
}

/** Is it better to leave jail now? Early on there are streets to buy; later jail is the safest cell. */
function wantsOutOfJail(state: MonopolyGameState, player: GamePlayer): boolean {
  const tiles = getBoardTiles(state.editionId);
  const free = { ...state, players: state.players.map((p) => (p.id === player.id ? { ...p, inJail: false, position: JAIL_TILE_ID } : p)) };
  const danger = dangerAhead(free, player.id, true).expected;
  let gain = state.goSalary * 0.18; // a turn's walk towards the next salary
  for (const t of tiles) {
    if (t.price > 0 && !state.ownership[t.id] && player.money > t.price * 0.6) gain += hitChance(t.id) * t.price * 0.6;
  }
  return gain > danger;
}

/**
 * Would the strong player rather own this street at this price than see it go
 * to the keenest rival? Keeping it from them counts for a part only: they may
 * not get it, and another rival may stop them too.
 */
function worthOwning(state: MonopolyGameState, playerId: string, tileId: number, price: number, rivals: string[], rivalPrice: number): boolean {
  const view = viewTable(state);
  const me = view.ids.indexOf(playerId);
  const taken = (id: string, paid: number) => {
    const v = copyTable(view);
    const seat = view.ids.indexOf(id);
    v.owner[tileId] = seat;
    v.money[seat] -= paid;
    return winShares(v)[me];
  };
  const alone = winShares(view)[me];
  const lost = rivals.length ? Math.min(...rivals.map((id) => taken(id, rivalPrice))) : alone;
  return taken(playerId, price) > lost + (alone - lost) * 0.35;
}

function buyDecision(state: MonopolyGameState, player: GamePlayer, tileId: number): BotActionType {
  const tiles = getBoardTiles(state.editionId);
  const tile = tiles[tileId];
  if (levelOf(state) !== 'hard') {
    // Keep a cash cushion for rents; a street that builds toward a colour group is worth dipping into it
    const reserve = botCashReserve(state) * (levelOf(state) === 'normal' && ownsInGroup(state, tileId, player.id) ? 0.4 : 1);
    return player.money - tile.price >= reserve ? { type: 'buy' } : { type: 'decline' };
  }
  // Nobody else can pay a fair price: take it cheaper at the auction
  const richest = Math.max(...state.players.filter((p) => !p.bankrupt && p.id !== player.id).map((p) => p.money));
  if (state.houseRules?.auctions !== false && richest < tile.price * 0.6 && player.money > richest + 200) return { type: 'decline' };
  const keen = state.players.filter((p) => !p.bankrupt && p.id !== player.id && p.money >= tile.price).map((p) => p.id);
  if (!worthOwning(state, player.id, tileId, tile.price, keen, tile.price)) return { type: 'decline' };
  const cushion = Math.min(400, dangerReserve(state, player.id) * 0.5);
  if (player.money - tile.price >= cushion) return { type: 'buy' };
  // Buy on credit: mortgage streets that are not going to become a group soon
  const keep = (id: number) => {
    const set = tilesOfSet(tiles, tiles[id]);
    const have = set.filter((t) => t.id === tileId || state.ownership[t.id]?.ownerId === player.id).length;
    return tiles[id].kind === 'property' && have >= set.length;
  };
  const step = cheapestWayToRaiseCash(state, player.id, tile.price + cushion - player.money, keep);
  if (step?.kind === 'mortgage' && player.money + raisable(state, player.id, keep) >= tile.price + cushion) {
    return { type: 'mortgage', tileId: step.tileId };
  }
  return player.money >= tile.price && ownsInGroup(state, tileId, player.id) ? { type: 'buy' } : { type: 'decline' };
}

/** Cash the player could get by mortgaging everything outside `keep`. */
function raisable(state: MonopolyGameState, playerId: string, keep: (id: number) => boolean): number {
  const tiles = getBoardTiles(state.editionId);
  return Object.entries(state.ownership).reduce((sum, [key, own]) => {
    const id = Number(key);
    return own.ownerId === playerId && !own.mortgaged && !groupHasBuildings(state, id) && !keep(id)
      ? sum + Math.floor(tiles[id].price * 0.5)
      : sum;
  }, 0);
}

/**
 * A bid that saves everybody the creep from a tenth of the price in 5% steps:
 * open at about 60% of what the street is worth, but never more than it takes
 * to outbid the richest of the others.
 */
function openingBid(state: MonopolyGameState, bidder: GamePlayer, min: number, worth: number): number {
  const others = state.players.filter((p) => p.id !== bidder.id && state.auction!.activeBidderIds.includes(p.id));
  const enough = Math.max(0, ...others.map((p) => p.money)) + 50;
  return Math.max(min, Math.floor(Math.min(worth * 0.6, enough) / 50) * 50);
}

function auctionDecision(state: MonopolyGameState, bidder: GamePlayer): BotActionType {
  const auction = state.auction!;
  const pass: BotActionType = { type: 'auction_pass', playerId: bidder.id };
  const tile = getBoardTiles(state.editionId)[auction.tileId];
  const min = auction.highestBidderId === null ? auction.currentBid : auction.currentBid + auction.minIncrement;
  if (!tile || bidder.money < min) return pass;
  const bid = (amount: number): BotActionType => ({ type: 'auction_bid', playerId: bidder.id, amount });

  if (levelOf(state) !== 'hard') {
    // Up to the price; more for a street that builds toward its own colour group
    const group = levelOf(state) === 'normal' && ownsInGroup(state, tile.id, bidder.id);
    const ceiling = Math.round(tile.price * (group ? 1.3 : 0.95) * botTuning(state).auction);
    const spare = bidder.money - botCashReserve(state) * (group ? 0.5 : 1);
    if (min > Math.min(ceiling, spare)) return pass;
    return bid(openingBid(state, bidder, min, Math.min(tile.price, ceiling, spare)));
  }

  // Either the bot takes it for this bid, or the leader (or the keenest rival) does
  const keep = Math.min(600, dangerReserve(state, bidder.id) * 0.5);
  const others = auction.highestBidderId
    ? [auction.highestBidderId]
    : state.players.filter((p) => p.id !== bidder.id && p.money >= min && auction.activeBidderIds.includes(p.id)).map((p) => p.id);
  const pays = (amount: number) =>
    bidder.money - amount >= keep &&
    worthOwning(state, bidder.id, tile.id, amount, others, Math.max(auction.currentBid, min - auction.minIncrement));
  const open = openingBid(state, bidder, min, tile.price);
  return pays(open) ? bid(open) : pays(min) ? bid(min) : pass;
}

/** Pause before a bot acts; "fast" is the speed-up toggle in bot matches. */
export function botActionDelayMs(action: BotActionType, fast = false): number {
  const quick =
    action.type === 'auction_bid' ||
    action.type === 'auction_pass' ||
    action.type === 'trade_accept' ||
    action.type === 'trade_decline' ||
    action.type === 'mortgage';
  if (fast) return quick ? 260 : 340;
  return quick ? 700 : 950;
}

export function chooseBotAction(state: MonopolyGameState): BotActionType | null {
  if (state.phase === 'game_over') return null;

  // Respond promptly when a player sends a trade offer to a bot
  if (state.pendingTrade) {
    const recipient = state.players.find((p) => p.id === state.pendingTrade!.toPlayerId);
    if (recipient && recipient.isBot && !recipient.bankrupt) {
      if (evaluateBotTradeDecision(state, state.pendingTrade)) return { type: 'trade_accept', playerId: recipient.id };
      return { type: findCounterOffer(state, state.pendingTrade) ? 'trade_counter' : 'trade_decline', playerId: recipient.id };
    }
    // A bot that asked a person something waits for the answer and does not play on over their head
    const asker = state.players.find((p) => p.id === state.pendingTrade!.fromPlayerId);
    if (recipient && !recipient.bankrupt && asker?.isBot) return null;
  }

  // During an auction, whichever bot is currently up to bid acts immediately
  if (state.phase === 'awaiting_auction' && state.auction) {
    const bidderId = state.auction.activeBidderIds[state.auction.turnBidderIndex];
    const bidder = state.players.find((p) => p.id === bidderId);
    return bidder?.isBot && !bidder.bankrupt ? auctionDecision(state, bidder) : null;
  }

  const player = state.players[state.currentPlayerIndex];
  // A player who went bankrupt on their own turn cannot press "end turn":
  // pass the turn on for them, human or bot, so the match never stalls.
  if (player && player.bankrupt && state.phase === 'awaiting_end_turn') return { type: 'end_turn' };
  if (!player || !player.isBot || player.bankrupt) return null;
  const level = levelOf(state);

  if (state.phase === 'awaiting_roll') {
    if (player.inJail) {
      // The third try ends in paying anyway: a pass is better spent before it
      const wantsOut =
        level === 'easy' ||
        (level === 'hard' ? wantsOutOfJail(state, player) : streetsLeftToBuy(state)) ||
        (player.jailTurns >= 2 && player.jailFreeCards > 0);
      if (wantsOut && player.jailFreeCards > 0) return { type: 'jail_card' };
      if (wantsOut && player.money >= JAIL_BAIL + (level === 'hard' ? 300 : 1500)) return { type: 'jail_bail' };
    }
    return { type: 'roll' };
  }

  if (state.phase === 'awaiting_buy' && state.pendingTileId !== null) {
    return buyDecision(state, player, state.pendingTileId);
  }

  if (state.phase === 'awaiting_end_turn') {
    if (findBotTradeProposal(state, player.id)) return { type: 'trade_propose', playerId: player.id };
    const invest = level === 'hard' ? investHard(state, player) : investSimple(state, player);
    return invest ?? { type: 'end_turn' };
  }

  return null;
}

/**
 * Beginners and dealers build while the cushion holds: a beginner on the first
 * street that can take a house, a dealer finishes one colour before the next.
 */
function investSimple(state: MonopolyGameState, player: GamePlayer): BotActionType | null {
  const tiles = getBoardTiles(state.editionId);
  const easy = levelOf(state) === 'easy';
  const reserve = botCashReserve(state) * (easy ? 1.25 : 1.1);
  const standing = (tileId: number) => tilesOfSet(tiles, tiles[tileId]).reduce((sum, t) => sum + (state.ownership[t.id]?.houses ?? 0), 0);
  let build: number | null = null;
  let redeem: BotActionType | null = null;
  for (const [key, own] of Object.entries(state.ownership)) {
    const tileId = Number(key);
    const tile = tiles[tileId];
    if (!tile || own.ownerId !== player.id) continue;
    if (tile.houseCost && player.money - tile.houseCost >= reserve && !getBuildBlockReason(state, tileId, player.id)) {
      if (build === null || (!easy && standing(tileId) > standing(build))) build = tileId;
    }
    if (own.mortgaged && !redeem && player.money - tile.price * 0.55 >= reserve * 1.5) redeem = { type: 'mortgage', tileId };
  }
  return build === null ? redeem : buildStep(state, player, build, reserve);
}

/** Plays a bot's decision; the same in the browser and on the server. */
export function applyBotAction(state: MonopolyGameState, action: BotActionType): MonopolyGameState {
  switch (action.type) {
    case 'jail_card':
      return useJailFreeCard(state);
    case 'jail_bail':
      return payJailBail(state);
    case 'roll':
      return rollDiceAndMove(state);
    case 'buy':
      return buyCurrentProperty(state);
    case 'decline':
      return declineCurrentProperty(state);
    case 'auction_bid':
      return placeAuctionBid(state, action.playerId, action.amount);
    case 'auction_pass':
      return passAuction(state, action.playerId);
    case 'trade_accept':
      return acceptTrade(state, action.playerId);
    case 'trade_propose':
      return botProposeTrade(state, action.playerId);
    case 'trade_decline':
      return declineTrade(state, action.playerId);
    case 'trade_counter':
      return botCounterOffer(state, action.playerId);
    case 'build':
      return buildHouse(state, action.tileId);
    case 'build_round':
      return buildHouseRound(state, action.tileId);
    case 'mortgage':
      return toggleMortgage(state, action.tileId);
    case 'end_turn':
      return endTurn(state);
  }
}
