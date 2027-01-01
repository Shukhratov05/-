import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptTrade,
  applyAfkTimeoutAction,
  buildHouse,
  buyCurrentProperty,
  calculateRent,
  chooseBotAction,
  computeMatchRewards,
  createInitialGameState,
  declareBankruptcy,
  declareEarlyFinishByNetWorth,
  declineCurrentProperty,
  declineTrade,
  detectRareDiceCombo,
  endTurn,
  evaluateBotTradeDecision,
  getPlayerActionHints,
  hasFullMonopoly,
  MIN_RANKED_TURNS,
  MIN_REWARD_TURNS,
  passAuction,
  payJailBail,
  placeAuctionBid,
  proposeTrade,
  rollDiceAndMove,
  sellHouse,
  toggleMortgage,
} from './monopolyEngine';
import { BOARD_TILES, getBoardTiles, getEdition, GO_SALARY, JAIL_BAIL, JAIL_TILE_ID } from './catalog';

const baseEquipped = {
  board: 'board_neon_city',
  token: 'token_crystal',
  dice: 'dice_plasma',
  frame: 'frame_basic',
  background: 'bg_obsidian',
};

function makeTwoPlayerGame(mode: 'bots' | 'friends' = 'bots') {
  return createInitialGameState(
    [
      { id: 'p1', name: 'Игрок 1', isBot: false, equipped: baseEquipped },
      { id: 'p2', name: 'Бот 1', isBot: mode === 'bots', equipped: baseEquipped },
    ],
    mode,
    'test_match'
  );
}

test('rolling dice moves token, buys property, and detects rare combos', () => {
  let state = makeTwoPlayerGame('bots');
  // Roll 1+2=3 -> lands on tile 3 (Тверская Сити, cyan property)
  state = rollDiceAndMove(state, [1, 2]);
  assert.equal(state.players[0].position, 3);
  assert.equal(state.phase, 'awaiting_buy');
  assert.equal(state.pendingTileId, 3);

  const moneyBefore = state.players[0].money;
  state = buyCurrentProperty(state);
  assert.equal(state.ownership[3]?.ownerId, 'p1');
  assert.equal(state.players[0].money, moneyBefore - BOARD_TILES[3].price);
  assert.equal(state.phase, 'awaiting_end_turn');
});

test('double 6-6 awards jackpot bonus cash and grants extra roll automatically without endTurn', () => {
  let state = makeTwoPlayerGame('bots');
  const startMoney = state.players[0].money;
  // Roll 6-6 -> sum 12 -> lands on tile 12 (Вокзал Орбита)
  state = rollDiceAndMove(state, [6, 6]);
  assert.equal(state.lastCombo?.type, 'double_six');
  assert.equal(state.players[0].money, startMoney + 600);
  assert.equal(state.consecutiveDoubles, 1);

  // Buying property automatically re-enables awaiting_roll for player 0's extra roll
  state = buyCurrentProperty(state);
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(state.phase, 'awaiting_roll');

  // Landing on a non-buyable tile with a 2nd double (5-5 -> tile 22 Chance/etc -> or position 6 + 4+4=14 -> tile 20 Parking) also enters awaiting_roll immediately
  state.players[0].position = 12;
  state = rollDiceAndMove(state, [4, 4]); // 12 + 8 = 20 (Parking)
  assert.equal(state.consecutiveDoubles, 2);
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(state.phase, 'awaiting_roll');
});

test('triple doubles send player straight to Cyber-Jail', () => {
  let state = makeTwoPlayerGame('bots');
  state.consecutiveDoubles = 2;
  state = rollDiceAndMove(state, [2, 2]);
  assert.equal(state.lastCombo?.type, 'triple_double');
  assert.equal(state.players[0].inJail, true);
  assert.equal(state.players[0].position, JAIL_TILE_ID);

  // Pay bail to escape
  state = endTurn(state);
  state.currentPlayerIndex = 0;
  state.phase = 'awaiting_roll';
  const beforeBail = state.players[0].money;
  state = payJailBail(state);
  assert.equal(state.players[0].inJail, false);
  assert.equal(state.players[0].money, beforeBail - JAIL_BAIL);
});

