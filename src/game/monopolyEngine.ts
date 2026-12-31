import {
  BOARD_SIZE,
  JAIL_BAIL,
  JAIL_TILE_ID,
  getBoardTiles,
  getEdition,
} from './catalog.ts';
import type {
  AuctionState,
  TurnPhase,
  BoardTile,
  DistrictColor,
  EquippedLoadout,
  EventCard,
  GameMode,
  GamePlayer,
  GameSoundEffectType,
  HouseRules,
  BotLevel,
  MonopolyEditionId,
  MonopolyGameState,
  RareComboInfo,
  TradeOffer,
} from './types.ts';

/** Seat colours: painted-wood tones that read on the paper board and on the dark ones. */
export const PLAYER_COLORS = ['#2F6DB5', '#C23B2E', '#3E8E4E', '#D9922B'];

/** Seat colours of matches saved before the restyle, in the same order. */
const OLD_PLAYER_COLORS = ['#00F0FF', '#FF2A85', '#A3E635', '#FACC15'];

/** Repaints a match saved with the old seat colours (in place). */
export function refreshPlayerColors(state: Pick<MonopolyGameState, 'players'> | null | undefined): void {
  for (const p of state?.players ?? []) {
    const old = OLD_PLAYER_COLORS.indexOf(p.color);
    if (old >= 0) p.color = PLAYER_COLORS[old];
  }
}

export const DEFAULT_BOT_PROFILES: Array<{
  name: string;
  equipped: EquippedLoadout;
}> = [
  {
    name: 'Макс',
    equipped: {
      board: 'board_kvartal',
      token: 'token_wolf',
      dice: 'dice_ivory',
      frame: 'frame_basic',
      background: 'bg_walnut',
    },
  },
  {
    name: 'Виктория',
    equipped: {
      board: 'board_kvartal',
      token: 'token_crown',
      dice: 'dice_sakura_ivory',
      frame: 'frame_gold_aura',
      background: 'bg_walnut',
    },
  },
  {
    name: 'Артур',
    equipped: {
      board: 'board_kvartal',
      token: 'token_classic_car',
      dice: 'dice_steampunk_brass',
      frame: 'frame_steampunk_gear',
      background: 'bg_walnut',
    },
  },
];

export interface CreatePlayerInput {
  id: string;
  name: string;
  avatarUrl?: string;
  isBot: boolean;
  equipped: EquippedLoadout;
}

let soundEventSeq = 0;

function makeLog(
  text: string,
  tone: 'info' | 'cash' | 'combo' | 'alert' = 'info'
) {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text,
    tone,
    timestamp: Date.now(),
  };
}

function emitSound(
  state: MonopolyGameState,
  type: GameSoundEffectType,
  meta?: {
    actorId?: string;
    beneficiaryId?: string;
    amount?: number;
    step?: number;
  }
) {
  soundEventSeq += 1;
  state.lastSoundEvent = {
    id: `sfx_${Date.now()}_${soundEventSeq}`,
    type,
    actorId: meta?.actorId,
    beneficiaryId: meta?.beneficiaryId,
    amount: meta?.amount,
    step: meta?.step,
    timestamp: Date.now(),
  };
}

/**
 * Fisher-Yates shuffle returning a fresh permutation of [0, 1, ..., length - 1].
 */
const ALL_HOUSE_RULES: HouseRules = { parkingJackpot: true, exactGoBonus: true, diceBonuses: true };

/** The match's house rules (old saved matches have none: all on). */
export function getHouseRules(state: Pick<MonopolyGameState, 'houseRules'>): HouseRules {
  return state.houseRules ?? ALL_HOUSE_RULES;
}

/** Classic rules: no cash for lucky dice. A plain lucky seven is then no event at all. */
function withoutDiceBonus(combo: RareComboInfo | null): RareComboInfo | null {
  if (!combo || combo.type === 'lucky_seven') return null;
  return { ...combo, bonusCash: 0, subtitle: combo.subtitle.replace(/ · \+\d+ \S+( бонуса)?/, '') };
}

/** Money paid to the bank: into the Free Parking pot only with that house rule. */
function payToBank(state: MonopolyGameState, amount: number): void {
  if (getHouseRules(state).parkingJackpot) state.parkingPool += amount;
}

export function createShuffledDeckIndices(
  length: number,
  rng: () => number = Math.random
): number[] {
  const order = Array.from({ length }, (_, idx) => idx);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function drawNextDeckCardIndex(
  existingOrder: number[] | undefined,
  deckLength: number,
  lastCardId?: string,
  deck?: Array<{ id: string }>
): { idx: number; nextOrder: number[] } {
  let queue = Array.isArray(existingOrder)
    ? existingOrder.filter((n) => Number.isInteger(n) && n >= 0 && n < deckLength)
    : [];
  if (queue.length === 0) {
    queue = createShuffledDeckIndices(deckLength);
    // Avoid immediate back-to-back repeat across reshuffle boundary
    if (
      deck &&
      lastCardId &&
      queue.length > 1 &&
      deck[queue[0]]?.id === lastCardId
    ) {
      const swapWith = 1 + Math.floor(Math.random() * (queue.length - 1));
      [queue[0], queue[swapWith]] = [queue[swapWith], queue[0]];
    }
  }
  const [idx, ...rest] = queue;
  return { idx, nextOrder: rest };
}

export interface CreateGameOptions {
  fastStart?: boolean;
  /** Classic rules: no Free Parking jackpot, no Start bonus, no dice bonuses. */
  classicRules?: boolean;
  /** End by net worth after this many rounds (0 = play to the last player). */
  maxRounds?: number;
  botLevel?: BotLevel;
  /** Unbought streets go to auction (default yes). */
  auctions?: boolean;
  /** 10% fee on mortgaged streets received in a trade (default no, on in classic). */
  mortgageFee?: boolean;
  /** Starting money multiplier: 0.5, 1 or 1.5. */
  startMoneyFactor?: number;
  turnTimerSec?: number;
  rng?: () => number;
}

export function createInitialGameState(
  playersInput: CreatePlayerInput[],
  mode: GameMode,
  gameId?: string,
  editionId: MonopolyEditionId = 'world',
  options?: CreateGameOptions
): MonopolyGameState {
  const edition = getEdition(editionId);
  const fastStart = Boolean(options?.fastStart);
  const turnTimerSec = Math.max(0, Math.floor(options?.turnTimerSec ?? 0));
  const rng = options?.rng ?? Math.random;

  const players: GamePlayer[] = playersInput.slice(0, 4).map((p, idx) => ({
    id: p.id,
    name: p.name,
    avatarUrl: p.avatarUrl,
    isBot: p.isBot,
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
    money: Math.round((edition.startingMoney * (options?.startMoneyFactor ?? 1)) / 500) * 500,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailFreeCards: 0,
    bankrupt: false,
    equipped: { ...p.equipped },
    matchStats: {
      propertiesBought: 0,
      doublesRolled: 0,
      housesBuilt: 0,
      rentCollected: 0,
    },
  }));

  const state: MonopolyGameState = {
    id: gameId || `match_${Date.now().toString(36)}`,
    mode,
    editionId: edition.id,
    currencySymbol: edition.currencySymbol,
    rentMultiplier: edition.rentMultiplier,
    goSalary: edition.goSalary,
    turnNumber: 1,
    currentPlayerIndex: 0,
    phase: 'awaiting_roll',
    players,
    ownership: {},
    lastDice: null,
    consecutiveDoubles: 0,
    pendingTileId: null,
    auction: null,
    pendingTrade: null,
    debtorId: null,
    fastStart,
    turnTimerSec,
    turnDeadlineAt: turnTimerSec > 0 ? Date.now() + turnTimerSec * 1000 : null,
    lastCard: null,
    lastCombo: null,
    lastSoundEvent: null,
    lastDiceRollSeq: 0,
    chanceDeckOrder: createShuffledDeckIndices(edition.chanceCards.length, rng),
    treasuryDeckOrder: createShuffledDeckIndices(edition.treasuryCards.length, rng),
    winnerId: null,
    parkingPool: options?.classicRules ? 0 : 500,
    maxRounds: Math.max(0, Math.floor(options?.maxRounds ?? 0)),
    botLevel: options?.botLevel ?? 'normal',
    houseRules: {
      ...(options?.classicRules
        ? { parkingJackpot: false, exactGoBonus: false, diceBonuses: false }
        : { parkingJackpot: true, exactGoBonus: true, diceBonuses: true }),
      auctions: options?.auctions !== false,
      mortgageFee: options?.mortgageFee ?? Boolean(options?.classicRules),
    },
    logs: [
      makeLog(
        mode === 'friends'
          ? `Версия «${edition.name}»${fastStart ? ' · Быстрый старт' : ''} · Рейтинговая партия с друзьями началась!`
          : `Версия «${edition.name}»${fastStart ? ' · Быстрый старт' : ''} · Партия против ботов началась!`,
        'info'
      ),
    ],
  };

  if (fastStart && players.length > 0) {
    // Deal 2 distinct starter streets/stations to each player without granting an instant monopoly
    const buyableTiles = edition.tiles.filter(
      (t) => t.kind === 'property' || t.kind === 'station'
    );
    const shuffledIndices = createShuffledDeckIndices(buyableTiles.length, rng);
    const pool = shuffledIndices.map((i) => buyableTiles[i]);
    const tilesPerPlayer = 2;

    for (let round = 0; round < tilesPerPlayer; round++) {
      for (const player of state.players) {
        const chosenIdx = pool.findIndex((candidate) => {
          if (state.ownership[candidate.id]) return false;
          // Temporarily test if this tile would instantly complete a color monopoly
          if (candidate.kind === 'property' && candidate.group) {
            const groupTiles = edition.tiles.filter(
              (t) => t.kind === 'property' && t.group === candidate.group
            );
            const alreadyOwnedInGroup = groupTiles.filter(
              (t) => state.ownership[t.id]?.ownerId === player.id
            ).length;
            if (alreadyOwnedInGroup + 1 >= groupTiles.length) {
              return false;
            }
          }
          return true;
        });

        if (chosenIdx >= 0) {
          const tile = pool.splice(chosenIdx, 1)[0];
          state.ownership[tile.id] = {
            ownerId: player.id,
            houses: 0,
            mortgaged: false,
          };
          player.matchStats.propertiesBought += 1;
        }
      }
    }

    pushLog(
      state,
      `⚡ Быстрый старт: каждому игроку выдано по ${tilesPerPlayer} стартовые улицы — торговля и рента активны с 1-го хода!`,
      'combo'
    );
  }

  return state;
}

export function detectRareDiceCombo(
  d1: number,
  d2: number,
  nextConsecutiveDoubles: number,
  player: GamePlayer,
  currencySymbol = 'M'
): RareComboInfo | null {
  const isDouble = d1 === d2;
  const sum = d1 + d2;
  const base = {
    diceSkinId: player.equipped.dice,
    playerId: player.id,
    playerName: player.name,
    dice: [d1, d2] as [number, number],
    timestamp: Date.now(),
  };

  if (isDouble && nextConsecutiveDoubles >= 3) {
    return {
      ...base,
      type: 'triple_double',
      title: 'Тройной дубль!',
      subtitle: 'Превышение скорости — отправление в Тюрьму',
      bonusCash: 0,
    };
  }
  if (d1 === 6 && d2 === 6) {
    return {
      ...base,
      type: 'double_six',
      title: 'Джекпот 6-6!',
      subtitle: `Легендарный бросок · +600 ${currencySymbol} и дополнительный ход`,
      bonusCash: 600,
    };
  }
  if (d1 === 1 && d2 === 1) {
    return {
      ...base,
      type: 'double_one',
      title: 'Змеиные глаза 1-1!',
      subtitle: `Редкий дубль · +400 ${currencySymbol} и дополнительный ход`,
      bonusCash: 400,
    };
  }
  if (isDouble) {
    return {
      ...base,
      type: 'double',
      title: `Дубль ${d1}-${d2}!`,
      subtitle: 'Кубики готовы — бросайте ещё раз!',
      bonusCash: 0,
    };
  }
  if (sum === 7) {
    return {
      ...base,
      type: 'lucky_seven',
      title: 'Счастливая семёрка!',
      subtitle: `Импульс удачи · +150 ${currencySymbol} бонуса`,
      bonusCash: 150,
    };
  }
  return null;
}

export function hasFullMonopoly(
  state: MonopolyGameState,
  ownerId: string,
  tile: BoardTile
): boolean {
  if (tile.kind !== 'property' || !tile.group) return false;
  const tiles = getBoardTiles(state.editionId);
  const groupTiles = tiles.filter(
    (t) => t.kind === 'property' && t.group === tile.group
  );
  return groupTiles.every((t) => {
    const own = state.ownership[t.id];
    return own && own.ownerId === ownerId && !own.mortgaged;
  });
}

export function calculateRent(
  state: MonopolyGameState,
  tileId: number,
  diceSum: number
): number {
  const tiles = getBoardTiles(state.editionId);
  const tile = tiles[tileId];
  const own = state.ownership[tileId];
  if (!tile || !own || own.mortgaged) return 0;

  const mult = state.rentMultiplier || 1;

  if (tile.kind === 'property' && tile.rents) {
    if (own.houses > 0) {
      return Math.round(
        tile.rents[Math.min(own.houses, tile.rents.length - 1)] * mult
      );
    }
    // Board-game rule: owning the whole group doubles the rent of its unmortgaged
    // streets even if another street of the group is mortgaged
    const wholeGroup = Boolean(tile.group) &&
      tiles
        .filter((t) => t.kind === 'property' && t.group === tile.group)
        .every((t) => state.ownership[t.id]?.ownerId === own.ownerId);
    return Math.round((wholeGroup ? tile.rents[0] * 2 : tile.rents[0]) * mult);
  }

  if (tile.kind === 'station' && tile.rents) {
    const ownedStations = tiles.filter(
      (t) =>
        t.kind === 'station' &&
        state.ownership[t.id]?.ownerId === own.ownerId &&
        !state.ownership[t.id]?.mortgaged
    ).length;
    return Math.round(
      tile.rents[Math.max(0, Math.min(ownedStations - 1, tile.rents.length - 1))] *
        mult
    );
  }

  if (tile.kind === 'utility') {
    // Board-game rule ×10: 4× the dice with one utility, 10× with both
    const ownedUtilities = tiles.filter(
      (t) =>
        t.kind === 'utility' &&
        state.ownership[t.id]?.ownerId === own.ownerId &&
        !state.ownership[t.id]?.mortgaged
    ).length;
    return Math.round(diceSum * (ownedUtilities >= 2 ? 100 : 40) * mult);
  }

  return 0;
}

function cloneState(state: MonopolyGameState): MonopolyGameState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      equipped: { ...p.equipped },
      matchStats: { ...p.matchStats },
    })),
    ownership: Object.fromEntries(
      Object.entries(state.ownership).map(([k, v]) => [Number(k), { ...v }])
    ),
    auction: state.auction
      ? {
          ...state.auction,
          activeBidderIds: [...state.auction.activeBidderIds],
        }
      : null,
    pendingTrade: state.pendingTrade
      ? {
          ...state.pendingTrade,
          offerTileIds: [...state.pendingTrade.offerTileIds],
          requestTileIds: [...state.pendingTrade.requestTileIds],
        }
      : null,
    lastSoundEvent: state.lastSoundEvent ? { ...state.lastSoundEvent } : null,
    chanceDeckOrder: state.chanceDeckOrder ? [...state.chanceDeckOrder] : undefined,
    treasuryDeckOrder: state.treasuryDeckOrder ? [...state.treasuryDeckOrder] : undefined,
    logs: [...state.logs],
  };
}

