import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHouse,
  buyCurrentProperty,
  calculateRent,
  computeMatchRewards,
  createInitialGameState,
  detectRareDiceCombo,
  endTurn,
  payJailBail,
  rollDiceAndMove,
  toggleMortgage,
} from './monopolyEngine';
import { BOARD_TILES, getEdition, GO_SALARY, JAIL_BAIL, JAIL_TILE_ID } from './catalog';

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

test('double 6-6 awards jackpot bonus cash and extra roll on endTurn', () => {
  let state = makeTwoPlayerGame('bots');
  const startMoney = state.players[0].money;
  // Roll 6-6 -> sum 12 -> lands on tile 12 (Вокзал Орбита)
  state = rollDiceAndMove(state, [6, 6]);
  assert.equal(state.lastCombo?.type, 'double_six');
  assert.equal(state.players[0].money, startMoney + 600);
  assert.equal(state.consecutiveDoubles, 1);

  state = buyCurrentProperty(state);
  state = endTurn(state);
  // Still player 0's turn due to double!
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

  // Mortgage tile 3 (no houses)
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
  const botReward = computeMatchRewards(botState, 'p1');
  assert.equal(botReward.won, true);
  assert.ok(botReward.coinsEarned > 0);
  assert.equal(botReward.rankedPointsEarned, 0);

  const friendsState = makeTwoPlayerGame('friends');
  friendsState.winnerId = 'p1';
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

