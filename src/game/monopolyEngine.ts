import {
  BOARD_SIZE,
  JAIL_BAIL,
  JAIL_TILE_ID,
  getBoardTiles,
  getEdition,
} from './catalog.ts';
import type {
  BoardTile,
  EquippedLoadout,
  EventCard,
  GameMode,
  GamePlayer,
  MonopolyEditionId,
  MonopolyGameState,
  RareComboInfo,
} from './types.ts';

export const PLAYER_COLORS = ['#00F0FF', '#FF2A85', '#A3E635', '#FACC15'];

export const DEFAULT_BOT_PROFILES: Array<{
  name: string;
  equipped: EquippedLoadout;
}> = [
  {
    name: 'Кибер-Макс',
    equipped: {
      board: 'board_cyber_tokyo',
      token: 'token_wolf',
      dice: 'dice_electro',
      frame: 'frame_comet',
      background: 'bg_synthwave',
    },
  },
  {
    name: 'Леди Неон',
    equipped: {
      board: 'board_gold_syndicate',
      token: 'token_crown',
      dice: 'dice_gold',
      frame: 'frame_gold_aura',
      background: 'bg_gold_vault',
    },
  },
  {
    name: 'Дрон-X',
    equipped: {
      board: 'board_arctic_neon',
      token: 'token_classic_car',
      dice: 'dice_cryo',
      frame: 'frame_frost_crown',
      background: 'bg_aurora',
    },
  },
];

export interface CreatePlayerInput {
  id: string;
  name: string;
  isBot: boolean;
  equipped: EquippedLoadout;
}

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