/** Bots with a feminine name; the chronicle speaks of them in the feminine. */
const FEMININE_BOT_NAMES = new Set(['Виктория']);

/** Past-tense verbs used in the chronicle, masculine -> feminine. */
const FEMININE_VERB_MAP: Record<string, string> = {
  приобрёл: 'приобрела',
  ушёл: 'ушла',
  прошёл: 'прошла',
  вышел: 'вышла',
  отправлен: 'отправлена',
  обанкротился: 'обанкротилась',
  отказался: 'отказалась',
};
for (const v of [
  'заплатил', 'оплатил', 'получил', 'прибыл', 'выбросил', 'построил', 'продал', 'заложил', 'выкупил',
  'выставил', 'предложил', 'забрал', 'открыл', 'поднял', 'стал', 'собрал', 'погасил', 'заглянул',
  'выиграл', 'встал', 'принял', 'отклонил', 'сделал', 'пропустил', 'бросил', 'отдал', 'остановился', 'победил',
]) {
  FEMININE_VERB_MAP[v] = v.endsWith('ся') ? `${v.slice(0, -2)}ась` : `${v}а`;
}
// Cyrillic-aware word match (\b does not see Cyrillic letters)
const FEMININE_VERB_RE = new RegExp(`(?<!\\p{L})(${Object.keys(FEMININE_VERB_MAP).join('|')})(?!\\p{L})`, 'gu');

function pushLog(
  state: MonopolyGameState,
  text: string,
  tone: 'info' | 'cash' | 'combo' | 'alert' = 'info'
) {
  // "Виктория заплатила", not "заплатил": fix verb endings for the subject that opens the line
  const subject = state.players.find((p) => text.startsWith(p.name) || text.startsWith(`⚠️ ${p.name}`) || text.startsWith(`✅ ${p.name}`));
  let line = text;
  if (subject?.isBot && FEMININE_BOT_NAMES.has(subject.name)) {
    // only the clause right after the name, up to the first sentence end
    const at = line.indexOf(subject.name) + subject.name.length;
    const end = line.slice(at).search(/[.!]/);
    const cut = end === -1 ? line.length : at + end;
    const clause = line.slice(at, cut).replace(FEMININE_VERB_RE, (w) => FEMININE_VERB_MAP[w] ?? w);
    line = line.slice(0, at) + clause + line.slice(cut);
  }
  state.logs = [makeLog(line, tone), ...state.logs].slice(0, 30);
}

export function getMaxRecoverableCash(
  state: MonopolyGameState,
  playerId: string
): number {
  const tiles = getBoardTiles(state.editionId);
  let recoverable = 0;
  for (const [tileKey, own] of Object.entries(state.ownership)) {
    if (own.ownerId !== playerId) continue;
    const tile = tiles[Number(tileKey)];
    if (!tile) continue;
    if (own.houses > 0 && tile.houseCost) {
      recoverable += own.houses * Math.floor(tile.houseCost * 0.5);
    }
    if (!own.mortgaged) {
      recoverable += Math.floor(tile.price * 0.5);
    }
  }
  return recoverable;
}

/**
 * Takes a player out of the game. Owing another player, everything goes to
 * that creditor (as in the board game): properties keep their mortgage,
 * buildings are sold back to the bank at half price for the creditor, and
 * any jail cards change hands. The creditor already received the full
 * payment, so the part the debtor could not cover is taken back: no money
 * is created. Owing the bank, the properties return to the bank.
 */
function finalizePlayerBankruptcy(
  state: MonopolyGameState,
  player: GamePlayer,
  creditorId: string | null = state.debtorId === player.id ? state.creditorId ?? null : null
) {
  const creditor =
    creditorId && creditorId !== player.id
      ? state.players.find((p) => p.id === creditorId && !p.bankrupt) ?? null
      : null;
  const shortfall = Math.max(0, -player.money);
  player.bankrupt = true;
  player.money = 0;
  if (state.debtorId === player.id) {
    state.debtorId = null;
    state.creditorId = null;
    state.purchaseDebtTileId = null;
  }
  if (
    state.pendingTrade &&
    (state.pendingTrade.fromPlayerId === player.id ||
      state.pendingTrade.toPlayerId === player.id)
  ) {
    state.pendingTrade = null;
  }
  if (creditor) {
    const tiles = getBoardTiles(state.editionId);
    let buildingCash = 0;
    let streets = 0;
    for (const [tileKey, own] of Object.entries(state.ownership)) {
      if (own.ownerId !== player.id) continue;
      const tile = tiles[Number(tileKey)];
      if (own.houses > 0 && tile?.houseCost) {
        buildingCash += own.houses * Math.floor(tile.houseCost * 0.5);
      }
      own.houses = 0;
      own.ownerId = creditor.id;
      streets += 1;
      // a mortgaged street taken over costs its new owner 10% of the mortgage
      if (own.mortgaged && tile) buildingCash -= Math.round(tile.price * 0.5 * 0.1);
    }
    creditor.money += buildingCash - Math.min(shortfall, creditor.money + buildingCash);
    creditor.jailFreeCards += player.jailFreeCards;
    player.jailFreeCards = 0;
    emitSound(state, 'bankruptcy', { actorId: player.id });
    const cur = state.currencySymbol || 'M';
    pushLog(
      state,
      `${player.name} обанкротился и выбыл из гонки! ${creditor.name} получает его имущество` +
        (streets ? ` (${streets} ${streets === 1 ? 'улица' : streets < 5 ? 'улицы' : 'улиц'})` : '') +
        (shortfall ? `, недоплата ${shortfall} ${cur} списана.` : '.'),
      'alert'
    );
  } else {
    for (const [tileKey, own] of Object.entries(state.ownership)) {
      if (own.ownerId === player.id) {
        delete state.ownership[Number(tileKey)];
      }
    }
    emitSound(state, 'bankruptcy', { actorId: player.id });
    pushLog(state, `${player.name} обанкротился и выбыл из гонки!`, 'alert');
  }

  const alive = state.players.filter((p) => !p.bankrupt);
  if (alive.length === 1) {
    state.winnerId = alive[0].id;
    state.phase = 'game_over';
    pushLog(state, `${alive[0].name} победил: все соперники выбыли!`, 'combo');
  } else if (state.phase === 'awaiting_debt') {
    state.phase = 'awaiting_end_turn';
  }
}

/**
 * Sells one building level back to the bank at half price and returns the
 * cash. Breaking a hotel needs 4 houses from the bank; if it has fewer, the
 * street drops to as many houses as are left (board-game rule), so the bank
 * limit of 32 houses always holds.
 */
function sellBuildingLevel(state: MonopolyGameState, own: { houses: number }, houseCost: number): number {
  const half = Math.floor(houseCost * 0.5);
  if (own.houses >= 5) {
    const free = Math.max(0, BANK_HOUSES - countBuildingsInUse(state).houses);
    const keep = Math.min(4, free);
    const levels = 5 - keep;
    own.houses = keep;
    return levels * half;
  }
  own.houses -= 1;
  return half;
}

function autoLiquidateForDebt(state: MonopolyGameState, player: GamePlayer) {
  const tiles = getBoardTiles(state.editionId);
  for (const [tileKey, own] of Object.entries(state.ownership)) {
    if (player.money >= 0) break;
    const tileId = Number(tileKey);
    const tile = tiles[tileId];
    if (!tile || own.ownerId !== player.id) continue;

    while (own.houses > 0 && player.money < 0 && tile.houseCost) {
      player.money += sellBuildingLevel(state, own, tile.houseCost);
    }
  }
  // Mortgage only once the colour group carries no buildings (board-game rule)
  for (const [tileKey, own] of Object.entries(state.ownership)) {
    if (player.money >= 0) break;
    const tileId = Number(tileKey);
    const tile = tiles[tileId];
    if (!tile || own.ownerId !== player.id) continue;
    if (groupHasBuildings(state, tileId)) {
      for (const g of tiles.filter((t) => t.kind === 'property' && t.group === tile.group)) {
        const go = state.ownership[g.id];
        while (go && go.ownerId === player.id && go.houses > 0 && g.houseCost) {
          player.money += sellBuildingLevel(state, go, g.houseCost);
        }
      }
    }
    if (!own.mortgaged && player.money < 0 && !groupHasBuildings(state, tileId)) {
      own.mortgaged = true;
      player.money += Math.floor(tile.price * 0.5);
    }
  }
}

