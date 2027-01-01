/**
 * What a strong player keeps in mind: how often each cell is hit, what it
 * earns, what awaits on the next throw. Pure functions over the match state,
 * shared by the bots and by the hints on screen. Uses only what every player
 * at the table can see (never the card order or future dice).
 */
import { BOARD_SIZE, JAIL_TILE_ID, getBoardTiles } from './catalog.ts';
import { BANK_HOUSES, calculateRent, countBuildingsInUse, getSellBlockReason, groupHasBuildings } from './monopolyEngine.ts';
import type { BoardTile, MonopolyGameState } from './types.ts';

/**
 * Chance (%) that a player ends a move on each cell during one turn, doubles
 * and moving cards included. Counted over 1.6 million simulated turns of this
 * very board and its decks: jail feeds the orange and red streets, as in the
 * board game.
 */
const HITS_PER_TURN = [
  3.2, 2.6, 2.6, 2.6, 2.8, 2.7, 2.6, 1.8, 2.7, 2.7, // Start and the first side
  6.9, 2.6, 2.8, 2.7, 2.9, 3.0, 3.2, 3.2, 3.3, 3.4,
  3.2, 3.1, 2.1, 3.1, 3.1, 3.4, 3.1, 3.1, 3.0, 3.0,
  0.0, 3.1, 3.0, 3.1, 2.8, 2.7, 1.8, 2.5, 2.5, 2.7,
];

/** Probability that one rival stops on this cell during one of their turns. */
export function hitChance(tileId: number): number {
  return (HITS_PER_TURN[tileId] ?? 0) / 100;
}

/** Average throw: used wherever the rent depends on the dice. */
const AVERAGE_DICE = 7;

/** Streets of one colour, or all airports / utilities. */
export function tilesOfSet(tiles: BoardTile[], tile: BoardTile): BoardTile[] {
  return tile.kind === 'property' ? tiles.filter((t) => t.kind === 'property' && t.group === tile.group) : tiles.filter((t) => t.kind === tile.kind);
}

/** Rent of a street with this many houses (0-5), whole group owned. */
export function rentAtLevel(state: Pick<MonopolyGameState, 'rentMultiplier'>, tile: BoardTile, houses: number): number {
  const rents = tile.rents ?? [0];
  const base = houses > 0 ? rents[Math.min(houses, rents.length - 1)] : rents[0] * 2;
  return Math.round(base * (state.rentMultiplier || 1));
}

/** Rounds a rent is expected to keep coming, for weighing it against cash now. */
export function horizonRounds(state: MonopolyGameState): number {
  const left = state.maxRounds ? Math.max(1, state.maxRounds - state.turnNumber + 1) : 20;
  return Math.min(20, left);
}

export interface RaiseCashStep {
  kind: 'mortgage' | 'sell';
  tileId: number;
  cash: number;
  /** Future rent and bank losses given up. */
  loss: number;
}

/**
 * The least painful way for this player to get cash right now: mortgage a
 * street or sell one building. Null when there is nothing left. `need` keeps
 * it from giving up an expensive street for a small debt.
 */
