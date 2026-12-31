/**
 * How the bots play. Three levels:
 *  - easy «Новичок»: buys what is cheap for its purse, builds late, judges a
 *    trade by the prices on the cards and never starts one;
 *  - normal «Делец»: bids and builds with a fixed cash cushion, knows what a
 *    whole colour group is worth, offers a deal now and then;
 *  - hard «Магнат»: weighs every decision by the table as a whole (see
 *    positionStrength): goes for three houses, mortgages lone streets to get
 *    them, keeps as much cash as the next throws may cost, bids to block,
 *    sits in jail when the board is dangerous, holds on to scarce houses.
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
import type { BotLevel, GamePlayer, MonopolyGameState, TradeOffer } from './types.ts';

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
  | { type: 'build'; tileId: number }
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
  /** The same for deals it offers itself. */
  ask: number;
  /** Rounds between two offers for the same street; 0 = never offers. */
  proposeEvery: number;
}

const BOT_LEVEL_TUNING: Record<BotLevel, BotTuning> = {
  easy: { reserve: 1, auction: 0.75, margin: 0, ask: 0, proposeEvery: 0 },
  normal: { reserve: 0.8, auction: 1, margin: 0.03, ask: 0.015, proposeEvery: 5 },
  hard: { reserve: 0.5, auction: 1.1, margin: 0.015, ask: 0.01, proposeEvery: 2 },
};

const levelOf = (state: Pick<MonopolyGameState, 'botLevel'>): BotLevel =>
  state.botLevel === 'easy' || state.botLevel === 'hard' ? state.botLevel : 'normal';
const botTuning = (state: Pick<MonopolyGameState, 'botLevel'>) => BOT_LEVEL_TUNING[levelOf(state)];