function finishActionPhase(state: MonopolyGameState): void {
  const current = state.players[state.currentPlayerIndex];
  if (
    state.consecutiveDoubles > 0 &&
    state.consecutiveDoubles < 3 &&
    current &&
    !current.inJail &&
    !current.bankrupt &&
    state.phase !== 'game_over' &&
    state.phase !== 'awaiting_debt'
  ) {
    state.phase = 'awaiting_roll';
    state.pendingTileId = null;
    pushLog(state, `${current.name} выбросил дубль и бросает ещё раз!`, 'combo');
    return;
  }
  state.phase = 'awaiting_end_turn';
}

function handleBankruptcyCheck(
  state: MonopolyGameState,
  player: GamePlayer,
  creditorId: string | null = null
) {
  if (player.money >= 0) {
    if (state.debtorId === player.id) {
      state.debtorId = null;
      state.creditorId = null;
      state.purchaseDebtTileId = null;
      if (state.phase === 'awaiting_debt') {
        finishActionPhase(state);
      }
    }
    return;
  }

  // Humans with enough assets to survive enter 'awaiting_debt' so they can choose which houses to sell or properties to mortgage!
  if (!player.isBot) {
    const recoverable = getMaxRecoverableCash(state, player.id);
    if (player.money + recoverable >= 0) {
      state.debtorId = player.id;
      state.creditorId = creditorId;
      state.phase = 'awaiting_debt';
      const cur = state.currencySymbol || 'M';
      pushLog(
        state,
        `⚠️ ${player.name} ушёл в минус (${player.money} ${cur})! Продайте дома за 50% или заложите улицы, чтобы спастись от банкротства.`,
        'alert'
      );
      return;
    }
  }

  // Bots (or unrecoverable humans) auto-liquidate and bankrupt if still negative
  autoLiquidateForDebt(state, player);

  if (player.money < 0) {
    finalizePlayerBankruptcy(state, player, creditorId);
  }
}

function resolveLanding(
  state: MonopolyGameState,
  player: GamePlayer,
  diceSum: number,
  forcedCardIndex?: number
) {
  const edition = getEdition(state.editionId);
  const tiles = edition.tiles;
  const cur = state.currencySymbol || edition.currencySymbol;
  const tile = tiles[player.position];
  const previousCardId = state.lastCard?.id;
  state.lastCard = null;
  state.pendingTileId = null;

  if (tile.kind === 'corner_go' && !getHouseRules(state).exactGoBonus) {
    pushLog(state, `${player.name} остановился на Старте.`, 'info');
    finishActionPhase(state);
    return;
  }

  if (tile.kind === 'corner_go') {
    player.money += 500;
    emitSound(state, 'income_salary', { actorId: player.id, beneficiaryId: player.id, amount: 500 });
    pushLog(state, `${player.name} точно встал на Старт и получил бонус +500 ${cur}!`, 'cash');
    finishActionPhase(state);
    return;
  }

  if (tile.kind === 'corner_parking' && !getHouseRules(state).parkingJackpot) {
    pushLog(state, `${player.name} отдыхает на ${tile.name}.`, 'info');
    finishActionPhase(state);
    return;
  }

  if (tile.kind === 'corner_parking') {
    const payout = state.parkingPool;
    player.money += payout;
    state.parkingPool = 500;
    emitSound(state, 'income_salary', { actorId: player.id, beneficiaryId: player.id, amount: payout });
    pushLog(state, `${player.name} забрал фонд ${tile.name}: +${payout} ${cur}!`, 'cash');
    finishActionPhase(state);
    return;
  }

  if (tile.kind === 'corner_goto_jail') {
    player.position = JAIL_TILE_ID;
    player.inJail = true;
    player.jailTurns = 0;
    state.consecutiveDoubles = 0;
    emitSound(state, 'jail_enter', { actorId: player.id });
    pushLog(state, `${player.name} отправлен в Тюрьму!`, 'alert');
    finishActionPhase(state);
    return;
  }

  if (tile.kind === 'corner_jail') {
    pushLog(state, `${player.name} заглянул в ${tile.name} (в гостях).`, 'info');
    finishActionPhase(state);
    return;
  }

  if (tile.kind === 'tax') {
    const tax = tile.taxAmount || 1000;
    player.money -= tax;
    payToBank(state, tax);
    emitSound(state, 'tax_paid', { actorId: player.id, amount: tax });
    pushLog(state, `${player.name} оплатил ${tile.name}: -${tax} ${cur}.`, 'alert');
    handleBankruptcyCheck(state, player);
    if (state.phase !== 'game_over' && state.phase !== 'awaiting_debt') {
      finishActionPhase(state);
    }
    return;
  }

  if (tile.kind === 'chance' || tile.kind === 'treasury') {
    const isChance = tile.kind === 'chance';
    const deck = isChance ? edition.chanceCards : edition.treasuryCards;
    let idx: number;
    if (forcedCardIndex !== undefined) {
      idx = Math.abs(forcedCardIndex) % deck.length;
    } else {
      const drawn = drawNextDeckCardIndex(
        isChance ? state.chanceDeckOrder : state.treasuryDeckOrder,
        deck.length,
        previousCardId,
        deck
      );
      idx = drawn.idx;
      if (isChance) {
        state.chanceDeckOrder = drawn.nextOrder;
      } else {
        state.treasuryDeckOrder = drawn.nextOrder;
      }
    }
    const card: EventCard = deck[idx];
    state.lastCard = card;
    pushLog(state, `${player.name} открыл карту «${card.title}»: ${card.description}`, 'combo');

    let cardNetCash = 0;
    if (card.cashDelta) {
      player.money += card.cashDelta;
      cardNetCash += card.cashDelta;
      if (card.cashDelta < 0) {
        payToBank(state, Math.abs(card.cashDelta));
      }
    }
    if (card.repairPerHouse || card.repairPerHotel) {
      let cost = 0;
      for (const o of Object.values(state.ownership)) {
        if (o.ownerId !== player.id || o.houses <= 0) continue;
        cost += o.houses >= 5 ? card.repairPerHotel ?? 0 : o.houses * (card.repairPerHouse ?? 0);
      }
      if (cost > 0) {
        player.money -= cost;
        cardNetCash -= cost;
        payToBank(state, cost);
        pushLog(state, `${player.name} оплатил ремонт зданий: -${cost} ${cur}.`, 'alert');
      }
    }
    if (card.jailFree) {
      player.jailFreeCards += 1;
    }
    if (card.collectFromEach) {
      for (const other of state.players) {
        if (other.id !== player.id && !other.bankrupt) {
          other.money -= card.collectFromEach;
          player.money += card.collectFromEach;
          cardNetCash += card.collectFromEach;
          handleBankruptcyCheck(state, other, player.id);
        }
      }
    }
    if (card.payEach) {
      for (const other of state.players) {
        if (other.id !== player.id && !other.bankrupt) {
          player.money -= card.payEach;
          other.money += card.payEach;
          cardNetCash -= card.payEach;
        }
      }
    }
    if (card.goToJail) {
      player.position = JAIL_TILE_ID;
      player.inJail = true;
      player.jailTurns = 0;
      state.consecutiveDoubles = 0;
      emitSound(state, 'jail_enter', { actorId: player.id });
    } else if (card.moveToNearest === 'station') {
      let pos = player.position;
      for (let k = 1; k <= BOARD_SIZE; k++) {
        const id = (player.position + k) % BOARD_SIZE;
        if (tiles[id]?.kind === 'station') {
          pos = id;
          break;
        }
      }
      if (pos < player.position) {
        player.money += state.goSalary;
        cardNetCash += state.goSalary;
      }
      player.position = pos;
      state.nextRentMultiplier = 2;
      resolveLanding(state, player, diceSum);
      state.nextRentMultiplier = undefined;
      return;
    } else if (card.moveTo !== undefined) {
      if (card.moveTo <= player.position) {
        player.money += state.goSalary;
        cardNetCash += state.goSalary;
      }
      player.position = card.moveTo;
      emitSound(state, cardNetCash > 0 ? 'income_salary' : 'card_draw', {
        actorId: player.id,
        beneficiaryId: cardNetCash > 0 ? player.id : undefined,
        amount: Math.abs(cardNetCash) || undefined,
      });
      // The card moves the token: the new tile takes effect (buy, rent, tax...),
      // except Start (salary already paid above) and another card tile.
      const target = tiles[card.moveTo];
      if (target && target.kind !== 'chance' && target.kind !== 'treasury' && target.kind !== 'corner_go') {
        resolveLanding(state, player, diceSum);
        return;
      }
    } else if (card.moveSteps) {
      const nextPos = (player.position + card.moveSteps + BOARD_SIZE) % BOARD_SIZE;
      if (player.position + card.moveSteps >= BOARD_SIZE) {
        player.money += state.goSalary;
        emitSound(state, 'income_salary', {
          actorId: player.id,
          beneficiaryId: player.id,
          amount: state.goSalary,
        });
      }
      player.position = nextPos;
      const movedTile = tiles[nextPos];
      if (movedTile.kind !== 'chance' && movedTile.kind !== 'treasury') {
        resolveLanding(state, player, diceSum);
        return;
      }
      emitSound(state, 'card_draw', { actorId: player.id });
    } else if (cardNetCash > 0) {
      emitSound(state, 'income_salary', {
        actorId: player.id,
        beneficiaryId: player.id,
        amount: cardNetCash,
      });
    } else if (cardNetCash < 0) {
      emitSound(state, 'tax_paid', { actorId: player.id, amount: Math.abs(cardNetCash) });
    } else {
      emitSound(state, 'card_draw', { actorId: player.id });
    }

    handleBankruptcyCheck(state, player);
    if (state.phase !== 'game_over' && state.phase !== 'awaiting_debt') {
      finishActionPhase(state);
    }
    return;
  }

  // Buyable tiles: property, station, utility
  const own = state.ownership[tile.id];
  if (!own) {
    // People may still buy by mortgaging (and selling buildings) afterwards
    const canRaise = !player.isBot && player.money + getMaxRecoverableCash(state, player.id) >= tile.price;
    if (player.money >= tile.price || canRaise) {
      state.pendingTileId = tile.id;
      state.phase = 'awaiting_buy';
      pushLog(state, `${player.name} прибыл в «${tile.name}» (${tile.price} ${cur}).`, 'info');
    } else {
      pushLog(state, `${player.name} не хватает средств на покупку «${tile.name}» — улица уходит на аукцион.`, 'info');
      startAuction(state, tile, player, `${player.name} не хватает средств на «${tile.name}», ставок нет.`);
    }
    return;
  }

  if (own.ownerId === player.id) {
    pushLog(state, `${player.name} отдыхает в собственном городе «${tile.name}».`, 'info');
    finishActionPhase(state);
    return;
  }

  if (own.mortgaged) {
    pushLog(state, `«${tile.name}» в залоге — рента не взимается.`, 'info');
    finishActionPhase(state);
    return;
  }

  const owner = state.players.find((p) => p.id === own.ownerId);
  const rent = calculateRent(state, tile.id, diceSum) * (state.nextRentMultiplier ?? 1);
  player.money -= rent;
  if (owner && !owner.bankrupt) {
    owner.money += rent;
    owner.matchStats.rentCollected += rent;
    emitSound(state, 'rent_received', {
      actorId: player.id,
      beneficiaryId: owner.id,
      amount: rent,
    });
    pushLog(
      state,
      `${player.name} заплатил ${rent} ${cur} ренты игроку ${owner.name} за «${tile.name}».`,
      'cash'
    );
  }
  handleBankruptcyCheck(state, player, owner && !owner.bankrupt ? owner.id : null);
  if (state.phase !== 'game_over' && state.phase !== 'awaiting_debt') {
    finishActionPhase(state);
  }
}