export function cheapestWayToRaiseCash(
  state: MonopolyGameState,
  playerId: string,
  need: number,
  /** Streets to leave alone. */
  keep: (tileId: number) => boolean = () => false
): RaiseCashStep | null {
  const tiles = getBoardTiles(state.editionId);
  const rivals = state.players.filter((p) => !p.bankrupt && p.id !== playerId).length;
  const visits = rivals * horizonRounds(state);
  const freeHouses = Math.max(0, BANK_HOUSES - countBuildingsInUse(state).houses);
  let best: RaiseCashStep | null = null;
  let bestScore = Infinity;
  for (const [key, own] of Object.entries(state.ownership)) {
    const tileId = Number(key);
    const tile = tiles[tileId];
    if (!tile || own.ownerId !== playerId || keep(tileId)) continue;
    let step: RaiseCashStep | null = null;
    if (own.houses > 0) {
      if (getSellBlockReason(state, tileId, playerId)) continue;
      // Breaking a hotel gives back only as many houses as the bank has
      const left = own.houses >= 5 ? Math.min(4, freeHouses) : own.houses - 1;
      const levels = own.houses - left;
      const lostRent = rentAtLevel(state, tile, own.houses) - rentAtLevel(state, tile, left);
      step = {
        kind: 'sell',
        tileId,
        cash: levels * Math.floor((tile.houseCost ?? 0) * 0.5),
        loss: visits * hitChance(tileId) * lostRent + levels * (tile.houseCost ?? 0) * 0.5,
      };
    } else if (!own.mortgaged && !groupHasBuildings(state, tileId)) {
      const set = tilesOfSet(tiles, tile);
      const mine = set.filter((t) => state.ownership[t.id]?.ownerId === playerId).length;
      // A whole group (or one street short of it) is where the houses will stand
      const plans = tile.kind === 'property' && mine >= set.length - 1 ? tile.price * (mine === set.length ? 1 : 0.25) : 0;
      step = {
        kind: 'mortgage',
        tileId,
        cash: Math.floor(tile.price * 0.5),
        loss: visits * hitChance(tileId) * calculateRent(state, tileId, AVERAGE_DICE) + tile.price * 0.05 + plans,
      };
    }
    if (!step || step.cash <= 0) continue;
    const score = step.loss / Math.min(step.cash, Math.max(1, need));
    if (score < bestScore) {
      best = step;
      bestScore = score;
    }
  }
  return best;
}

/* ---------- what waits on the next throw ---------- */

/** Ways to throw each sum with two dice, out of 36. */
const WAYS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];

export interface DangerAhead {
  /** Chance (0-1) that the next throw ends on a rival's street that charges rent. */
  chance: number;
  /** Average rent of the next throw. */
  expected: number;
  /** The most expensive cell within reach. */
  worst: { tileId: number; rent: number; chance: number } | null;
  /** Every costly cell within reach, dearest first. */
  hits: Array<{ tileId: number; rent: number; chance: number }>;
}

/** What the player's next throw may cost, from where the token stands now. */
export function dangerAhead(state: MonopolyGameState, playerId: string, withTaxes = false): DangerAhead {
  const player = state.players.find((p) => p.id === playerId);
  const tiles = getBoardTiles(state.editionId);
  const hits: DangerAhead['hits'] = [];
  if (player && !player.bankrupt) {
    for (let sum = 2; sum <= 12; sum++) {
      const id = (player.position + sum) % BOARD_SIZE;
      const own = state.ownership[id];
      const cost =
        own && own.ownerId !== playerId
          ? calculateRent(state, id, sum)
          : withTaxes && tiles[id].kind === 'tax'
            ? tiles[id].taxAmount ?? 0
            : 0;
      // From jail only a double moves the token
      const ways = player.inJail && player.jailTurns < 2 ? (sum % 2 === 0 ? 1 : 0) : WAYS[sum];
      if (cost > 0 && ways > 0) hits.push({ tileId: id, rent: cost, chance: ways / 36 });
    }
  }
  hits.sort((a, b) => b.rent - a.rent || b.chance - a.chance);
  return {
    chance: hits.reduce((n, h) => n + h.chance, 0),
    expected: hits.reduce((n, h) => n + h.chance * h.rent, 0),
    worst: hits[0] ?? null,
    hits,
  };
}

/* ---------- how strong a position is ---------- */

interface BoardSets {
  tiles: BoardTile[];
  /** Colour groups, as tile numbers. */
  groups: number[][];
  stations: number[];
  utilities: number[];
}
const boardSetsCache = new Map<string, BoardSets>();