/** Fixed cash cushion: 15% of the edition's starting money, at least 2 000 (scaled by level). */
function botCashReserve(state: MonopolyGameState): number {
  return Math.round(Math.max(2000, getEdition(state.editionId).startingMoney * 0.15) * botTuning(state).reserve);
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

/** What a beginner sees: prices on the cards, a little extra for the last street of a colour. */
function faceValue(state: MonopolyGameState, tileIds: number[], receiverId: string): number {
  const tiles = getBoardTiles(state.editionId);
  return tileIds.reduce((sum, id) => {
    const tile = tiles[id];
    const price = state.ownership[id]?.mortgaged ? tile.price * 0.5 : tile.price;
    const last =
      tile.kind === 'property' &&
      tilesOfSet(tiles, tile).every((t) => tileIds.includes(t.id) || state.ownership[t.id]?.ownerId === receiverId);
    return sum + price * (last ? 1.4 : 1);
  }, 0);
}

/**
 * Does the bot take the deal? It must come out of it with better chances than
 * before, so a rival's winning group never goes cheap.
 */
export function evaluateBotTradeDecision(state: MonopolyGameState, offer: TradeOffer): boolean {
  const gets = offer.offerMoney + offer.offerJailCards * 500;
  const gives = offer.requestMoney + offer.requestJailCards * 500;
  const getsAll = gets + faceValue(state, offer.offerTileIds, offer.toPlayerId);
  const givesAll = gives + faceValue(state, offer.requestTileIds, offer.fromPlayerId);
  if (givesAll <= 0) return getsAll > 0;
  if (getsAll <= 0) return false;
  if (levelOf(state) === 'easy') return getsAll >= givesAll;
  return tradeOutlook(state, offer).to >= botTuning(state).margin;
}

/** Last search result per state: the server asks for the same decision several times per step. */
const proposalMemo = new WeakMap<MonopolyGameState, { key: string; deal: ProposeTradeInput | null }>();

/**
 * A deal the bot wants to make: streets that complete or build up its colour
 * group against a street the partner needs and cash either way, priced so
 * that both come out ahead. Offers for the same street are not repeated for
 * a few rounds, and a person is asked rarely.
 */
export function findBotTradeProposal(state: MonopolyGameState, botId: string): ProposeTradeInput | null {
  const every = botTuning(state).proposeEvery;
  const bot = state.players.find((p) => p.id === botId && !p.bankrupt);
  if (!bot || state.pendingTrade || every === 0) return null;
  const key = `${botId}|${state.turnNumber}|${state.botLevel}|${state.players.map((p) => p.money).join()}|${JSON.stringify(state.ownership)}|${JSON.stringify(state.botTradeAttempts ?? null)}`;
  const memo = proposalMemo.get(state);
  if (memo?.key === key) return memo.deal;
  const deal = searchDeal(state, bot, every);
  proposalMemo.set(state, { key, deal });
  return deal;
}

/** Rounds a person is left alone after a bot's offer, whoever made it. */
const PERSON_OFFER_GAP = 3;

function searchDeal(state: MonopolyGameState, bot: GamePlayer, every: number): ProposeTradeInput | null {
  const attempts = state.botTradeAttempts ?? {};
  const view = viewTable(state);
  const me = view.ids.indexOf(bot.id);
  const { groups, tiles } = view.sets;
  const tradable = (id: number) => !groupHasBuildings(state, id);
  const now = winShares(view);
  const reserve = Math.max(300, levelOf(state) === 'hard' ? dangerReserve(state, bot.id) * 0.6 : botCashReserve(state) * 0.6);
  const ask = botTuning(state).ask;

  const ideas: Array<{ deal: ProposeTradeInput; surplus: number }> = [];
  for (const rival of state.players) {
    if (rival.id === bot.id || rival.bankrupt) continue;
    if (!rival.isBot && state.turnNumber - (attempts[`person:${rival.id}`] ?? -99) < PERSON_OFFER_GAP) continue;
    const him = view.ids.indexOf(rival.id);
    const gap = rival.isBot ? every : Math.max(every, 8);
    // Wanted: the rival's streets in the colours the bot has started
    const wants = groups
      .filter((g) => g.some((id) => view.owner[id] === me))
      .map((g) => g.filter((id) => view.owner[id] === him))
      .filter(
        (ids) => ids.length > 0 && ids.every(tradable) && state.turnNumber - (attempts[`${bot.id}:${ids[0]}`] ?? -99) >= gap
      );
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
        if (surplus > 0.004) ideas.push({ deal, surplus });
      }
    }
  }
  ideas.sort((a, b) => b.surplus - a.surplus);

  let best: ProposeTradeInput | null = null;
  let bestGain = ask;
  for (const { deal } of ideas.slice(0, 5)) {
    const rival = state.players.find((p) => p.id === deal.toPlayerId)!;
    const him = view.ids.indexOf(rival.id);
    // The least cash that still makes the partner say yes (negative: the partner pays)
    let low = -Math.max(0, Math.floor(rival.money * 0.8));
    let high = Math.max(0, Math.floor(bot.money - reserve));
    const withCash = (cash: number): ProposeTradeInput => ({
      ...deal,
      offerMoney: Math.max(0, cash),
      requestMoney: Math.max(0, -cash),
    });
    const partnerGains = (cash: number) => {
      const s = winShares(tableAfter(state, view, withCash(cash)));
      return { him: s[him] / now[him] - 1, me: s[me] / now[me] - 1 };
    };
    // The partner should win from it too; a person is offered a visibly better share, or why bother asking
    const target = rival.isBot ? 0.04 : 0.1;
    if (partnerGains(high).him < target) continue;
    for (let i = 0; i < 7; i++) {
      const mid = (low + high) / 2;
      if (partnerGains(mid).him >= target) high = mid;
      else low = mid;
    }
    const cash = Math.ceil(high / 50) * 50;
    if (cash > bot.money - reserve) continue;
    const gain = partnerGains(cash).me;
    if (gain > bestGain) {
      best = withCash(cash);
      bestGain = gain;
    }
  }
  return best;
}

/** The bot makes its trade offer (see findBotTradeProposal) and remembers it. */
export function botProposeTrade(prevState: MonopolyGameState, botId: string): MonopolyGameState {
  const input = findBotTradeProposal(prevState, botId);
  if (!input) return prevState;
  const next = proposeTrade(prevState, input);
  const marked = next === prevState ? { ...prevState } : next;
  marked.botTradeAttempts = {
    ...(marked.botTradeAttempts ?? {}),
    [`${botId}:${input.requestTileIds[0]}`]: marked.turnNumber,
    ...(marked.players.find((p) => p.id === input.toPlayerId)?.isBot
      ? {}
      : { [`person:${input.toPlayerId}`]: marked.turnNumber }),
  };
  return marked;
}

/* ---------- one's own turn ---------- */