export function rollDiceAndMove(
  prevState: MonopolyGameState,
  forcedDice?: [number, number],
  forcedCardIndex?: number
): MonopolyGameState {
  if (prevState.phase !== 'awaiting_roll') return prevState;
  const state = cloneState(prevState);
  const player = state.players[state.currentPlayerIndex];
  if (!player || player.bankrupt) return state;

  const cur = state.currencySymbol || 'M';
  const d1 = forcedDice ? forcedDice[0] : Math.floor(Math.random() * 6) + 1;
  const d2 = forcedDice ? forcedDice[1] : Math.floor(Math.random() * 6) + 1;
  const sum = d1 + d2;
  const isDouble = d1 === d2;

  state.lastDice = [d1, d2];
  state.lastDiceRollSeq = (state.lastDiceRollSeq ?? 0) + 1;
  state.lastCard = null;
  state.lastCombo = null;

  if (player.inJail) {
    if (isDouble) {
      player.inJail = false;
      player.jailTurns = 0;
      player.matchStats.doublesRolled += 1;
      state.consecutiveDoubles = 0;
      state.lastCombo = detectRareDiceCombo(d1, d2, 1, player, cur);
      if (!getHouseRules(state).diceBonuses) state.lastCombo = withoutDiceBonus(state.lastCombo);
      if (state.lastCombo?.bonusCash) {
        player.money += state.lastCombo.bonusCash;
      }
      emitSound(state, 'jail_exit', { actorId: player.id });
      pushLog(state, `${player.name} выбросил дубль ${d1}-${d2} и вышел из Тюрьмы!`, 'combo');
    } else {
      player.jailTurns += 1;
      if (player.jailTurns >= 3) {
        player.money -= JAIL_BAIL;
        payToBank(state, JAIL_BAIL);
        player.inJail = false;
        player.jailTurns = 0;
        emitSound(state, 'jail_exit', { actorId: player.id, amount: JAIL_BAIL });
        pushLog(state, `${player.name} заплатил штраф ${JAIL_BAIL} ${cur} и вышел на свободу.`, 'info');
        handleBankruptcyCheck(state, player);
        if (state.phase === 'game_over') return state;
      } else {
        pushLog(state, `${player.name} выбросил ${d1}-${d2} и остаётся в Тюрьме (${player.jailTurns}/3).`, 'info');
        state.phase = 'awaiting_end_turn';
        return state;
      }
    }
  } else {
    const nextDoubles = isDouble ? state.consecutiveDoubles + 1 : 0;
    state.consecutiveDoubles = nextDoubles;
    if (isDouble) {
      player.matchStats.doublesRolled += 1;
    }

    const rawCombo = detectRareDiceCombo(d1, d2, nextDoubles, player, cur);
    const combo = getHouseRules(state).diceBonuses ? rawCombo : withoutDiceBonus(rawCombo);
    if (combo) {
      state.lastCombo = combo;
      if (combo.bonusCash > 0) {
        player.money += combo.bonusCash;
      }
      pushLog(state, `${player.name}: ${combo.title} (${combo.subtitle})`, 'combo');
    }

    if (combo?.type === 'triple_double') {
      player.position = JAIL_TILE_ID;
      player.inJail = true;
      player.jailTurns = 0;
      state.consecutiveDoubles = 0;
      emitSound(state, 'jail_enter', { actorId: player.id });
      state.phase = 'awaiting_end_turn';
      return state;
    }
  }

  const oldPos = player.position;
  const newPos = (oldPos + sum) % BOARD_SIZE;
  if (oldPos + sum >= BOARD_SIZE && newPos !== 0) {
    player.money += state.goSalary;
    emitSound(state, 'income_salary', {
      actorId: player.id,
      beneficiaryId: player.id,
      amount: state.goSalary,
    });
    pushLog(state, `${player.name} прошёл круг и получил +${state.goSalary} ${cur}!`, 'cash');
  } else if (oldPos + sum >= BOARD_SIZE && newPos === 0) {
    player.money += state.goSalary;
  }

  player.position = newPos;
  resolveLanding(state, player, sum, forcedCardIndex);
  return state;
}

/**
 * Calls off a purchase made on credit (see buyCurrentProperty): the money
 * comes back, the street goes to auction as in the board game. Only while
 * that purchase is the debt, before anything else happened.
 */
export function cancelCreditPurchase(prevState: MonopolyGameState, playerId: string): MonopolyGameState {
  const tileId = prevState.purchaseDebtTileId;
  if (prevState.phase !== 'awaiting_debt' || prevState.debtorId !== playerId || tileId == null) return prevState;
  const state = cloneState(prevState);
  const tiles = getBoardTiles(state.editionId);
  const tile = tiles[tileId];
  const player = state.players.find((p) => p.id === playerId);
  const own = state.ownership[tileId];
  if (!tile || !player || !own || own.ownerId !== playerId || own.houses > 0) return prevState;
  // The price comes back; if the new street itself was mortgaged meanwhile, keep the half already paid out
  player.money += own.mortgaged ? tile.price - Math.floor(tile.price * 0.5) : tile.price;
  delete state.ownership[tileId];
  player.matchStats.propertiesBought = Math.max(0, player.matchStats.propertiesBought - 1);
  state.debtorId = null;
  state.creditorId = null;
  state.purchaseDebtTileId = null;
  state.phase = 'awaiting_end_turn';
  pushLog(state, `${player.name} отказался от покупки «${tile.name}» — улица уходит на аукцион.`, 'info');
  startAuction(state, tile, player, `Ставок на «${tile.name}» нет.`);
  if (player.money < 0) {
    // mortgages made meanwhile stay; if still short, it is a real debt now
    handleBankruptcyCheck(state, player);
  }
  return state;
}

export function buyCurrentProperty(prevState: MonopolyGameState): MonopolyGameState {
  if (prevState.phase !== 'awaiting_buy' || prevState.pendingTileId === null) {
    return prevState;
  }
  const state = cloneState(prevState);
  const tiles = getBoardTiles(state.editionId);
  const cur = state.currencySymbol || 'M';
  const player = state.players[state.currentPlayerIndex];
  const tile =
    state.pendingTileId !== null ? tiles[state.pendingTileId] : undefined;
  const canRaise = !player.isBot && player.money + getMaxRecoverableCash(state, player.id) >= (tile?.price ?? 0);
  if (!tile || state.ownership[tile.id] || (player.money < tile.price && !canRaise)) {
    state.pendingTileId = null;
    finishActionPhase(state);
    return state;
  }
  const short = tile.price - player.money;

  player.money -= tile.price;
  player.matchStats.propertiesBought += 1;
  state.ownership[tile.id] = {
    ownerId: player.id,
    houses: 0,
    mortgaged: false,
  };
  state.pendingTileId = null;
  pushLog(state, `${player.name} приобрёл «${tile.name}» за ${tile.price} ${cur}!`, 'cash');

  if (hasFullMonopoly(state, player.id, tile)) {
    emitSound(state, 'monopoly_complete', { actorId: player.id, amount: tile.price });
    pushLog(state, `${player.name} собрал весь квартал! Рента удвоена и открыто строительство.`, 'combo');
  } else {
    emitSound(state, 'property_buy', { actorId: player.id, amount: tile.price });
  }
  if (player.money < 0) {
    pushLog(state, `Не хватает ${short} ${cur}: заложите улицы или продайте дома, чтобы оплатить покупку.`, 'alert');
    handleBankruptcyCheck(state, player);
    if (state.phase === 'awaiting_debt') state.purchaseDebtTileId = tile.id;
    if (state.phase === 'awaiting_debt' || state.phase === 'game_over') return state;
  }
  finishActionPhase(state);
  return state;
}

function finalizeAuction(state: MonopolyGameState, winnerId: string | null) {
  const auction = state.auction;
  if (!auction) return;
  const tiles = getBoardTiles(state.editionId);
  const cur = state.currencySymbol || 'M';
  const tile = tiles[auction.tileId];
  state.auction = null;
  finishActionPhase(state);

  if (!winnerId || !tile) {
    emitSound(state, 'auction_pass');
    if (tile) {
      pushLog(state, `Аукцион за «${tile.name}» завершился без ставок.`, 'info');
    }
    return;
  }

  const winner = state.players.find((p) => p.id === winnerId && !p.bankrupt);
  if (!winner || winner.money < auction.currentBid) {
    emitSound(state, 'auction_pass');
    pushLog(state, `Аукцион за «${tile.name}» отменён.`, 'info');
    return;
  }

  winner.money -= auction.currentBid;
  winner.matchStats.propertiesBought += 1;
  state.ownership[tile.id] = {
    ownerId: winner.id,
    houses: 0,
    mortgaged: false,
  };
  emitSound(state, 'auction_win', {
    actorId: winner.id,
    beneficiaryId: winner.id,
    amount: auction.currentBid,
  });
  pushLog(
    state,
    `Продано! ${winner.name} выиграл аукцион за «${tile.name}» (${auction.currentBid} ${cur})!`,
    'combo'
  );
  if (hasFullMonopoly(state, winner.id, tile)) {
    pushLog(
      state,
      `${winner.name} собрал весь квартал на аукционе!`,
      'combo'
    );
  }
}

/**
 * Puts an unowned tile up for auction (declined, or the player who landed
 * cannot afford it), as the board game does. Everyone with enough cash may
 * bid, the player who landed included, starting with the next player.
 */
function startAuction(state: MonopolyGameState, tile: BoardTile, player: GamePlayer, noBiddersLog: string): void {
  const cur = state.currencySymbol || 'M';
  if (getHouseRules(state).auctions === false) {
    // House rule: no auctions, the street simply stays with the bank
    emitSound(state, 'auction_pass', { actorId: player.id });
    pushLog(state, noBiddersLog.replace(/, ставок нет\.$/, '.'), 'info');
    finishActionPhase(state);
    return;
  }
  // Board game: bidding may start at any price; we open at 10% so auctions stay short
  const minStartBid = Math.max(50, Math.round((tile.price * 0.1) / 50) * 50);
  // Build bidder order starting from the next player after the decliner so everyone gets a fair bid
  const orderedBidders: string[] = [];
  const total = state.players.length;
  for (let offset = 1; offset <= total; offset++) {
    const candidate = state.players[(state.currentPlayerIndex + offset) % total];
    if (candidate && !candidate.bankrupt && candidate.money >= minStartBid) {
      orderedBidders.push(candidate.id);
    }
  }

  if (orderedBidders.length === 0) {
    emitSound(state, 'auction_pass', { actorId: player.id });
    pushLog(state, noBiddersLog, 'info');
    finishActionPhase(state);
    return;
  }

  const auction: AuctionState = {
    tileId: tile.id,
    currentBid: minStartBid,
    highestBidderId: null,
    activeBidderIds: orderedBidders,
    turnBidderIndex: 0,
    // the smallest raise grows with the price: 5% (in 50s), so bids on a 3000 street move by 150
    minIncrement: Math.max(50, Math.round((tile.price * 0.05) / 50) * 50),
    bidsCount: 0,
  };
  state.auction = auction;
  state.phase = 'awaiting_auction';
  emitSound(state, 'auction_start', { actorId: player.id, amount: minStartBid });
  pushLog(
    state,
    `${player.name} выставил «${tile.name}» на аукцион! Стартовая ставка: ${minStartBid} ${cur}.`,
    'combo'
  );
}