test('full monopoly doubles base rent and enables building houses & mortgaging', () => {
  let state = makeTwoPlayerGame('bots');
  // Assign cyan monopoly (tiles 1 and 3) to p1
  state.ownership[1] = { ownerId: 'p1', houses: 0, mortgaged: false };
  assert.equal(calculateRent(state, 1, 7), BOARD_TILES[1].rents![0]);

  state.ownership[3] = { ownerId: 'p1', houses: 0, mortgaged: false };
  // With full cyan monopoly, base rent doubles
  assert.equal(calculateRent(state, 1, 7), BOARD_TILES[1].rents![0] * 2);

  // Build 1 house on tile 1
  state = buildHouse(state, 1, 'p1');
  assert.equal(state.ownership[1].houses, 1);
  assert.equal(calculateRent(state, 1, 7), BOARD_TILES[1].rents![1]);

  // Board-game rule: no mortgage while the colour group has buildings
  assert.equal(toggleMortgage(state, 3, 'p1'), state);
  state.ownership[1].houses = 0;
  // Mortgage tile 3 (group without houses now)
  state = toggleMortgage(state, 3, 'p1');
  assert.equal(state.ownership[3].mortgaged, true);
  assert.equal(calculateRent(state, 3, 7), 0);
});

test('passing Start pays GO_SALARY', () => {
  let state = makeTwoPlayerGame('bots');
  state.players[0].position = 38;
  const before = state.players[0].money;
  state = rollDiceAndMove(state, [2, 3]); // 38 + 5 = 43 -> tile 3 (passed Start)
  assert.equal(state.players[0].position, 3);
  assert.equal(state.players[0].money, before + GO_SALARY);
});

test('ranked leaderboard points are awarded ONLY in friends mode, never in bots mode', () => {
  const botState = makeTwoPlayerGame('bots');
  botState.winnerId = 'p1';
  botState.turnNumber = MIN_RANKED_TURNS;
  const botReward = computeMatchRewards(botState, 'p1');
  assert.equal(botReward.won, true);
  assert.ok(botReward.coinsEarned > 0);
  assert.equal(botReward.rankedPointsEarned, 0);

  const friendsState = makeTwoPlayerGame('friends');
  friendsState.winnerId = 'p1';
  friendsState.turnNumber = MIN_RANKED_TURNS;
  const friendsReward = computeMatchRewards(friendsState, 'p1');
  assert.equal(friendsReward.won, true);
  assert.ok(friendsReward.rankedPointsEarned > 0);
});

test('rare combo detection identifies double 1-1 and lucky 7', () => {
  const state = makeTwoPlayerGame('bots');
  const p = state.players[0];
  assert.equal(detectRareDiceCombo(1, 1, 1, p)?.type, 'double_one');
  assert.equal(detectRareDiceCombo(3, 4, 0, p)?.type, 'lucky_seven');
  assert.equal(detectRareDiceCombo(2, 3, 0, p), null);
});