export function getBoardSets(editionId: MonopolyGameState['editionId']): BoardSets {
  let sets = boardSetsCache.get(editionId);
  if (!sets) {
    const tiles = getBoardTiles(editionId);
    const groups = new Map<string, number[]>();
    for (const t of tiles) {
      if (t.kind === 'property' && t.group) groups.set(t.group, [...(groups.get(t.group) ?? []), t.id]);
    }
    sets = {
      tiles,
      groups: Array.from(groups.values()),
      stations: tiles.filter((t) => t.kind === 'station').map((t) => t.id),
      utilities: tiles.filter((t) => t.kind === 'utility').map((t) => t.id),
    };
    boardSetsCache.set(editionId, sets);
  }
  return sets;
}

/** The table in plain arrays, so that hundreds of "what if" deals stay cheap to weigh. */
export interface TableView {
  sets: BoardSets;
  mult: number;
  visitsPerRival: number;
  /** 0 far from the end, 1 at the last round of a match decided by capital: then streets and houses count in full. */
  endgame: number;
  ids: string[];
  alive: boolean[];
  money: number[];
  passes: number[];
  /** Per tile: seat of the owner or -1. */
  owner: number[];
  houses: number[];
  mortgaged: boolean[];
}

export function viewTable(state: MonopolyGameState): TableView {
  const owner = new Array<number>(BOARD_SIZE).fill(-1);
  const houses = new Array<number>(BOARD_SIZE).fill(0);
  const mortgaged = new Array<boolean>(BOARD_SIZE).fill(false);
  for (const [key, own] of Object.entries(state.ownership)) {
    const id = Number(key);
    owner[id] = state.players.findIndex((p) => p.id === own.ownerId);
    houses[id] = own.houses;
    mortgaged[id] = own.mortgaged;
  }
  return {
    sets: getBoardSets(state.editionId),
    mult: state.rentMultiplier || 1,
    visitsPerRival: horizonRounds(state),
    endgame: state.maxRounds ? 1 - horizonRounds(state) / 20 : 0,
    ids: state.players.map((p) => p.id),
    alive: state.players.map((p) => !p.bankrupt),
    money: state.players.map((p) => p.money),
    passes: state.players.map((p) => p.jailFreeCards),
    owner,
    houses,
    mortgaged,
  };
}

export function copyTable(v: TableView): TableView {
  return { ...v, money: [...v.money], passes: [...v.passes], owner: [...v.owner], houses: [...v.houses], mortgaged: [...v.mortgaged] };
}

/**
 * What a player's position is worth in money: cash, streets, the rent they
 * will bring, and above all whole colour groups with the houses the player
 * can afford there. Streets that only might become a group count for a part.
 */