export function declineCurrentProperty(prevState: MonopolyGameState): MonopolyGameState {
  if (prevState.phase !== 'awaiting_buy') return prevState;
  const state = cloneState(prevState);
  const tiles = getBoardTiles(state.editionId);
  const cur = state.currencySymbol || 'M';
  const player = state.players[state.currentPlayerIndex];
  const tile =
    state.pendingTileId !== null ? tiles[state.pendingTileId] : null;
  state.pendingTileId = null;

  if (!tile || state.ownership[tile.id]) {
    finishActionPhase(state);
    return state;
  }

  startAuction(state, tile, player, `${player.name} отказался от покупки «${tile.name}».`);
  return state;
}

export function placeAuctionBid(
  prevState: MonopolyGameState,
  playerId: string,
  bidAmount: number
): MonopolyGameState {
  if (prevState.phase !== 'awaiting_auction' || !prevState.auction) {
    return prevState;
  }
  const state = cloneState(prevState);
  const auction = state.auction!;
  const currentBidderId = auction.activeBidderIds[auction.turnBidderIndex];
  if (currentBidderId !== playerId) return prevState;

  const bidder = state.players.find((p) => p.id === playerId && !p.bankrupt);
  if (!bidder) return prevState;

  const minRequired =
    auction.highestBidderId === null
      ? auction.currentBid
      : auction.currentBid + auction.minIncrement;
  if (!Number.isFinite(bidAmount)) return prevState;
  const safeAmount = Math.floor(bidAmount);
  if (
    !Number.isFinite(minRequired) ||
    safeAmount <= 0 ||
    safeAmount < minRequired ||
    bidder.money < safeAmount
  ) {
    return prevState;
  }

  const cur = state.currencySymbol || 'M';
  const tile = getBoardTiles(state.editionId)[auction.tileId];
  auction.currentBid = safeAmount;
  auction.highestBidderId = bidder.id;
  auction.bidsCount += 1;

  pushLog(
    state,
    `${bidder.name} поднял ставку за «${tile?.name ?? 'лот'}» до ${safeAmount} ${cur}.`,
    'cash'
  );

  // If this bidder is the only remaining active participant, they win immediately!
  if (auction.activeBidderIds.length <= 1) {
    finalizeAuction(state, bidder.id);
    return state;
  }

  auction.turnBidderIndex =
    (auction.turnBidderIndex + 1) % auction.activeBidderIds.length;
  emitSound(state, 'auction_bid', {
    actorId: bidder.id,
    amount: safeAmount,
    step: auction.bidsCount,
  });
  return state;
}

export function passAuction(
  prevState: MonopolyGameState,
  playerId: string
): MonopolyGameState {
  if (prevState.phase !== 'awaiting_auction' || !prevState.auction) {
    return prevState;
  }
  const state = cloneState(prevState);
  const auction = state.auction!;
  const currentBidderId = auction.activeBidderIds[auction.turnBidderIndex];
  if (currentBidderId !== playerId) return prevState;

  const passer = state.players.find((p) => p.id === playerId);
  auction.activeBidderIds.splice(auction.turnBidderIndex, 1);
  if (passer) {
    pushLog(state, `${passer.name} вышел из торгов.`, 'info');
  }

  if (auction.activeBidderIds.length === 0) {
    finalizeAuction(state, auction.highestBidderId);
    return state;
  }

  if (
    auction.activeBidderIds.length === 1 &&
    auction.highestBidderId === auction.activeBidderIds[0]
  ) {
    finalizeAuction(state, auction.highestBidderId);
    return state;
  }

  auction.turnBidderIndex = auction.turnBidderIndex % auction.activeBidderIds.length;
  emitSound(state, 'auction_pass', { actorId: playerId });
  return state;
}

export function payJailBail(prevState: MonopolyGameState): MonopolyGameState {
  if (prevState.phase !== 'awaiting_roll') return prevState;
  const state = cloneState(prevState);
  const cur = state.currencySymbol || 'M';
  const player = state.players[state.currentPlayerIndex];
  if (!player.inJail || player.money < JAIL_BAIL) return prevState;

  player.money -= JAIL_BAIL;
  payToBank(state, JAIL_BAIL);
  player.inJail = false;
  player.jailTurns = 0;
  emitSound(state, 'jail_exit', { actorId: player.id, amount: JAIL_BAIL });
  pushLog(state, `${player.name} заплатил штраф ${JAIL_BAIL} ${cur} и вышел на свободу.`, 'info');
  return state;
}

export function useJailFreeCard(prevState: MonopolyGameState): MonopolyGameState {
  if (prevState.phase !== 'awaiting_roll') return prevState;
  const state = cloneState(prevState);
  const player = state.players[state.currentPlayerIndex];
  if (!player.inJail || player.jailFreeCards <= 0) return prevState;

  player.jailFreeCards -= 1;
  player.inJail = false;
  player.jailTurns = 0;
  emitSound(state, 'jail_exit', { actorId: player.id });
  pushLog(state, `${player.name} использовал пропуск и покинул Тюрьму!`, 'combo');
  return state;
}

/** Phases in which any player may manage their streets (build, sell, mortgage, redeem),
 *  not only the one whose turn it is: as in the board game, between turns too. */
const OPEN_ASSET_PHASES: TurnPhase[] = ['awaiting_roll', 'awaiting_end_turn', 'awaiting_buy'];

/** May this player manage their streets right now? Their turn, their debt, or an open phase. */
export function canManageAssetsNow(state: MonopolyGameState, playerId: string): boolean {
  const p = state.players.find((x) => x.id === playerId);
  if (!p || p.bankrupt || state.phase === 'game_over') return false;
  if (state.phase === 'awaiting_debt') return state.debtorId === playerId;
  if (state.players[state.currentPlayerIndex]?.id === playerId) return state.phase !== 'awaiting_auction';
  return OPEN_ASSET_PHASES.includes(state.phase);
}

/** True when any street of the tile's colour group has buildings (board-game rule:
 *  then no street of the group may be mortgaged or traded). */
export function groupHasBuildings(state: MonopolyGameState, tileId: number): boolean {
  const tiles = getBoardTiles(state.editionId);
  const tile = tiles[tileId];
  if (!tile || tile.kind !== 'property' || !tile.group) return (state.ownership[tileId]?.houses ?? 0) > 0;
  return tiles.some((t) => t.kind === 'property' && t.group === tile.group && (state.ownership[t.id]?.houses ?? 0) > 0);
}

/** Houses and hotels the bank has, as in the board game. */
export const BANK_HOUSES = 32;
export const BANK_HOTELS = 12;

/** Houses (levels 1-4) and hotels (level 5) standing on the board. */
export function countBuildingsInUse(state: MonopolyGameState): { houses: number; hotels: number } {
  let houses = 0;
  let hotels = 0;
  for (const own of Object.values(state.ownership)) {
    if (own.houses >= 5) hotels += 1;
    else houses += own.houses;
  }
  return { houses, hotels };
}

function groupLevels(state: MonopolyGameState, tile: BoardTile): number[] {
  const tiles = getBoardTiles(state.editionId);
  return tiles
    .filter((t) => t.kind === 'property' && t.group === tile.group)
    .map((t) => state.ownership[t.id]?.houses ?? 0);
}

/**
 * Why `playerId` may not build on `tileId` right now (turn aside), or null.
 * Board-game rules: whole colour group unmortgaged, build evenly across it,
 * and only while the bank has houses (32) or hotels (12) left.
 */
export function getBuildBlockReason(
  state: MonopolyGameState,
  tileId: number,
  playerId: string
): string | null {
  const tile = getBoardTiles(state.editionId)[tileId];
  const own = state.ownership[tileId];
  const player = state.players.find((p) => p.id === playerId);
  if (!tile || tile.kind !== 'property' || !tile.houseCost || !own || !player) return 'Здесь нельзя строить';
  if (own.ownerId !== playerId) return 'Это не ваш город';
  if (own.houses >= 5) return 'Максимальный уровень (Отель построен)';
  if (own.mortgaged) return 'Сначала выкупите город из залога';
  if (!hasFullMonopoly(state, playerId, tile)) return 'Соберите весь квартал без залогов, чтобы строить';
  const levels = groupLevels(state, tile);
  if (own.houses > Math.min(...levels)) return 'Стройте равномерно: сначала дома на других улицах квартала';
  const stock = countBuildingsInUse(state);
  if (own.houses === 4 && stock.hotels >= BANK_HOTELS) return `В банке кончились отели (${BANK_HOTELS})`;
  if (own.houses < 4 && stock.houses >= BANK_HOUSES) return `В банке кончились дома (${BANK_HOUSES})`;
  const cur = state.currencySymbol || 'M';
  if (player.money < tile.houseCost) return `Недостаточно средств (нужно ${tile.houseCost} ${cur})`;
  return null;
}

/** Why `playerId` may not sell a building on `tileId` (turn aside), or null. Sell evenly. */
export function getSellBlockReason(
  state: MonopolyGameState,
  tileId: number,
  playerId: string
): string | null {
  const tile = getBoardTiles(state.editionId)[tileId];
  const own = state.ownership[tileId];
  if (!tile || tile.kind !== 'property' || !tile.houseCost || !own) return 'Здесь нечего продавать';
  if (own.ownerId !== playerId) return 'Это не ваш город';
  if (own.houses <= 0) return 'Здесь нет домов';
  if (own.houses < Math.max(...groupLevels(state, tile))) return 'Продавайте равномерно: сначала с более застроенных улиц';
  return null;
}

export function buildHouse(
  prevState: MonopolyGameState,
  tileId: number,
  playerId?: string
): MonopolyGameState {
  if (prevState.phase === 'game_over') return prevState;
  const state = cloneState(prevState);
  const tiles = getBoardTiles(state.editionId);
  const cur = state.currencySymbol || 'M';
  // the player building: whoever asks, if they may manage streets now (between turns too)
  const current = state.players.find((p) => p.id === (playerId ?? state.players[state.currentPlayerIndex]?.id));
  if (!current || !canManageAssetsNow(state, current.id) || state.phase === 'awaiting_debt') return prevState;

  const tile = tiles[tileId];
  const own = state.ownership[tileId];
  if (!tile || !tile.houseCost || !own || getBuildBlockReason(state, tileId, current.id)) {
    return prevState;
  }

  current.money -= tile.houseCost;
  own.houses += 1;
  current.matchStats.housesBuilt += 1;
  const isHotel = own.houses === 5;
  const label = isHotel ? 'отель' : `дом №${own.houses}`;
  emitSound(state, isHotel ? 'build_hotel' : 'build_house', {
    actorId: current.id,
    amount: tile.houseCost,
  });
  pushLog(
    state,
    `${current.name} построил ${label} в «${tile.name}» за ${tile.houseCost} ${cur}.`,
    'cash'
  );
  return state;
}

/**
 * One house on every street of the colour group that can take one now
 * (lowest first, so the build stays even): "+1 дом на квартал".
 */
export function buildHouseRound(prevState: MonopolyGameState, tileId: number, playerId?: string): MonopolyGameState {
  const tiles = getBoardTiles(prevState.editionId);
  const tile = tiles[tileId];
  if (!tile || tile.kind !== 'property' || !tile.group) return prevState;
  const group = tiles
    .filter((t) => t.kind === 'property' && t.group === tile.group)
    .sort((a, b) => (prevState.ownership[a.id]?.houses ?? 0) - (prevState.ownership[b.id]?.houses ?? 0));
  let state = prevState;
  for (const t of group) state = buildHouse(state, t.id, playerId);
  return state;
}