test('all 4 official Monopoly editions have 40 tiles, official counts, zero overlapping cities, and unique rules', async () => {
  const { EDITION_LIST, getBoardTiles } = await import('./catalog');
  assert.equal(EDITION_LIST.length, 4);

  const allPropertyNames = new Set<string>();
  let totalProperties = 0;

  for (const ed of EDITION_LIST) {
    const tiles = getBoardTiles(ed.id);
    assert.equal(tiles.length, 40, `Edition ${ed.id} must have official 40 tiles`);

    const corners = tiles.filter((t) => t.kind.startsWith('corner_'));
    const props = tiles.filter((t) => t.kind === 'property');
    const stations = tiles.filter((t) => t.kind === 'station');
    const utilities = tiles.filter((t) => t.kind === 'utility');
    const chances = tiles.filter((t) => t.kind === 'chance');
    const treasuries = tiles.filter((t) => t.kind === 'treasury');
    const taxes = tiles.filter((t) => t.kind === 'tax');

    assert.equal(corners.length, 4);
    assert.equal(props.length, 22);
    assert.equal(stations.length, 4);
    assert.equal(utilities.length, 2);
    assert.equal(chances.length, 3);
    assert.equal(treasuries.length, 3);
    assert.equal(taxes.length, 2);

    // Official 8 color groups: 2-3-3-3-3-3-3-2
    const groupCounts = new Map<string, number>();
    for (const p of props) {
      assert.ok(p.group, `Property ${p.name} must have a color group`);
      groupCounts.set(p.group!, (groupCounts.get(p.group!) || 0) + 1);
      const normName = p.name.trim().toLowerCase();
      assert.ok(!allPropertyNames.has(normName), `Duplicate property "${p.name}" across editions`);
      allPropertyNames.add(normName);
      totalProperties += 1;
    }
    assert.equal(groupCounts.size, 8);
    assert.deepEqual(
      [...groupCounts.values()].sort((a, b) => a - b),
      [2, 2, 3, 3, 3, 3, 3, 3]
    );

    // Every property, station, and utility tile must have a real city photo attached
    for (const tile of tiles) {
      if (tile.kind === 'property' || tile.kind === 'station' || tile.kind === 'utility') {
        assert.ok(tile.photo?.atlas, `Tile ${tile.name} in ${ed.id} must have photo atlas`);
      }
    }
  }

  assert.equal(totalProperties, 88);
  assert.equal(allPropertyNames.size, 88);

  // Electronic Banking starts with 20 000 ₿
  const bankingState = createInitialGameState(
    [
      { id: 'p1', name: 'Игрок 1', isBot: false, equipped: baseEquipped },
      { id: 'p2', name: 'Бот 1', isBot: true, equipped: baseEquipped },
    ],
    'bots',
    'bank_test',
    'banking'
  );
  assert.equal(bankingState.currencySymbol, '₿');
  assert.equal(bankingState.players[0].money, 20000);

  // Speed Edition applies 1.3x rent multiplier and starts with 11 000 $
  const speedState = createInitialGameState(
    [
      { id: 'p1', name: 'Игрок 1', isBot: false, equipped: baseEquipped },
      { id: 'p2', name: 'Бот 1', isBot: true, equipped: baseEquipped },
    ],
    'bots',
    'speed_test',
    'speed'
  );
  assert.equal(speedState.currencySymbol, '$');
  assert.equal(speedState.players[0].money, 11000);
  speedState.ownership[1] = { ownerId: 'p1', houses: 0, mortgaged: false };
  const expectedSpeedRent = Math.round(getBoardTiles('speed')[1].rents![0] * 1.3);
  assert.equal(calculateRent(speedState, 1, 7), expectedSpeedRent);

  // Classic Russia uses ₽ and authentic Moscow streets
  const ruTiles = getBoardTiles('classic_ru');
  assert.equal(ruTiles[37].name, 'Малая Бронная');
  assert.equal(ruTiles[39].name, 'ул. Арбат');
});