export function positionStrength(v: TableView, seat: number): number {
  if (!v.alive[seat]) return 0;
  const { tiles, groups, stations, utilities } = v.sets;
  let rivals = 0;
  let rivalWealth = 0;
  for (let i = 0; i < v.alive.length; i++) {
    if (i === seat || !v.alive[i]) continue;
    rivals += 1;
    rivalWealth += Math.max(0, v.money[i]);
  }
  const visits = rivals * v.visitsPerRival;
  const money = v.money[seat];
  let assets = 0;
  let income = 0; // rent of an average round trip of one rival's turn
  let spare = 0; // cash that streets outside the groups can raise
  const full: number[][] = [];
  let hopes = 0;

  for (const id of stations.concat(utilities)) {
    if (v.owner[id] < 0) continue;
    const t = tiles[id];
    if (v.owner[id] !== seat) {
      rivalWealth += t.price * 0.5;
      continue;
    }
    assets += t.price * (v.mortgaged[id] ? 0.25 + v.endgame * 0.25 : 0.75 + v.endgame * 0.25);
    if (!v.mortgaged[id]) spare += t.price * 0.5;
  }
  const myStations = stations.filter((id) => v.owner[id] === seat).length;
  for (const id of stations) {
    if (v.owner[id] === seat && !v.mortgaged[id]) income += hitChance(id) * (tiles[id].rents?.[myStations - 1] ?? 0) * v.mult;
  }
  const myUtilities = utilities.filter((id) => v.owner[id] === seat).length;
  for (const id of utilities) {
    if (v.owner[id] === seat && !v.mortgaged[id]) income += hitChance(id) * AVERAGE_DICE * (myUtilities >= 2 ? 100 : 40) * v.mult;
  }

  for (const group of groups) {
    let mine = 0;
    let free = 0;
    let holder = -1;
    let split = false;
    for (const id of group) {
      if (v.owner[id] === seat) mine += 1;
      else if (v.owner[id] < 0) free += 1;
      else {
        if (holder >= 0 && holder !== v.owner[id]) split = true;
        holder = v.owner[id];
        rivalWealth += tiles[id].price * 0.5 + v.houses[id] * (tiles[id].houseCost ?? 0) * 0.5;
      }
    }
    if (!mine) continue;
    for (const id of group) {
      if (v.owner[id] !== seat) continue;
      const t = tiles[id];
      assets += t.price * (v.mortgaged[id] ? 0.25 + v.endgame * 0.25 : 0.75 + v.endgame * 0.25) + v.houses[id] * (t.houseCost ?? 0) * (0.6 + v.endgame * 0.4);
      if (v.mortgaged[id]) continue;
      if (mine < group.length) {
        spare += t.price * 0.5;
        income += hitChance(id) * (t.rents?.[0] ?? 0) * v.mult;
      } else {
        const level = v.houses[id];
        income += hitChance(id) * (level > 0 ? t.rents?.[level] ?? 0 : (t.rents?.[0] ?? 0) * 2) * v.mult;
      }
    }
    if (mine === group.length) full.push(group);
    else {
      // Chance to complete it: free streets can still be bought, taken ones only traded for.
      // Halved against the first guess: in 1500 matches whoever paid well for half a colour
      // won less often than whoever sold it to them
      const missing = group.length - mine;
      const chance =
        missing === 1 && mine > 1 ? (free ? 0.14 : 0.065)
        : missing === 1 ? (free ? 0.035 : 0.02) // one of a pair: only a start
        : free === missing ? 0.025
        : split ? 0.005 : 0.015;
      hopes += chance * groupPotential(v, group, Math.max(0, money) * 0.5 + 1500, visits).gain;
    }
  }

  // Cash and what the lone streets can raise turns into houses, best group first
  let budget = Math.max(0, money) * 0.6 + spare * 0.4 + 800;
  let growth = 0;
  if (full.length) {
    const plans = full
      .map((group) => ({ group, plan: groupPotential(v, group, budget, visits) }))
      .sort((a, b) => b.plan.gain - a.plan.gain);
    for (const { group, plan } of plans) {
      const fit = plan.cost <= budget ? plan : groupPotential(v, group, budget, visits);
      growth += fit.gain;
      budget -= fit.cost;
      if (budget <= 0) break;
    }
  }
  // Rivals cannot pay more than they have and will earn: big rents flatten out
  const purse = rivalWealth + visits * 700 + 1;
  const rentWorth = purse * (1 - Math.exp(-(income * visits + growth + hopes) / purse));
  return Math.max(1, money + assets + rentWorth + v.passes[seat] * 350);
}

/** Best use of `budget` on one whole colour group: extra worth over what stands there now. */
function groupPotential(v: TableView, group: number[], budget: number, visits: number): { gain: number; cost: number } {
  let gain = 0;
  let cost = 0;
  for (let level = 1; level <= 5; level++) {
    let more = 0;
    let price = 0;
    for (const id of group) {
      const t = v.sets.tiles[id];
      if (v.mortgaged[id]) price += t.price * 0.55;
      const now = v.houses[id];
      if (now >= level) continue;
      const rents = t.rents ?? [0, 0, 0, 0, 0, 0];
      more += hitChance(id) * (rents[level] - (now > 0 ? rents[now] : rents[0] * 2)) * v.mult;
      price += (level - now) * (t.houseCost ?? 0);
    }
    if (more <= 0) continue;
    // Not enough for the whole step: the part one can pay for brings its part of the rent
    const part = price <= budget ? 1 : budget / price;
    const net = (more * visits - price * 0.4 * (1 - v.endgame)) * part;
    if (net > gain) {
      gain = net;
      cost = price * part;
    }
  }
  return { gain, cost };
}