export function sellHouse(
  prevState: MonopolyGameState,
  tileId: number,
  playerId?: string
): MonopolyGameState {
  if (prevState.phase === 'game_over') return prevState;
  const state = cloneState(prevState);
  const tiles = getBoardTiles(state.editionId);
  const cur = state.currencySymbol || 'M';
  const current = state.players[state.currentPlayerIndex];
  const actorId = playerId || current.id;
  const actor = state.players.find((p) => p.id === actorId && !p.bankrupt);
  if (!actor) return prevState;

  const isDebtOwner = state.phase === 'awaiting_debt' && state.debtorId === actor.id;
  if (!canManageAssetsNow(state, actor.id)) return prevState;

  const tile = tiles[tileId];
  const own = state.ownership[tileId];
  if (!tile || !tile.houseCost || !own || getSellBlockReason(state, tileId, actor.id)) {
    return prevState;
  }

  const wasHotel = own.houses >= 5;
  const refund = sellBuildingLevel(state, own, tile.houseCost);
  actor.money += refund;
  emitSound(state, 'mortgage', { actorId: actor.id, amount: refund });
  pushLog(
    state,
    `${actor.name} продал ${wasHotel ? 'отель' : 'дом'} в «${tile.name}» за +${refund} ${cur} (50%).`,
    'cash'
  );

  if (isDebtOwner && actor.money >= 0) {
    state.debtorId = null;
    state.creditorId = null;
    state.purchaseDebtTileId = null;
    pushLog(state, `✅ ${actor.name} погасил долг и остался в игре!`, 'combo');
    finishActionPhase(state);
  }
  return state;
}

export function toggleMortgage(
  prevState: MonopolyGameState,
  tileId: number,
  playerId?: string
): MonopolyGameState {
  if (prevState.phase === 'game_over') return prevState;
  const state = cloneState(prevState);
  const tiles = getBoardTiles(state.editionId);
  const cur = state.currencySymbol || 'M';
  const current = state.players[state.currentPlayerIndex];
  const actorId = playerId || current.id;
  const actor = state.players.find((p) => p.id === actorId && !p.bankrupt);
  if (!actor) return prevState;

  const isDebtOwner = state.phase === 'awaiting_debt' && state.debtorId === actor.id;
  if (!canManageAssetsNow(state, actor.id)) return prevState;

  const tile = tiles[tileId];
  const own = state.ownership[tileId];
  if (!tile || !own || own.ownerId !== actor.id) return prevState;

  if (!own.mortgaged) {
    if (groupHasBuildings(state, tileId)) return prevState;
    own.mortgaged = true;
    const credit = Math.floor(tile.price * 0.5);
    actor.money += credit;
    emitSound(state, 'mortgage', { actorId: actor.id, amount: credit });
    pushLog(state, `${actor.name} заложил «${tile.name}» и получил +${credit} ${cur}.`, 'info');
    if (isDebtOwner && actor.money >= 0) {
      state.debtorId = null;
      state.creditorId = null;
      state.purchaseDebtTileId = null;
      pushLog(state, `✅ ${actor.name} погасил долг и остался в игре!`, 'combo');
      finishActionPhase(state);
    }
  } else {
    if (isDebtOwner) return prevState;
    const redeemCost = Math.floor(tile.price * 0.55);
    if (actor.money < redeemCost) return prevState;
    own.mortgaged = false;
    actor.money -= redeemCost;
    emitSound(state, 'redeem', { actorId: actor.id, amount: redeemCost });
    pushLog(state, `${actor.name} выкупил «${tile.name}» из залога за ${redeemCost} ${cur}.`, 'cash');
  }
  return state;
}

export function declareBankruptcy(
  prevState: MonopolyGameState,
  playerId: string
): MonopolyGameState {
  if (prevState.phase === 'game_over') return prevState;
  const state = cloneState(prevState);
  const player = state.players.find((p) => p.id === playerId && !p.bankrupt);
  if (!player) return prevState;
  finalizePlayerBankruptcy(state, player);
  if (
    state.phase !== 'game_over' &&
    state.players[state.currentPlayerIndex]?.id === player.id
  ) {
    const total = state.players.length;
    let nextIdx = (state.currentPlayerIndex + 1) % total;
    let guards = 0;
    while (state.players[nextIdx].bankrupt && guards < total) {
      nextIdx = (nextIdx + 1) % total;
      guards++;
    }
    state.currentPlayerIndex = nextIdx;
    state.phase = 'awaiting_roll';
    state.pendingTileId = null;
    state.consecutiveDoubles = 0;
  }
  return state;
}

export interface ProposeTradeInput {
  fromPlayerId: string;
  toPlayerId: string;
  offerTileIds: number[];
  requestTileIds: number[];
  offerMoney: number;
  requestMoney: number;
  offerJailCards?: number;
  requestJailCards?: number;
}