test('Chance moveSteps resolves destination tile and early finish picks richest player', async () => {
  const { declareEarlyFinishByNetWorth } = await import('./monopolyEngine');
  const { getEdition } = await import('./catalog');

  const ed = getEdition('world');
  const moveCardIdx = ed.chanceCards.findIndex((c) => typeof c.moveSteps === 'number');
  assert.ok(moveCardIdx >= 0, 'World edition should have a moveSteps Chance card');
  const moveSteps = ed.chanceCards[moveCardIdx].moveSteps!;

  // Start at position 33, roll 1+2=3 -> lands on tile 36 (Chance) -> moveSteps moves to 36 + moveSteps
  let state = makeTwoPlayerGame('bots');
  state.players[0].position = 33;
  state = rollDiceAndMove(state, [1, 2], moveCardIdx);
  const expectedPos = (36 + moveSteps + 40) % 40;
  assert.equal(state.players[0].position, expectedPos);
  // Tile 39 (when moveSteps === 3) is buyable, so phase transitions to awaiting_buy
  if (expectedPos === 39) {
    assert.equal(state.phase, 'awaiting_buy');
    assert.equal(state.pendingTileId, 39);
  }

  // Early finish picks player with highest net worth
  state.players[0].money = 25000;
  state.players[1].money = 9000;
  const finished = declareEarlyFinishByNetWorth(state);
  assert.equal(finished.phase, 'game_over');
  assert.equal(finished.winnerId, 'p1');
});

test('Chance and Treasury decks shuffle randomly and draw all unique cards without replacement before reshuffling', () => {
  const ed = getEdition('world');
  assert.ok(ed.chanceCards.length >= 12, 'Chance deck should have >= 12 varied cards');
  assert.ok(ed.treasuryCards.length >= 12, 'Treasury deck should have >= 12 varied cards');

  // Only 1 jailFree card per deck
  assert.equal(ed.chanceCards.filter((c) => c.jailFree).length, 1);
  assert.equal(ed.treasuryCards.filter((c) => c.jailFree).length, 1);

  let state = makeTwoPlayerGame('bots');
  const drawnTreasuryIds = new Set<string>();
  const deckSize = ed.treasuryCards.length;

  // Draw the entire Treasury deck by repeatedly landing on tile 2 (Treasury) without doubles
  for (let i = 0; i < deckSize; i++) {
    state.players[0].position = 39;
    state.players[0].inJail = false;
    state.players[0].money = 50000;
    state.consecutiveDoubles = 0;
    state.phase = 'awaiting_roll';
    state.currentPlayerIndex = 0;
    state = rollDiceAndMove(state, [1, 2]);
    assert.ok(state.lastCard, `Draw #${i + 1} must produce a Treasury card`);
    assert.equal(state.lastCard!.deck, 'treasury');
    drawnTreasuryIds.add(state.lastCard!.id);
  }

  assert.equal(
    drawnTreasuryIds.size,
    deckSize,
    'Every single Treasury card must be drawn once before any card repeats'
  );
});

test('Fast Start deals 2 starter properties per player without granting an instant monopoly', () => {
  const state = createInitialGameState(
    [
      { id: 'p1', name: 'Игрок 1', isBot: false, equipped: baseEquipped },
      { id: 'p2', name: 'Игрок 2', isBot: false, equipped: baseEquipped },
      { id: 'p3', name: 'Бот 1', isBot: true, equipped: baseEquipped },
      { id: 'p4', name: 'Бот 2', isBot: true, equipped: baseEquipped },
    ],
    'friends',
    'fast_test',
    'world',
    { fastStart: true, turnTimerSec: 45 }
  );

  assert.equal(state.fastStart, true);
  assert.equal(state.turnTimerSec, 45);
  const tiles = getBoardTiles('world');

  for (const p of state.players) {
    const ownedIds = Object.entries(state.ownership)
      .filter(([, own]) => own.ownerId === p.id)
      .map(([id]) => Number(id));
    assert.equal(ownedIds.length, 2, `${p.name} must start with exactly 2 properties in Fast Start`);
    for (const tid of ownedIds) {
      assert.equal(
        hasFullMonopoly(state, p.id, tiles[tid]),
        false,
        'Fast Start should never hand an instant full monopoly on Turn 0'
      );
    }
  }
});