/**
 * Each seat's chances to win (0-1). Being twice as strong is worth more than
 * twice the chances: the leader squeezes the rest out, and the nearer the last
 * round of a match decided by capital, the less time there is to turn it. The
 * power was fitted to who won 800 matches of 15 and 30 rounds: about 2.5 at
 * first, 4-5 with seven rounds to go, 6-9 in the last one.
 */
export function winShares(v: TableView): number[] {
  const power = 2.5 + 4.5 * v.endgame * v.endgame;
  const powers = v.alive.map((on, i) => (on ? Math.pow(positionStrength(v, i) / 10000, power) : 0));
  const total = powers.reduce((a, b) => a + b, 0) || 1;
  return powers.map((p) => p / total);
}

/* ---------- hints for the player's own decisions ---------- */

/** The most this street is worth to the player: at a higher price their chances only fall. */
export function fairPrice(state: MonopolyGameState, playerId: string, tileId: number): number {
  const view = viewTable(state);
  const seat = view.ids.indexOf(playerId);
  if (seat < 0) return 0;
  const now = winShares(view)[seat];
  const worth = (price: number) => {
    const v = copyTable(view);
    v.owner[tileId] = seat;
    v.money[seat] -= price;
    return winShares(v)[seat] >= now;
  };
  let low = 0;
  let high = Math.max(0, view.money[seat]);
  if (worth(high)) return Math.floor(high / 50) * 50;
  for (let i = 0; i < 9; i++) {
    const mid = (low + high) / 2;
    if (worth(mid)) low = mid;
    else high = mid;
  }
  return Math.round(low / 50) * 50;
}

export interface BuildPlan {
  /** Houses on every street after it (5 = hotels). */
  level: number;
  cost: number;
  /** Highest rent of the group now and after building. */
  rentNow: number;
  rentThen: number;
  /** Rounds until the extra rent brings the money back, on average. */
  rounds: number;
}

/**
 * The next sensible step for a whole colour group and how soon it pays off:
 * to three houses first (the big jump of the rent), then one level at a time.
 */
export function buildPlan(state: MonopolyGameState, playerId: string, tileId: number): BuildPlan | null {
  const tiles = getBoardTiles(state.editionId);
  const group = tilesOfSet(tiles, tiles[tileId]);
  if (!group.every((t) => t.houseCost && state.ownership[t.id]?.ownerId === playerId)) return null;
  const levels = group.map((t) => state.ownership[t.id].houses);
  const least = Math.min(...levels);
  if (least >= 5) return null;
  const level = Math.max(3, least + 1);
  if (level < 5 && countBuildingsInUse(state).houses >= BANK_HOUSES) return null; // nothing to build with
  const rivals = state.players.filter((p) => !p.bankrupt && p.id !== playerId).length;
  let cost = 0;
  let extra = 0;
  group.forEach((t, i) => {
    if (levels[i] >= level) return;
    cost += (level - levels[i]) * (t.houseCost ?? 0);
    extra += rivals * hitChance(t.id) * (rentAtLevel(state, t, level) - rentAtLevel(state, t, levels[i]));
  });
  if (extra <= 0) return null;
  return {
    level,
    cost,
    rentNow: Math.max(...group.map((t, i) => rentAtLevel(state, t, levels[i]))),
    rentThen: Math.max(...group.map((t) => rentAtLevel(state, t, level))),
    rounds: Math.max(1, Math.round(cost / extra)),
  };
}