export function createInitialGameState(
  playersInput: CreatePlayerInput[],
  mode: GameMode,
  gameId?: string,
  editionId: MonopolyEditionId = 'world'
): MonopolyGameState {
  const edition = getEdition(editionId);
  const players: GamePlayer[] = playersInput.slice(0, 4).map((p, idx) => ({
    id: p.id,
    name: p.name,
    isBot: p.isBot,
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
    money: edition.startingMoney,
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

  return {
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
    lastCard: null,
    lastCombo: null,
    winnerId: null,
    parkingPool: 500,
    logs: [
      makeLog(
        mode === 'friends'
          ? `Версия «${edition.name}» · Рейтинговая партия с друзьями началась!`
          : `Версия «${edition.name}» · Партия против ботов началась!`,
        'info'
      ),
    ],
  };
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
      title: `Неоновый дубль ${d1}-${d2}!`,
      subtitle: 'Дополнительный бросок после завершения хода',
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
    const monopoly = hasFullMonopoly(state, own.ownerId, tile);
    return Math.round((monopoly ? tile.rents[0] * 2 : tile.rents[0]) * mult);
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
    const ownedUtilities = tiles.filter(
      (t) =>
        t.kind === 'utility' &&
        state.ownership[t.id]?.ownerId === own.ownerId &&
        !state.ownership[t.id]?.mortgaged
    ).length;
    return Math.round(diceSum * (ownedUtilities >= 2 ? 120 : 60) * mult);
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
    logs: [...state.logs],
  };
}

function pushLog(
  state: MonopolyGameState,
  text: string,
  tone: 'info' | 'cash' | 'combo' | 'alert' = 'info'
) {
  state.logs = [makeLog(text, tone), ...state.logs].slice(0, 30);
}

function handleBankruptcyCheck(state: MonopolyGameState, player: GamePlayer) {
  if (player.money >= 0) return;
  const tiles = getBoardTiles(state.editionId);

  for (const [tileKey, own] of Object.entries(state.ownership)) {
    if (player.money >= 0) break;
    const tileId = Number(tileKey);
    const tile = tiles[tileId];
    if (!tile || own.ownerId !== player.id) continue;

    while (own.houses > 0 && player.money < 0 && tile.houseCost) {
      own.houses -= 1;
      player.money += Math.floor(tile.houseCost * 0.5);
    }
    if (!own.mortgaged && player.money < 0) {
      own.mortgaged = true;
      player.money += Math.floor(tile.price * 0.5);
    }
  }

  if (player.money < 0) {
    player.bankrupt = true;
    player.money = 0;
    for (const [tileKey, own] of Object.entries(state.ownership)) {
      if (own.ownerId === player.id) {
        delete state.ownership[Number(tileKey)];
      }
    }
    pushLog(state, `${player.name} обанкротился и выбыл из гонки!`, 'alert');
  }

  const alive = state.players.filter((p) => !p.bankrupt);
  if (alive.length === 1) {
    state.winnerId = alive[0].id;
    state.phase = 'game_over';
    pushLog(state, `${alive[0].name} стал абсолютным Неоновым Монополистом!`, 'combo');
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
  state.lastCard = null;
  state.pendingTileId = null;

  if (tile.kind === 'corner_go') {
    player.money += 500;
    pushLog(state, `${player.name} точно встал на Старт и получил бонус +500 ${cur}!`, 'cash');
    state.phase = 'awaiting_end_turn';
    return;
  }

  if (tile.kind === 'corner_parking') {
    const payout = state.parkingPool;
    player.money += payout;
    state.parkingPool = 500;
    pushLog(state, `${player.name} забрал фонд ${tile.name}: +${payout} ${cur}!`, 'cash');
    state.phase = 'awaiting_end_turn';
    return;
  }

  if (tile.kind === 'corner_goto_jail') {
    player.position = JAIL_TILE_ID;
    player.inJail = true;
    player.jailTurns = 0;
    state.consecutiveDoubles = 0;
    pushLog(state, `${player.name} отправлен в Тюрьму!`, 'alert');
    state.phase = 'awaiting_end_turn';
    return;
  }

  if (tile.kind === 'corner_jail') {
    pushLog(state, `${player.name} заглянул в Тюрьму просто на экскурсию.`, 'info');
    state.phase = 'awaiting_end_turn';
    return;
  }

  if (tile.kind === 'tax') {
    const tax = tile.taxAmount || 1000;
    player.money -= tax;
    state.parkingPool += tax;
    pushLog(state, `${player.name} оплатил ${tile.name}: -${tax} ${cur}.`, 'alert');
    handleBankruptcyCheck(state, player);
    if (state.phase !== 'game_over') {
      state.phase = 'awaiting_end_turn';
    }
    return;
  }

  if (tile.kind === 'chance' || tile.kind === 'treasury') {
    const deck = tile.kind === 'chance' ? edition.chanceCards : edition.treasuryCards;
    const idx =
      forcedCardIndex !== undefined
        ? Math.abs(forcedCardIndex) % deck.length
        : Math.floor(Math.random() * deck.length);
    const card: EventCard = deck[idx];
    state.lastCard = card;
    pushLog(state, `${player.name} открыл карту «${card.title}»: ${card.description}`, 'combo');

    if (card.cashDelta) {
      player.money += card.cashDelta;
      if (card.cashDelta < 0) {
        state.parkingPool += Math.abs(card.cashDelta);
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
          handleBankruptcyCheck(state, other);
        }
      }
    }
    if (card.payEach) {
      for (const other of state.players) {
        if (other.id !== player.id && !other.bankrupt) {
          player.money -= card.payEach;
          other.money += card.payEach;
        }
      }
    }
    if (card.goToJail) {
      player.position = JAIL_TILE_ID;
      player.inJail = true;
      player.jailTurns = 0;
      state.consecutiveDoubles = 0;
    } else if (card.moveTo !== undefined) {
      if (card.moveTo <= player.position) {
        player.money += state.goSalary;
      }
      player.position = card.moveTo;
    } else if (card.moveSteps) {
      const nextPos = (player.position + card.moveSteps + BOARD_SIZE) % BOARD_SIZE;
      if (player.position + card.moveSteps >= BOARD_SIZE) {
        player.money += state.goSalary;
      }
      player.position = nextPos;
      const movedTile = tiles[nextPos];
      if (
        movedTile.kind === 'property' ||
        movedTile.kind === 'station' ||
        movedTile.kind === 'utility'
      ) {
        resolveLanding(state, player, diceSum);
        return;
      }
    }

    handleBankruptcyCheck(state, player);
    if (state.phase !== 'game_over') {
      state.phase = 'awaiting_end_turn';
    }
    return;
  }

  // Buyable tiles: property, station, utility
  const own = state.ownership[tile.id];
  if (!own) {
    if (player.money >= tile.price) {
      state.pendingTileId = tile.id;
      state.phase = 'awaiting_buy';
      pushLog(state, `${player.name} прибыл в «${tile.name}» (${tile.price} ${cur}).`, 'info');
    } else {
      pushLog(state, `${player.name} не хватает средств на покупку «${tile.name}».`, 'info');
      state.phase = 'awaiting_end_turn';
    }
    return;
  }

  if (own.ownerId === player.id) {
    pushLog(state, `${player.name} отдыхает в собственном городе «${tile.name}».`, 'info');
    state.phase = 'awaiting_end_turn';
    return;
  }

  if (own.mortgaged) {
    pushLog(state, `«${tile.name}» в залоге — рента не взимается.`, 'info');
    state.phase = 'awaiting_end_turn';
    return;
  }

  const owner = state.players.find((p) => p.id === own.ownerId);
  const rent = calculateRent(state, tile.id, diceSum);
  player.money -= rent;
  if (owner && !owner.bankrupt) {
    owner.money += rent;
    owner.matchStats.rentCollected += rent;
    pushLog(
      state,
      `${player.name} заплатил ${rent} ${cur} ренты игроку ${owner.name} за «${tile.name}».`,
      'cash'
    );
  }
  handleBankruptcyCheck(state, player);
  if (state.phase !== 'game_over') {
    state.phase = 'awaiting_end_turn';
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
  state.lastCard = null;
  state.lastCombo = null;

  if (player.inJail) {
    if (isDouble) {
      player.inJail = false;
      player.jailTurns = 0;
      player.matchStats.doublesRolled += 1;
      state.consecutiveDoubles = 0;
      state.lastCombo = detectRareDiceCombo(d1, d2, 1, player, cur);
      if (state.lastCombo?.bonusCash) {
        player.money += state.lastCombo.bonusCash;
      }
      pushLog(state, `${player.name} выбросил дубль ${d1}-${d2} и вышел из Тюрьмы!`, 'combo');
    } else {
      player.jailTurns += 1;
      if (player.jailTurns >= 3) {
        player.money -= JAIL_BAIL;
        state.parkingPool += JAIL_BAIL;
        player.inJail = false;
        player.jailTurns = 0;
        pushLog(state, `${player.name} оплатил залог ${JAIL_BAIL} ${cur} и вышел на свободу.`, 'info');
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

    const combo = detectRareDiceCombo(d1, d2, nextDoubles, player, cur);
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
      state.phase = 'awaiting_end_turn';
      return state;
    }
  }

  const oldPos = player.position;
  const newPos = (oldPos + sum) % BOARD_SIZE;
  if (oldPos + sum >= BOARD_SIZE && newPos !== 0) {
    player.money += state.goSalary;
    pushLog(state, `${player.name} прошёл круг и получил +${state.goSalary} ${cur}!`, 'cash');
  } else if (oldPos + sum >= BOARD_SIZE && newPos === 0) {
    player.money += state.goSalary;
  }

  player.position = newPos;
  resolveLanding(state, player, sum, forcedCardIndex);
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
  if (!tile || state.ownership[tile.id] || player.money < tile.price) {
    state.pendingTileId = null;
    state.phase = 'awaiting_end_turn';
    return state;
  }

  player.money -= tile.price;
  player.matchStats.propertiesBought += 1;
  state.ownership[tile.id] = {
    ownerId: player.id,
    houses: 0,
    mortgaged: false,
  };
  state.pendingTileId = null;
  state.phase = 'awaiting_end_turn';
  pushLog(state, `${player.name} приобрёл «${tile.name}» за ${tile.price} ${cur}!`, 'cash');

  if (hasFullMonopoly(state, player.id, tile)) {
    pushLog(state, `${player.name} собрал полную монополию! Рента удвоена и открыто строительство.`, 'combo');
  }
  return state;
}

export function declineCurrentProperty(prevState: MonopolyGameState): MonopolyGameState {
  if (prevState.phase !== 'awaiting_buy') return prevState;
  const state = cloneState(prevState);
  const tiles = getBoardTiles(state.editionId);
  const player = state.players[state.currentPlayerIndex];
  const tile =
    state.pendingTileId !== null ? tiles[state.pendingTileId] : null;
  state.pendingTileId = null;
  state.phase = 'awaiting_end_turn';
  if (tile) {
    pushLog(state, `${player.name} отказался от покупки «${tile.name}».`, 'info');
  }
  return state;
}

export function payJailBail(prevState: MonopolyGameState): MonopolyGameState {
  if (prevState.phase !== 'awaiting_roll') return prevState;
  const state = cloneState(prevState);
  const cur = state.currencySymbol || 'M';
  const player = state.players[state.currentPlayerIndex];
  if (!player.inJail || player.money < JAIL_BAIL) return prevState;

  player.money -= JAIL_BAIL;
  state.parkingPool += JAIL_BAIL;
  player.inJail = false;
  player.jailTurns = 0;
  pushLog(state, `${player.name} оплатил залог ${JAIL_BAIL} ${cur} и вышел на свободу.`, 'info');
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
  pushLog(state, `${player.name} использовал пропуск и покинул Тюрьму!`, 'combo');
  return state;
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
  const current = state.players[state.currentPlayerIndex];
  if (playerId && current.id !== playerId) return prevState;

  const tile = tiles[tileId];
  const own = state.ownership[tileId];
  if (
    !tile ||
    tile.kind !== 'property' ||
    !tile.houseCost ||
    !own ||
    own.ownerId !== current.id ||
    own.mortgaged ||
    own.houses >= 5 ||
    current.money < tile.houseCost ||
    !hasFullMonopoly(state, current.id, tile)
  ) {
    return prevState;
  }

  current.money -= tile.houseCost;
  own.houses += 1;
  current.matchStats.housesBuilt += 1;
  const label = own.houses === 5 ? 'Неон-Отель' : `дом №${own.houses}`;
  pushLog(
    state,
    `${current.name} построил ${label} в «${tile.name}» за ${tile.houseCost} ${cur}.`,
    'cash'
  );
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
  if (playerId && current.id !== playerId) return prevState;

  const tile = tiles[tileId];
  const own = state.ownership[tileId];
  if (!tile || !own || own.ownerId !== current.id) return prevState;

  if (!own.mortgaged) {
    if (own.houses > 0) return prevState;
    own.mortgaged = true;
    const credit = Math.floor(tile.price * 0.5);
    current.money += credit;
    pushLog(state, `${current.name} заложил «${tile.name}» и получил +${credit} ${cur}.`, 'info');
  } else {
    const redeemCost = Math.floor(tile.price * 0.55);
    if (current.money < redeemCost) return prevState;
    own.mortgaged = false;
    current.money -= redeemCost;
    pushLog(state, `${current.name} выкупил «${tile.name}» из залога за ${redeemCost} ${cur}.`, 'cash');
  }
  return state;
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
  }
  state.currentPlayerIndex = nextIdx;
  state.phase = 'awaiting_roll';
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
  pushLog(state, `Матч завершён по капиталу! Победитель — ${alive[0].name}!`, 'combo');
  return state;
}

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

  const coinsEarned = (won ? 220 : 75) + props * 15 + doubles * 20;
  const seasonalPointsEarned = (won ? 55 : 20) + props * 5;
  const rankedPointsEarned =
    state.mode === 'friends' ? (won ? 120 : 35) : 0;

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
  | { type: 'build'; tileId: number }
  | { type: 'end_turn' };

export function chooseBotAction(state: MonopolyGameState): BotActionType | null {
  const player = state.players[state.currentPlayerIndex];
  if (!player || !player.isBot || player.bankrupt || state.phase === 'game_over') {
    return null;
  }

  const tiles = getBoardTiles(state.editionId);

  if (state.phase === 'awaiting_roll') {
    if (player.inJail) {
      if (player.jailFreeCards > 0) return { type: 'jail_card' };
      if (player.money >= JAIL_BAIL + 1500) return { type: 'jail_bail' };
    }
    return { type: 'roll' };
  }

  if (state.phase === 'awaiting_buy' && state.pendingTileId !== null) {
    const tile = tiles[state.pendingTileId];
    if (tile && player.money >= tile.price + 400) {
      return { type: 'buy' };
    }
    return { type: 'decline' };
  }

  if (state.phase === 'awaiting_end_turn') {
    for (const [tileKey, own] of Object.entries(state.ownership)) {
      const tileId = Number(tileKey);
      const tile = tiles[tileId];
      if (
        tile &&
        own.ownerId === player.id &&
        !own.mortgaged &&
        tile.kind === 'property' &&
        tile.houseCost &&
        own.houses < 5 &&
        player.money >= tile.houseCost + 1600 &&
        hasFullMonopoly(state, player.id, tile)
      ) {
        return { type: 'build', tileId };
      }
    }
    return { type: 'end_turn' };
  }

  return null;
}