test('sellHouse refunds 50% of houseCost and human debt enters awaiting_debt for recovery or bankruptcy', () => {
  let state = makeTwoPlayerGame('friends');
  // Give p1 full brown monopoly (tiles 1 & 3) with 2 houses on tile 1
  state.ownership[1] = { ownerId: 'p1', houses: 2, mortgaged: false };
  state.ownership[3] = { ownerId: 'p1', houses: 0, mortgaged: false };
  const houseCost = BOARD_TILES[1].houseCost!;
  const expectedRefund = Math.floor(houseCost * 0.5);

  const moneyBefore = state.players[0].money;
  state = sellHouse(state, 1, 'p1');
  assert.equal(state.ownership[1].houses, 1);
  assert.equal(state.players[0].money, moneyBefore + expectedRefund);

  // Trigger debt via luxury tax (tile 38, tax = 1000) when player only has 200 M cash
  state.players[0].position = 35;
  state.players[0].money = 200;
  state.phase = 'awaiting_roll';
  state = rollDiceAndMove(state, [1, 2]); // lands on tile 38 (Tax -1000 -> -800 M)
  assert.equal(state.phase, 'awaiting_debt');
  assert.equal(state.debtorId, 'p1');
  assert.equal(state.players[0].bankrupt, false);

  // Sell remaining house + mortgage tile 1 & tile 3 to recover
  state = sellHouse(state, 1, 'p1');
  state = toggleMortgage(state, 1, 'p1');
  state = toggleMortgage(state, 3, 'p1');
  assert.ok(state.players[0].money >= 0);
  assert.equal(state.phase, 'awaiting_end_turn');
  assert.equal(state.debtorId, null);

  // Explicit declareBankruptcy cleanly eliminates player and ends 2-player game
  const ended = declareBankruptcy(state, 'p1');
  assert.equal(ended.players[0].bankrupt, true);
  assert.equal(ended.phase, 'game_over');
  assert.equal(ended.winnerId, 'p2');
});

test('proposeTrade, acceptTrade, declineTrade, and bot trade evaluation work cleanly', () => {
  let state = makeTwoPlayerGame('bots');
  state.ownership[1] = { ownerId: 'p1', houses: 0, mortgaged: false };
  state.ownership[3] = { ownerId: 'p2', houses: 0, mortgaged: false };

  // Rip-off trade (p1 asks for p2's street + 1000 M while offering nothing) -> bot declines
  let ripoff = proposeTrade(state, {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerTileIds: [],
    requestTileIds: [3],
    offerMoney: 0,
    requestMoney: 1000,
  });
  assert.ok(ripoff.pendingTrade);
  assert.equal(evaluateBotTradeDecision(ripoff, ripoff.pendingTrade!), false);
  assert.equal(chooseBotAction(ripoff)?.type, 'trade_decline');
  ripoff = declineTrade(ripoff, 'p2');
  assert.equal(ripoff.pendingTrade, null);

  // Generous trade (p1 offers tile 1 + 900 M for tile 3) -> bot accepts and swaps ownership/cash atomically
  const p1Before = state.players[0].money;
  const p2Before = state.players[1].money;
  let fair = proposeTrade(state, {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerTileIds: [1],
    requestTileIds: [3],
    offerMoney: 900,
    requestMoney: 0,
  });
  assert.ok(fair.pendingTrade);
  assert.equal(evaluateBotTradeDecision(fair, fair.pendingTrade!), true);
  assert.equal(chooseBotAction(fair)?.type, 'trade_accept');

  fair = acceptTrade(fair, 'p2');
  assert.equal(fair.pendingTrade, null);
  assert.equal(fair.ownership[1].ownerId, 'p2');
  assert.equal(fair.ownership[3].ownerId, 'p1');
  assert.equal(fair.players[0].money, p1Before - 900);
  assert.equal(fair.players[1].money, p2Before + 900);
});