/** Rent per round that one more step on this street brings; houses 1-2 are judged by the jump to three. */
function houseWorth(state: MonopolyGameState, tileId: number, rivals: number): number {
  const tile = getBoardTiles(state.editionId)[tileId];
  const now = state.ownership[tileId].houses;
  const goal = Math.max(3, now + 1);
  return (rivals * hitChance(tileId) * (rentAtLevel(state, tile, goal) - rentAtLevel(state, tile, now))) / (goal - now);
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
    if (player.money - cost >= reserve) return { type: 'build', tileId: best.tileId };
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
    const ratio = (inGroup ? 10 : 0) + (hitChance(id) * (tiles[id].rents?.[0] ?? 280)) / price;
    if (!redeem || ratio > redeem.ratio) redeem = { tileId: id, ratio };
  }
  return redeem ? { type: 'mortgage', tileId: redeem.tileId } : null;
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

/** Would the strong player rather own this street than leave it to the table? */
function worthBuying(state: MonopolyGameState, player: GamePlayer, tileId: number, price: number): boolean {
  const view = viewTable(state);
  const me = view.ids.indexOf(player.id);
  const after = copyTable(view);
  after.owner[tileId] = me;
  after.money[me] -= price;
  return winShares(after)[me] > winShares(view)[me];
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
  if (!worthBuying(state, player, tileId, tile.price)) return { type: 'decline' };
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
    return bidder.money - min >= botCashReserve(state) * (group ? 0.5 : 1) && min <= ceiling ? bid(min) : pass;
  }

  // Compare "I take it for this bid" with "the leader (or the keenest rival) takes it"
  if (bidder.money - min < Math.min(600, dangerReserve(state, bidder.id) * 0.5)) return pass;
  const view = viewTable(state);
  const me = view.ids.indexOf(bidder.id);
  const taken = (seat: number, price: number) => {
    const v = copyTable(view);
    v.owner[tile.id] = seat;
    v.money[seat] -= price;
    return winShares(v)[me];
  };
  const others = auction.highestBidderId
    ? [view.ids.indexOf(auction.highestBidderId)]
    : auction.activeBidderIds.map((id) => view.ids.indexOf(id)).filter((i) => i !== me && view.money[i] >= min);
  const mine = taken(me, min);
  const lost = others.length ? Math.min(...others.map((i) => taken(i, Math.max(auction.currentBid, min - auction.minIncrement)))) : winShares(view)[me];
  // Blocking is worth a part of the harm only: another rival may stop them too
  const alone = winShares(view)[me];
  return mine > lost + (alone - lost) * 0.35 ? bid(min) : pass;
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
  return quick ? 680 : 850;
}

export function chooseBotAction(state: MonopolyGameState): BotActionType | null {
  if (state.phase === 'game_over') return null;

  // Respond promptly when a player sends a trade offer to a bot
  if (state.pendingTrade) {
    const recipient = state.players.find((p) => p.id === state.pendingTrade!.toPlayerId);
    if (recipient && recipient.isBot && !recipient.bankrupt) {
      return evaluateBotTradeDecision(state, state.pendingTrade)
        ? { type: 'trade_accept', playerId: recipient.id }
        : { type: 'trade_decline', playerId: recipient.id };
    }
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
      const wantsOut = level !== 'hard' || wantsOutOfJail(state, player) || (player.jailTurns >= 2 && player.jailFreeCards > 0);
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

/** Beginners and dealers build the first street that can take a house while the cushion holds. */
function investSimple(state: MonopolyGameState, player: GamePlayer): BotActionType | null {
  const tiles = getBoardTiles(state.editionId);
  const reserve = botCashReserve(state) * (levelOf(state) === 'easy' ? 2 : 1.1);
  let redeem: BotActionType | null = null;
  for (const [key, own] of Object.entries(state.ownership)) {
    const tileId = Number(key);
    const tile = tiles[tileId];
    if (!tile || own.ownerId !== player.id) continue;
    if (tile.houseCost && player.money - tile.houseCost >= reserve && !getBuildBlockReason(state, tileId, player.id)) {
      return { type: 'build', tileId };
    }
    if (own.mortgaged && !redeem && player.money - tile.price * 0.55 >= reserve * 1.5) redeem = { type: 'mortgage', tileId };
  }
  return redeem;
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
    case 'build':
      return buildHouse(state, action.tileId);
    case 'mortgage':
      return toggleMortgage(state, action.tileId);
    case 'end_turn':
      return endTurn(state);
  }
}