export function proposeTrade(
  prevState: MonopolyGameState,
  input: ProposeTradeInput
): MonopolyGameState {
  if (prevState.phase === 'game_over' || prevState.phase === 'awaiting_auction') {
    return prevState;
  }
  if (input.fromPlayerId === input.toPlayerId) return prevState;
  // Don't let a third player silently replace someone else's pending offer
  // (an unanswered offer older than a minute may be replaced)
  if (
    prevState.pendingTrade &&
    prevState.pendingTrade.fromPlayerId !== input.fromPlayerId &&
    Date.now() - prevState.pendingTrade.createdAt < 60_000
  ) {
    return prevState;
  }

  const state = cloneState(prevState);
  const fromPlayer = state.players.find((p) => p.id === input.fromPlayerId && !p.bankrupt);
  const toPlayer = state.players.find((p) => p.id === input.toPlayerId && !p.bankrupt);
  if (!fromPlayer || !toPlayer) return prevState;

  const offerTileIds = Array.from(new Set(input.offerTileIds)).filter((id) => {
    const own = state.ownership[id];
    return own && own.ownerId === fromPlayer.id && !groupHasBuildings(state, id);
  });
  const requestTileIds = Array.from(new Set(input.requestTileIds)).filter((id) => {
    const own = state.ownership[id];
    return own && own.ownerId === toPlayer.id && !groupHasBuildings(state, id);
  });

  const offerMoney = Math.max(0, Math.min(Math.max(0, fromPlayer.money), Math.floor(input.offerMoney || 0)));
  const requestMoney = Math.max(0, Math.min(Math.max(0, toPlayer.money), Math.floor(input.requestMoney || 0)));
  const offerJailCards = Math.max(
    0,
    Math.min(fromPlayer.jailFreeCards, Math.floor(input.offerJailCards || 0))
  );
  const requestJailCards = Math.max(
    0,
    Math.min(toPlayer.jailFreeCards, Math.floor(input.requestJailCards || 0))
  );

  const hasOffer = offerTileIds.length > 0 || offerMoney > 0 || offerJailCards > 0;
  const hasRequest = requestTileIds.length > 0 || requestMoney > 0 || requestJailCards > 0;
  if (!hasOffer && !hasRequest) return prevState;

  const offer: TradeOffer = {
    id: `trade_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    fromPlayerId: fromPlayer.id,
    toPlayerId: toPlayer.id,
    offerTileIds,
    requestTileIds,
    offerMoney,
    requestMoney,
    offerJailCards,
    requestJailCards,
    createdAt: Date.now(),
  };

  state.pendingTrade = offer;
  emitSound(state, 'card_draw', { actorId: fromPlayer.id });
  pushLog(
    state,
    `🤝 ${fromPlayer.name} предложил сделку игроку ${toPlayer.name}.`,
    'info'
  );
  return state;
}

export function acceptTrade(
  prevState: MonopolyGameState,
  responderId: string
): MonopolyGameState {
  const offer = prevState.pendingTrade;
  if (!offer || offer.toPlayerId !== responderId || prevState.phase === 'game_over') {
    return prevState;
  }
  const state = cloneState(prevState);
  const tiles = getBoardTiles(state.editionId);
  const cur = state.currencySymbol || 'M';
  const fromPlayer = state.players.find((p) => p.id === offer.fromPlayerId && !p.bankrupt);
  const toPlayer = state.players.find((p) => p.id === offer.toPlayerId && !p.bankrupt);
  if (!fromPlayer || !toPlayer) {
    state.pendingTrade = null;
    return state;
  }

  // Re-validate ownership & balances before atomic swap
  const validOfferTiles = offer.offerTileIds.every((id) => {
    const own = state.ownership[id];
    return own && own.ownerId === fromPlayer.id && !groupHasBuildings(state, id);
  });
  const validRequestTiles = offer.requestTileIds.every((id) => {
    const own = state.ownership[id];
    return own && own.ownerId === toPlayer.id && !groupHasBuildings(state, id);
  });
  if (
    !validOfferTiles ||
    !validRequestTiles ||
    fromPlayer.money < offer.offerMoney ||
    toPlayer.money < offer.requestMoney ||
    fromPlayer.jailFreeCards < offer.offerJailCards ||
    toPlayer.jailFreeCards < offer.requestJailCards
  ) {
    state.pendingTrade = null;
    pushLog(state, `Сделка между ${fromPlayer.name} и ${toPlayer.name} больше недействительна.`, 'info');
    return state;
  }

  for (const tid of offer.offerTileIds) {
    state.ownership[tid].ownerId = toPlayer.id;
  }
  for (const tid of offer.requestTileIds) {
    state.ownership[tid].ownerId = fromPlayer.id;
  }
  // House rule (board game): whoever receives a mortgaged street pays the bank 10% of its mortgage
  if (getHouseRules(state).mortgageFee) {
    const tilesAll = getBoardTiles(state.editionId);
    const fee = (ids: number[]) =>
      ids.reduce(
        (sum, id) => sum + (state.ownership[id]?.mortgaged ? Math.round((tilesAll[id]?.price ?? 0) * 0.5 * 0.1) : 0),
        0
      );
    const toFee = fee(offer.offerTileIds);
    const fromFee = fee(offer.requestTileIds);
    if (toFee) {
      toPlayer.money -= toFee;
      payToBank(state, toFee);
    }
    if (fromFee) {
      fromPlayer.money -= fromFee;
      payToBank(state, fromFee);
    }
    if (toFee || fromFee) pushLog(state, `Комиссия 10% за заложенные улицы: ${toFee + fromFee} ${state.currencySymbol || 'M'}.`, 'info');
  }

  fromPlayer.money = fromPlayer.money - offer.offerMoney + offer.requestMoney;
  toPlayer.money = toPlayer.money - offer.requestMoney + offer.offerMoney;
  fromPlayer.jailFreeCards =
    fromPlayer.jailFreeCards - offer.offerJailCards + offer.requestJailCards;
  toPlayer.jailFreeCards =
    toPlayer.jailFreeCards - offer.requestJailCards + offer.offerJailCards;
  state.pendingTrade = null;

  const newMonopolyForTo = offer.offerTileIds.some(
    (tid) => tiles[tid] && hasFullMonopoly(state, toPlayer.id, tiles[tid])
  );
  const newMonopolyForFrom = offer.requestTileIds.some(
    (tid) => tiles[tid] && hasFullMonopoly(state, fromPlayer.id, tiles[tid])
  );

  emitSound(state, newMonopolyForFrom || newMonopolyForTo ? 'monopoly_complete' : 'property_buy', {
    actorId: fromPlayer.id,
    beneficiaryId: toPlayer.id,
    amount: Math.max(offer.offerMoney, offer.requestMoney) || undefined,
  });

  const offerSummary = [
    ...offer.offerTileIds.map((id) => tiles[id]?.shortName).filter(Boolean),
    offer.offerMoney > 0 ? `${offer.offerMoney} ${cur}` : null,
    offer.offerJailCards > 0 ? 'Пропуск' : null,
  ]
    .filter(Boolean)
    .join(', ');
  const requestSummary = [
    ...offer.requestTileIds.map((id) => tiles[id]?.shortName).filter(Boolean),
    offer.requestMoney > 0 ? `${offer.requestMoney} ${cur}` : null,
    offer.requestJailCards > 0 ? 'Пропуск' : null,
  ]
    .filter(Boolean)
    .join(', ');

  pushLog(
    state,
    `🤝 Сделка состоялась! ${fromPlayer.name} (${offerSummary || '—'}) ⇄ ${toPlayer.name} (${requestSummary || '—'}).`,
    'combo'
  );

  // If either player was in debt and is now solvent, clear debt cleanly
  if (state.phase === 'awaiting_debt' && state.debtorId) {
    const debtor = state.players.find((p) => p.id === state.debtorId);
    if (debtor && debtor.money >= 0) {
      state.debtorId = null;
      state.creditorId = null;
      state.purchaseDebtTileId = null;
      finishActionPhase(state);
    }
  }

  return state;
}

export function declineTrade(
  prevState: MonopolyGameState,
  actorId: string
): MonopolyGameState {
  const offer = prevState.pendingTrade;
  if (!offer) return prevState;
  if (offer.toPlayerId !== actorId && offer.fromPlayerId !== actorId) {
    return prevState;
  }
  const state = cloneState(prevState);
  const actor = state.players.find((p) => p.id === actorId);
  const isCancel = actorId === offer.fromPlayerId;
  state.pendingTrade = null;
  emitSound(state, 'auction_pass', { actorId });
  pushLog(
    state,
    isCancel
      ? `${actor?.name ?? 'Игрок'} отменил предложение обмена.`
      : `${actor?.name ?? 'Игрок'} отклонил предложение обмена.`,
    'info'
  );
  return state;
}

/**
 * Deterministic bot valuation heuristic for incoming trade offers.
 * Bots accept fair/favorable deals and protect themselves from giving away monopolies cheaply.
 */
export function evaluateBotTradeDecision(
  state: MonopolyGameState,
  offer: TradeOffer
): boolean {
  const tiles = getBoardTiles(state.editionId);
  const botId = offer.toPlayerId;
  const humanId = offer.fromPlayerId;

  const valueTileFor = (tileId: number, recipientId: string, giverId: string): number => {
    const tile = tiles[tileId];
    const own = state.ownership[tileId];
    if (!tile) return 0;
    let val = own?.mortgaged ? tile.price * 0.55 : tile.price;
    if (tile.kind === 'property' && tile.group) {
      const groupTiles = tiles.filter((t) => t.kind === 'property' && t.group === tile.group);
      const recipientOwned = groupTiles.filter(
        (t) => state.ownership[t.id]?.ownerId === recipientId
      ).length;
      const giverOwned = groupTiles.filter(
        (t) => state.ownership[t.id]?.ownerId === giverId
      ).length;
      // Completing recipient's monopoly is super valuable
      if (recipientOwned + 1 >= groupTiles.length) {
        val *= 1.65;
      } else if (recipientOwned >= 1) {
        val *= 1.25;
      }
      // Breaking giver's near-monopoly adds defensive value
      if (giverOwned >= groupTiles.length) {
        val *= 1.45;
      }
    }
    return val;
  };

  let botGain = offer.offerMoney + offer.offerJailCards * 500;
  for (const tid of offer.offerTileIds) {
    botGain += valueTileFor(tid, botId, humanId);
  }

  let botGive = offer.requestMoney + offer.requestJailCards * 500;
  for (const tid of offer.requestTileIds) {
    let baseVal = valueTileFor(tid, humanId, botId);
    // Handing someone the last street of a colour group lets them build: risk premium
    const t = tiles[tid];
    if (t?.kind === 'property' && t.group) {
      const rest = tiles.filter((g) => g.kind === 'property' && g.group === t.group && g.id !== tid);
      if (rest.every((g) => state.ownership[g.id]?.ownerId === humanId)) baseVal *= 1.45;
    }
    // Even a plain street is not sold below its value plus the level's margin (115% normally)
    baseVal *= botTuning(state).premium;
    // Extra reluctance if giving this street hands opponent a complete monopoly
    botGive += baseVal;
  }

  if (botGive <= 0) return botGain > 0;
  // No discounts: a bot only trades when it gets at least what it gives
  return botGain >= botGive;
}

export function applyAfkTimeoutAction(prevState: MonopolyGameState): MonopolyGameState {
  if (prevState.phase === 'game_over') return prevState;

  let state = prevState;
  if (state.pendingTrade) {
    state = declineTrade(state, state.pendingTrade.toPlayerId);
  }

  if (state.phase === 'awaiting_auction' && state.auction) {
    const bidderId = state.auction.activeBidderIds[state.auction.turnBidderIndex];
    const bidder = state.players.find((p) => p.id === bidderId);
    const passed = passAuction(state, bidderId);
    if (bidder) {
      pushLog(passed, `⏱ Время ставки истекло — ${bidder.name} автоматически пропустил аукцион.`, 'info');
    }
    return passed;
  }

  if (state.phase === 'awaiting_debt' && state.debtorId) {
    const next = cloneState(state);
    const debtor = next.players.find((p) => p.id === next.debtorId && !p.bankrupt);
    if (debtor) {
      autoLiquidateForDebt(next, debtor);
      if (debtor.money < 0) {
        finalizePlayerBankruptcy(next, debtor);
      } else {
        next.debtorId = null;
        next.creditorId = null;
        next.purchaseDebtTileId = null;
        next.phase = 'awaiting_end_turn';
        pushLog(
          next,
          `⏱ Время истекло — активы ${debtor.name} автоматически заложены для погашения долга.`,
          'alert'
        );
      }
    }
    return next.phase === 'awaiting_end_turn' ? endTurn(next) : next;
  }

  const active = state.players[state.currentPlayerIndex];
  if (state.phase === 'awaiting_roll') {
    const rolled = rollDiceAndMove(state);
    rolled.consecutiveDoubles = 0;
    pushLog(rolled, `⏱ Время хода истекло — автобросок за ${active?.name ?? 'игрока'}.`, 'info');
    // If landed on unowned tile, also decline to keep match moving; otherwise finish turn
    if (rolled.phase === 'awaiting_buy') {
      return declineCurrentProperty(rolled);
    }
    if (rolled.phase === 'awaiting_end_turn' || rolled.phase === 'awaiting_roll') {
      rolled.phase = 'awaiting_end_turn';
      return endTurn(rolled);
    }
    return rolled;
  }

  if (state.phase === 'awaiting_buy') {
    const declined = declineCurrentProperty(state);
    pushLog(declined, `⏱ Время выбора истекло — лот выставлен на аукцион.`, 'info');
    return declined;
  }

  if (state.phase === 'awaiting_end_turn') {
    const ended = endTurn(state);
    pushLog(ended, `⏱ Ход передан автоматически по таймеру.`, 'info');
    return ended;
  }

  return state;
}

export interface ColorGroupProgress {
  group: DistrictColor;
  owned: number;
  total: number;
  isMonopoly: boolean;
  missingCount: number;
}

export interface PlayerActionHints {
  buildableTileIds: number[];
  sellableHouseTileIds: number[];
  mortgageableTileIds: number[];
  redeemableTileIds: number[];
  monopolyGroups: DistrictColor[];
  colorGroupProgress: Record<DistrictColor, ColorGroupProgress>;
}

export function getPlayerActionHints(
  state: MonopolyGameState,
  playerId: string
): PlayerActionHints {
  const tiles = getBoardTiles(state.editionId);
  const player = state.players.find((p) => p.id === playerId);
  const money = player?.money ?? 0;

  const buildableTileIds: number[] = [];
  const sellableHouseTileIds: number[] = [];
  const mortgageableTileIds: number[] = [];
  const redeemableTileIds: number[] = [];

  const groupTotals: Partial<Record<DistrictColor, { owned: number; total: number }>> = {};
  for (const tile of tiles) {
    if (tile.kind === 'property' && tile.group) {
      const entry = groupTotals[tile.group] ?? { owned: 0, total: 0 };
      entry.total += 1;
      if (state.ownership[tile.id]?.ownerId === playerId) {
        entry.owned += 1;
      }
      groupTotals[tile.group] = entry;
    }
  }

  const allGroups: DistrictColor[] = [
    'brown',
    'lightblue',
    'pink',
    'orange',
    'red',
    'yellow',
    'green',
    'darkblue',
  ];
  const monopolyGroups: DistrictColor[] = [];
  const colorGroupProgress = {} as Record<DistrictColor, ColorGroupProgress>;
  for (const group of allGroups) {
    const stats = groupTotals[group] ?? { owned: 0, total: 0 };
    const isMonopoly = stats.total > 0 && stats.owned >= stats.total;
    if (isMonopoly) monopolyGroups.push(group);
    colorGroupProgress[group] = {
      group,
      owned: stats.owned,
      total: stats.total,
      isMonopoly,
      missingCount: Math.max(0, stats.total - stats.owned),
    };
  }

  for (const [tileKey, own] of Object.entries(state.ownership)) {
    if (own.ownerId !== playerId) continue;
    const tileId = Number(tileKey);
    const tile = tiles[tileId];
    if (!tile) continue;

    if (
      tile.kind === 'property' &&
      tile.houseCost &&
      !own.mortgaged &&
      own.houses < 5 &&
      money >= tile.houseCost &&
      hasFullMonopoly(state, playerId, tile)
    ) {
      buildableTileIds.push(tileId);
    }
    if (tile.kind === 'property' && own.houses > 0) {
      sellableHouseTileIds.push(tileId);
    }
    if (!own.mortgaged && own.houses === 0) {
      mortgageableTileIds.push(tileId);
    }
    if (own.mortgaged && money >= Math.floor(tile.price * 0.55)) {
      redeemableTileIds.push(tileId);
    }
  }

  return {
    buildableTileIds,
    sellableHouseTileIds,
    mortgageableTileIds,
    redeemableTileIds,
    monopolyGroups,
    colorGroupProgress,
  };
}

export function endTurn(prevState: MonopolyGameState): MonopolyGameState {
  if (prevState.phase !== 'awaiting_end_turn') return prevState;
  const state = cloneState(prevState);
  const current = state.players[state.currentPlayerIndex];

  if (
    state.consecutiveDoubles > 0 &&
    state.consecutiveDoubles < 3 &&
    !current.inJail &&
    !current.bankrupt
  ) {
    state.phase = 'awaiting_roll';
    state.pendingTileId = null;
    emitSound(state, 'turn_change', { actorId: current.id });
    pushLog(state, `${current.name} бросает ещё раз за дубль!`, 'combo');
    return state;
  }

  state.consecutiveDoubles = 0;
  state.pendingTileId = null;

  const total = state.players.length;
  let nextIdx = (state.currentPlayerIndex + 1) % total;
  let guards = 0;
  while (state.players[nextIdx].bankrupt && guards < total) {
    nextIdx = (nextIdx + 1) % total;
    guards++;
  }

  if (nextIdx <= state.currentPlayerIndex) {
    state.turnNumber += 1;
    // one point per round per player for the final net-worth chart
    const history = { ...(state.worthHistory ?? {}) };
    for (const p of state.players) {
      history[p.id] = [...(history[p.id] ?? []), calculateNetWorth(state, p.id)].slice(-120);
    }
    state.worthHistory = history;
    if (state.maxRounds && state.turnNumber > state.maxRounds) {
      pushLog(state, `Сыграно ${state.maxRounds} раундов — подводим итоги по капиталу.`, 'info');
      // A full-length match, not a forfeit: it still counts for the rankings
      const finished = declareEarlyFinishByNetWorth(state);
      finished.endedEarly = false;
      return finished;
    }
  }
  state.currentPlayerIndex = nextIdx;
  state.phase = 'awaiting_roll';
  emitSound(state, 'turn_change', { actorId: state.players[nextIdx]?.id });
  return state;
}

export function calculateNetWorth(state: MonopolyGameState, playerId: string): number {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.bankrupt) return 0;
  const tiles = getBoardTiles(state.editionId);
  let total = player.money;
  for (const [tileKey, own] of Object.entries(state.ownership)) {
    if (own.ownerId !== playerId) continue;
    const tile = tiles[Number(tileKey)];
    if (!tile) continue;
    total += own.mortgaged ? Math.floor(tile.price * 0.5) : tile.price;
    if (tile.houseCost && own.houses > 0) {
      total += own.houses * tile.houseCost;
    }
  }
  return total;
}

export function declareEarlyFinishByNetWorth(prevState: MonopolyGameState): MonopolyGameState {
  const state = cloneState(prevState);
  const alive = state.players.filter((p) => !p.bankrupt);
  if (alive.length === 0) return state;

  alive.sort((a, b) => calculateNetWorth(state, b.id) - calculateNetWorth(state, a.id));
  state.winnerId = alive[0].id;
  state.phase = 'game_over';
  state.endedEarly = true;
  pushLog(state, `Матч завершён по капиталу! Победитель — ${alive[0].name}!`, 'combo');
  return state;
}

/** Minimum completed rounds before a friends match counts for the ranked leaderboard */
export const MIN_RANKED_TURNS = 8;
/** Minimum rounds before a match pays any coins (stops start-and-surrender farming) */
export const MIN_REWARD_TURNS = 5;

export interface MatchRewardResult {
  coinsEarned: number;
  seasonalPointsEarned: number;
  rankedPointsEarned: number;
  won: boolean;
}

export function computeMatchRewards(
  state: MonopolyGameState,
  playerId: string
): MatchRewardResult {
  const player = state.players.find((p) => p.id === playerId);
  const won = state.winnerId === playerId;
  const props = player?.matchStats.propertiesBought ?? 0;
  const doubles = player?.matchStats.doublesRolled ?? 0;

  const rewardEligible = (state.turnNumber ?? 0) >= MIN_REWARD_TURNS;
  const coinsEarned = rewardEligible ? (won ? 220 : 75) + props * 15 + doubles * 20 : 0;
  const seasonalPointsEarned = rewardEligible ? (won ? 55 : 20) + props * 5 : 0;
  // Ranked points need a real match: not a host-declared early finish / kick-out,
  // and at least a few full rounds (stops instant forfeits between alt accounts)
  const rankedEligible =
    state.mode === 'friends' &&
    !state.endedEarly &&
    (state.turnNumber ?? 0) >= MIN_RANKED_TURNS;
  const rankedPointsEarned = rankedEligible ? (won ? 120 : 35) : 0;

  return {
    coinsEarned,
    seasonalPointsEarned,
    rankedPointsEarned,
    won,
  };
}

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
  | { type: 'end_turn' };

/**
 * A trade a bot wants to make: it owns all but one street of a colour
 * group and the last one belongs to someone else. It offers cash (and a
 * street that helps the other player, if it has a spare one). Each offer
 * for the same street is made at most once every 4 rounds.
 */
export function findBotTradeProposal(state: MonopolyGameState, botId: string): ProposeTradeInput | null {
  const bot = state.players.find((p) => p.id === botId && !p.bankrupt);
  if (!bot || state.pendingTrade) return null;
  const tiles = getBoardTiles(state.editionId);
  const groups = new Map<string, BoardTile[]>();
  for (const t of tiles) {
    if (t.kind === 'property' && t.group) groups.set(t.group, [...(groups.get(t.group) ?? []), t]);
  }
  const attempts = state.botTradeAttempts ?? {};
  for (const groupTiles of groups.values()) {
    const missing = groupTiles.filter((t) => state.ownership[t.id]?.ownerId !== botId);
    if (missing.length !== 1) continue;
    const target = missing[0];
    const own = state.ownership[target.id];
    if (!own || own.houses > 0) continue;
    const holder = state.players.find((p) => p.id === own.ownerId && !p.bankrupt);
    if (!holder) continue;
    const every = botTuning(state).proposeEvery;
    if (every === 0) return null; // easy bots never start a trade
    const last = attempts[`${botId}:${target.id}`];
    // people are asked about the same street at most every 8 rounds (no nagging)
    const gap = holder.isBot ? every : Math.max(every, 8);
    if (last !== undefined && state.turnNumber - last < gap) continue;

    // A spare street of the bot that sits in a group where the holder has a foothold
    const sweetener = Object.entries(state.ownership)
      .map(([id, o]) => ({ tile: tiles[Number(id)], own: o }))
      .find(
        ({ tile, own: o }) =>
          o.ownerId === botId &&
          o.houses === 0 &&
          tile?.kind === 'property' &&
          tile.group &&
          tile.group !== target.group &&
          groupTiles.every((g) => g.id !== tile.id) &&
          tiles.some((g) => g.group === tile.group && state.ownership[g.id]?.ownerId === holder.id)
      );
    // enough to clear the other side's premium for handing over a colour group
    const base = (own.mortgaged ? 0.6 : 1) * target.price * 2.45 * botTuning(state).premium;
    const cash = Math.round(Math.max(0, base - (sweetener ? sweetener.tile.price : 0)) / 50) * 50;
    const reserve = 1000;
    if (bot.money - cash < reserve) continue;
    return {
      fromPlayerId: botId,
      toPlayerId: holder.id,
      offerTileIds: sweetener ? [sweetener.tile.id] : [],
      requestTileIds: [target.id],
      offerMoney: cash,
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
  const key = `${botId}:${input.requestTileIds[0]}`;
  const marked = next === prevState ? cloneState(prevState) : next;
  marked.botTradeAttempts = { ...(marked.botTradeAttempts ?? {}), [key]: marked.turnNumber };
  return marked;
}

/** How the bot level shifts its play: cash cushion, auction ceiling, trade premium. */
const BOT_LEVEL_TUNING: Record<BotLevel, { reserve: number; auction: number; premium: number; proposeEvery: number }> = {
  easy: { reserve: 0.5, auction: 0.8, premium: 0.85, proposeEvery: 0 },
  normal: { reserve: 1, auction: 1, premium: 1.15, proposeEvery: 4 },
  hard: { reserve: 1.25, auction: 1.15, premium: 1.3, proposeEvery: 2 },
};

function botTuning(state: Pick<MonopolyGameState, 'botLevel'>) {
  return BOT_LEVEL_TUNING[state.botLevel ?? 'normal'] ?? BOT_LEVEL_TUNING.normal;
}

/** Cash a bot keeps in hand for rents: 15% of the edition's starting money, at least 2 000 (scaled by level). */
function botCashReserve(state: MonopolyGameState): number {
  return Math.round(Math.max(2000, getEdition(state.editionId).startingMoney * 0.15) * botTuning(state).reserve);
}

/** Pause before a bot acts; "fast" is the speed-up toggle in bot matches. */
export function botActionDelayMs(action: BotActionType, fast = false): number {
  const quick =
    action.type === 'auction_bid' ||
    action.type === 'auction_pass' ||
    action.type === 'trade_accept' ||
    action.type === 'trade_decline';
  if (fast) return quick ? 260 : 340;
  return quick ? 680 : 850;
}

export function chooseBotAction(state: MonopolyGameState): BotActionType | null {
  if (state.phase === 'game_over') return null;

  const tiles = getBoardTiles(state.editionId);

  // Respond promptly when a player sends a trade offer to a bot
  if (state.pendingTrade) {
    const recipient = state.players.find((p) => p.id === state.pendingTrade!.toPlayerId);
    if (recipient && recipient.isBot && !recipient.bankrupt) {
      const shouldAccept = evaluateBotTradeDecision(state, state.pendingTrade);
      return shouldAccept
        ? { type: 'trade_accept', playerId: recipient.id }
        : { type: 'trade_decline', playerId: recipient.id };
    }
  }

  // During an auction, whichever bot is currently up to bid acts immediately
  if (state.phase === 'awaiting_auction' && state.auction) {
    const auction = state.auction;
    const bidderId = auction.activeBidderIds[auction.turnBidderIndex];
    const bidder = state.players.find((p) => p.id === bidderId);
    if (!bidder || !bidder.isBot || bidder.bankrupt) return null;

    const tile = tiles[auction.tileId];
    const minRequired =
      auction.highestBidderId === null
        ? auction.currentBid
        : auction.currentBid + auction.minIncrement;
    // Up to the price; more for a street that builds toward its own colour group
    const ownsInGroup =
      tile?.kind === 'property' &&
      tile.group &&
      tiles.some((t) => t.group === tile.group && state.ownership[t.id]?.ownerId === bidder.id);
    const maxWilling = tile ? Math.round(tile.price * (ownsInGroup ? 1.3 : 0.95) * botTuning(state).auction) : 0;

    if (
      tile &&
      bidder.money - minRequired >= botCashReserve(state) &&
      minRequired <= maxWilling
    ) {
      const bump = minRequired + 100 <= maxWilling && bidder.money >= minRequired + 900 ? 50 : 0;
      return {
        type: 'auction_bid',
        playerId: bidder.id,
        amount: minRequired + bump,
      };
    }
    return { type: 'auction_pass', playerId: bidder.id };
  }

  const player = state.players[state.currentPlayerIndex];
  // A player who went bankrupt on their own turn cannot press "end turn":
  // pass the turn on for them, human or bot, so the match never stalls.
  if (player && player.bankrupt && state.phase === 'awaiting_end_turn') {
    return { type: 'end_turn' };
  }
  if (!player || !player.isBot || player.bankrupt) {
    return null;
  }

  if (state.phase === 'awaiting_roll') {
    if (player.inJail) {
      if (player.jailFreeCards > 0) return { type: 'jail_card' };
      if (player.money >= JAIL_BAIL + 1500) return { type: 'jail_bail' };
    }
    return { type: 'roll' };
  }

  if (state.phase === 'awaiting_buy' && state.pendingTileId !== null) {
    const tile = tiles[state.pendingTileId];
    // Keep a cash cushion for rents; a street that builds toward a colour group is worth dipping into it
    const helpsGroup =
      tile?.kind === 'property' &&
      tile.group &&
      tiles.some((t) => t.group === tile.group && state.ownership[t.id]?.ownerId === player.id);
    const reserve = botCashReserve(state) * (helpsGroup ? 0.5 : 1);
    if (tile && player.money - tile.price >= reserve) {
      return { type: 'buy' };
    }
    return { type: 'decline' };
  }

  if (state.phase === 'awaiting_end_turn') {
    if (!state.pendingTrade && findBotTradeProposal(state, player.id)) {
      return { type: 'trade_propose', playerId: player.id };
    }
    for (const [tileKey, own] of Object.entries(state.ownership)) {
      const tileId = Number(tileKey);
      const tile = tiles[tileId];
      if (
        tile &&
        own.ownerId === player.id &&
        tile.houseCost &&
        player.money - tile.houseCost >= botCashReserve(state) * 1.2 &&
        !getBuildBlockReason(state, tileId, player.id)
      ) {
        return { type: 'build', tileId };
      }
    }
    return { type: 'end_turn' };
  }

  return null;
}