test('applyAfkTimeoutAction advances stalled turn and getPlayerActionHints computes accurate counts', () => {
  let state = makeTwoPlayerGame('friends');
  state.ownership[1] = { ownerId: 'p1', houses: 1, mortgaged: false };
  state.ownership[3] = { ownerId: 'p1', houses: 0, mortgaged: false };
  state.ownership[5] = { ownerId: 'p1', houses: 0, mortgaged: true };

  const hints = getPlayerActionHints(state, 'p1');
  assert.deepEqual(hints.monopolyGroups, ['brown']);
  assert.equal(hints.colorGroupProgress.brown.isMonopoly, true);
  assert.equal(hints.colorGroupProgress.brown.owned, 2);
  assert.equal(hints.colorGroupProgress.brown.total, 2);
  // Only what the bank would really allow: build evenly, no mortgage in a group with houses
  assert.deepEqual(hints.buildableTileIds, [3]);
  assert.deepEqual(hints.sellableHouseTileIds, [1]);
  assert.deepEqual(hints.mortgageableTileIds, []);
  assert.deepEqual(hints.redeemableTileIds, [5]);

  // AFK timeout on awaiting_end_turn hands turn cleanly to p2
  state.phase = 'awaiting_end_turn';
  const afterTimeout = applyAfkTimeoutAction(state);
  assert.equal(afterTimeout.currentPlayerIndex, 1);
  assert.equal(afterTimeout.phase, 'awaiting_roll');
});

test('landing on Jail tile (corner_jail) is a safe visit while Arrest tile (corner_goto_jail) imprisons the player', () => {
  // 1. Direct landing on tile 10 (Тюрьма) is "в гостях" — does NOT imprison
  let stateDirect = makeTwoPlayerGame('bots');
  stateDirect.players[0].position = 6;
  stateDirect = rollDiceAndMove(stateDirect, [1, 3]); // 6 + 4 = 10
  assert.equal(stateDirect.players[0].position, JAIL_TILE_ID);
  assert.equal(stateDirect.players[0].inJail, false);
  assert.equal(stateDirect.phase, 'awaiting_end_turn');

  // 2. Landing on tile 30 (Арест) sends player to tile 10 and imprisons them
  let stateArrest = makeTwoPlayerGame('bots');
  stateArrest.players[0].position = 26;
  stateArrest = rollDiceAndMove(stateArrest, [1, 3]); // 26 + 4 = 30
  assert.equal(stateArrest.players[0].position, JAIL_TILE_ID);
  assert.equal(stateArrest.players[0].inJail, true);
  assert.equal(stateArrest.players[0].jailTurns, 0);
  assert.equal(stateArrest.lastSoundEvent?.type, 'jail_enter');
});

test('compute3DCameraPreset keeps mobile portrait 3D board tight and readable', async () => {
  const { compute3DCameraPreset } = await import('./boardCamera');
  const portrait = compute3DCameraPreset(0.82, 'overview');
  const desktop = compute3DCameraPreset(1.45, 'overview');
  assert.equal(portrait.fov, 42);
  assert.equal(desktop.fov, 38);
  const portraitDist = Math.hypot(portrait.position[1], portrait.position[2]);
  assert.ok(portraitDist < 32, `Portrait distance ${portraitDist} should stay tight under 32 units`);
  assert.ok(portraitDist >= 22.5);
});


function startAuction() {
  let state = makeTwoPlayerGame('friends');
  // Find the first purchasable property and land on it
  const target = getBoardTiles(state.editionId).find((t) => t.kind === 'property')!;
  const steps = target.id; // players start on tile 0
  const d1 = Math.min(6, steps - 1);
  state = rollDiceAndMove(state, [d1, steps - d1]);
  assert.equal(state.phase, 'awaiting_buy');
  state = declineCurrentProperty(state);
  assert.equal(state.phase, 'awaiting_auction');
  return state;
}

test('auction rejects non-finite, zero and negative bids', () => {
  const state = startAuction();
  const bidder = state.auction!.activeBidderIds[state.auction!.turnBidderIndex];
  for (const bad of [NaN, Infinity, -Infinity, 0, -500]) {
    assert.equal(placeAuctionBid(state, bidder, bad), state, `bid ${bad} must be ignored`);
  }
  const ok = placeAuctionBid(state, bidder, state.auction!.currentBid);
  assert.equal(ok.auction!.highestBidderId, bidder);
});

test('NaN bid can no longer corrupt the winner balance', () => {
  let state = startAuction();
  const first = state.auction!.activeBidderIds[state.auction!.turnBidderIndex];
  const other = state.auction!.activeBidderIds.find((id) => id !== first)!;
  state = placeAuctionBid(state, first, NaN);
  state = passAuction(state, first);
  state = passAuction(state, other);
  for (const p of state.players) assert.ok(Number.isFinite(p.money));
});

test('a third party cannot overwrite a fresh pending trade', () => {
  let state = createInitialGameState(
    [
      { id: 'p1', name: 'A', isBot: false, equipped: baseEquipped },
      { id: 'p2', name: 'B', isBot: false, equipped: baseEquipped },
      { id: 'p3', name: 'C', isBot: false, equipped: baseEquipped },
    ],
    'friends'
  );
  state = proposeTrade(state, {
    fromPlayerId: 'p1', toPlayerId: 'p2', offerTileIds: [], requestTileIds: [],
    offerMoney: 100, requestMoney: 0,
  });
  const pending = state.pendingTrade;
  assert.ok(pending);
  state = proposeTrade(state, {
    fromPlayerId: 'p3', toPlayerId: 'p2', offerTileIds: [], requestTileIds: [],
    offerMoney: 50, requestMoney: 0,
  });
  assert.equal(state.pendingTrade, pending);
});

test('early finish by net worth grants no ranked points', () => {
  const started = makeTwoPlayerGame('friends');
  started.turnNumber = MIN_RANKED_TURNS;
  const state = declareEarlyFinishByNetWorth(started);
  assert.equal(state.phase, 'game_over');
  const winner = state.winnerId!;
  assert.equal(computeMatchRewards(state, winner).rankedPointsEarned, 0);
  assert.ok(computeMatchRewards(state, winner).coinsEarned > 0);
});

test('friends match shorter than the minimum rounds grants no ranked points', () => {
  const state = makeTwoPlayerGame('friends');
  state.winnerId = 'p1';
  state.turnNumber = MIN_RANKED_TURNS - 1;
  assert.equal(computeMatchRewards(state, 'p1').rankedPointsEarned, 0);
});

test('a match shorter than the minimum rounds pays no coins (no surrender farming)', () => {
  const state = makeTwoPlayerGame('bots');
  state.winnerId = 'p2';
  state.turnNumber = MIN_REWARD_TURNS - 1;
  const reward = computeMatchRewards(state, 'p1');
  assert.equal(reward.coinsEarned, 0);
  assert.equal(reward.seasonalPointsEarned, 0);
  state.turnNumber = MIN_REWARD_TURNS;
  assert.ok(computeMatchRewards(state, 'p1').coinsEarned > 0);
});

test('players with the same name are told apart in a match', () => {
  const mk = (id: string, name: string) => ({ id, name, isBot: false, equipped: baseEquipped });
  const state = createInitialGameState([mk('a', 'Али'), mk('b', 'Али'), mk('c', 'Вера'), mk('d', 'Али')], 'friends', 'names', 'world');
  assert.deepEqual(state.players.map((p) => p.name), ['Али', 'Али 2', 'Вера', 'Али 3']);
});

test('every edition has its own 22 cities or streets, and a photo caption only under its own city', () => {
  for (const id of ['world', 'classic_ru', 'banking', 'speed'] as const) {
    const streets = getBoardTiles(id).filter((t) => t.kind === 'property');
    assert.equal(new Set(streets.map((t) => t.name)).size, 22, id);
    for (const t of getBoardTiles(id)) {
      if (t.photo?.city && t.photo.landmark) assert.ok(`${t.name} ${t.country}`.includes(t.photo.city), `${id}: ${t.name}`);
    }
  }
  assert.ok(!getBoardTiles('speed').some((t) => /Бордуок|Парк Плейс|ав\./.test(t.name)));
});
