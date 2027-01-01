import test from 'node:test';
import { getBoardTiles } from './catalog';
import assert from 'node:assert/strict';
import { tablePauseMs } from './pacing';
import {
  BANK_HOUSES,
  canManageAssetsNow,
  groupHasBuildings,
  proposeTrade,
  toggleMortgage,
  cancelCreditPurchase,
  buildHouseRound,
  buyCurrentProperty,
  countBuildingsInUse,
  calculateRent,
  botProposeTrade,
  placeAuctionBid,
  evaluateBotTradeDecision,
  findBotTradeProposal,
  endTurn,
  getHouseRules,
  buildHouse,
  createInitialGameState,
  getBuildBlockReason,
  getSellBlockReason,
  rollDiceAndMove,
  sellHouse,
  refreshPlayerColors,
} from './monopolyEngine';

const equipped = {
  board: 'board_neon_city',
  token: 'token_crystal',
  dice: 'dice_plasma',
  frame: 'frame_basic',
  background: 'bg_obsidian',
};

function makeGame() {
  const s = createInitialGameState(
    [
      { id: 'p1', name: 'Бот А', isBot: true, equipped },
      { id: 'p2', name: 'Бот Б', isBot: true, equipped },
      { id: 'p3', name: 'Бот В', isBot: true, equipped },
    ],
    'bots',
    'rules_test'
  );
  s.ownership = {};
  return s;
}

const totalMoney = (s: ReturnType<typeof makeGame>) => s.players.reduce((a, p) => a + p.money, 0);

test('bankrupt by rent: creditor gets the streets, and no money is created', () => {
  let s = makeGame();
  // p2 owns tile 1 with a hotel-level rent; p1 has little cash and one street
  s.ownership[1] = { ownerId: 'p2', houses: 5, mortgaged: false };
  s.ownership[3] = { ownerId: 'p2', houses: 5, mortgaged: false };
  s.ownership[6] = { ownerId: 'p1', houses: 0, mortgaged: true };
  s.players[0].money = 100;
  s.players[0].position = 0;
  const before = totalMoney(s);
  s = rollDiceAndMove(s, [0, 1]);
  const p1 = s.players.find((p) => p.id === 'p1')!;
  const p2 = s.players.find((p) => p.id === 'p2')!;
  assert.equal(p1.bankrupt, true);
  assert.equal(s.ownership[6]?.ownerId, 'p2', 'street goes to the creditor');
  assert.equal(s.ownership[6]?.mortgaged, true, 'mortgage stays');
  // p2 got exactly what p1 had (100), not the full rent; the mortgaged street
  // taken over costs p2 10% of its mortgage, paid to the bank
  const fee = Math.round((getBoardTiles(s.editionId)[6].price * 0.5) * 0.1);
  assert.equal(totalMoney(s), before - fee);
  assert.ok(p2.money > 0);
});

test('a street the player cannot afford goes to auction', () => {
  let s = makeGame();
  s.players[0].money = 10;
  s.players[0].position = 0;
  s = rollDiceAndMove(s, [0, 1]);
  assert.equal(s.phase, 'awaiting_auction');
  assert.ok(s.auction && s.auction.activeBidderIds.length >= 1);
});

test('houses are built and sold evenly across the colour group', () => {
  let s = makeGame();
  s.ownership[1] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.ownership[3] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.players[0].money = 100000;
  s.phase = 'awaiting_end_turn';
  s = buildHouse(s, 1, 'p1');
  assert.equal(s.ownership[1].houses, 1);
  assert.match(getBuildBlockReason(s, 1, 'p1') ?? '', /равномерно/);
  s = buildHouse(s, 1, 'p1');
  assert.equal(s.ownership[1].houses, 1, 'second house on the same street is refused');
  s = buildHouse(s, 3, 'p1');
  assert.equal(s.ownership[3].houses, 1);
  s = buildHouse(s, 3, 'p1');
  assert.equal(s.ownership[3].houses, 2);
  assert.match(getSellBlockReason(s, 1, 'p1') ?? '', /равномерно/);
  s = sellHouse(s, 1, 'p1');
  assert.equal(s.ownership[1].houses, 1, 'sell from the fuller street first');
  s = sellHouse(s, 3, 'p1');
  assert.equal(s.ownership[3].houses, 1);
});

test('the bank runs out of houses at 32', () => {
  const s = makeGame();
  // 8 other streets with 4 houses each = 32 houses in use
  [6, 8, 9, 11, 13, 14, 16, 18].forEach((id) => (s.ownership[id] = { ownerId: 'p2', houses: 4, mortgaged: false }));
  s.ownership[1] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.ownership[3] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.players[0].money = 100000;
  assert.equal(BANK_HOUSES, 32);
  assert.match(getBuildBlockReason(s, 1, 'p1') ?? '', /кончились дома/);
});

test('classic rules: no parking jackpot, no Start bonus, taxes go to the bank', () => {
  let s = createInitialGameState(
    [
      { id: 'p1', name: 'А', isBot: true, equipped },
      { id: 'p2', name: 'Б', isBot: true, equipped },
    ],
    'bots',
    'classic_test',
    'world',
    { classicRules: true }
  );
  assert.equal(getHouseRules(s).parkingJackpot, false);
  const money = s.players[0].money;
  s.players[0].position = 38; // two steps to Start
  s = rollDiceAndMove(s, [1, 1]);
  // exactly on Start: salary only, no +500
  assert.equal(s.players[0].money, money + s.goSalary);
  assert.equal(s.parkingPool, 0);
});

test('the match ends by net worth after the round limit', () => {
  let s = createInitialGameState(
    [
      { id: 'p1', name: 'А', isBot: true, equipped },
      { id: 'p2', name: 'Б', isBot: true, equipped },
    ],
    'bots',
    'rounds_test',
    'world',
    { maxRounds: 2 }
  );
  for (let i = 0; i < 400 && s.phase !== 'game_over'; i++) {
    s.phase = 'awaiting_end_turn';
    s.consecutiveDoubles = 0;
    s = endTurn(s);
  }
  assert.equal(s.phase, 'game_over');
  assert.ok(s.winnerId);
  assert.equal(s.endedEarly, false, 'a full-length match still counts for rankings');
});

test('a card that moves the token resolves the new tile (free airport can be bought)', () => {
  let s = makeGame();
  s.players[0].position = 4;
  s.players[0].money = 50000;
  // tile 7 is Chance; card index 10 = "Срочный рейс в аэропорт" (moveTo 5)
  s = rollDiceAndMove(s, [1, 2], 10);
  // nearest airport ahead of tile 7 is 15
  assert.equal(s.players[0].position, 15);
  assert.equal(s.phase, 'awaiting_buy');
  assert.equal(s.pendingTileId, 15);
});

test('"nearest airport" card: the owner gets double rent', () => {
  let s = makeGame();
  s.ownership[15] = { ownerId: 'p2', houses: 0, mortgaged: false };
  const single = calculateRent(s, 15, 3);
  s.players[0].position = 4;
  const before = s.players[0].money;
  s = rollDiceAndMove(s, [1, 2], 10);
  assert.equal(s.players[0].position, 15);
  assert.equal(before - s.players[0].money, single * 2);
  assert.equal(s.nextRentMultiplier, undefined);
});

test('a bot offers to buy the last street of a colour group, once per few rounds', () => {
  let s = makeGame();
  s.ownership[1] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.ownership[3] = { ownerId: 'p2', houses: 0, mortgaged: false };
  s.players[0].money = 20000;
  assert.equal(findBotTradeProposal(s, 'p1'), null, 'the first rounds are for buying from the bank');
  s.turnNumber = 6;
  const proposal = findBotTradeProposal(s, 'p1');
  assert.ok(proposal);
  assert.deepEqual(proposal!.requestTileIds, [3]);
  assert.equal(proposal!.toPlayerId, 'p2');
  s = botProposeTrade(s, 'p1');
  assert.equal(s.pendingTrade?.fromPlayerId, 'p1');
  // the other bot finds the offer fair and accepts it
  assert.equal(evaluateBotTradeDecision(s, s.pendingTrade!), true);
  s.pendingTrade = null;
  assert.equal(findBotTradeProposal(s, 'p1'), null, 'not repeated right away');
});

test('repair card charges per house and per hotel', () => {
  let s = makeGame();
  s.ownership[1] = { ownerId: 'p1', houses: 2, mortgaged: false };
  s.ownership[3] = { ownerId: 'p1', houses: 5, mortgaged: false };
  s.players[0].position = 4;
  s.players[0].money = 10000;
  // tile 7 is Chance; card index 14 = "Капитальный ремонт" (250 per house, 1000 per hotel)
  s = rollDiceAndMove(s, [1, 2], 14);
  assert.equal(s.players[0].money, 10000 - (2 * 250 + 1000));
});

test('utility rent follows the board game: 4x dice with one, 10x with both (x10 scale)', () => {
  const s = makeGame();
  s.ownership[12] = { ownerId: 'p2', houses: 0, mortgaged: false };
  assert.equal(calculateRent(s, 12, 7), 7 * 40 * (s.rentMultiplier || 1));
  s.ownership[28] = { ownerId: 'p2', houses: 0, mortgaged: false };
  assert.equal(calculateRent(s, 12, 7), 7 * 100 * (s.rentMultiplier || 1));
});

test('breaking a hotel when the bank is short of houses keeps the 32-house limit', () => {
  let s = makeGame();
  // 30 houses already on the board, so the bank has only 2 left
  [6, 8, 9, 11, 13, 14, 16].forEach((id) => (s.ownership[id] = { ownerId: 'p2', houses: 4, mortgaged: false }));
  s.ownership[18] = { ownerId: 'p2', houses: 2, mortgaged: false };
  s.ownership[1] = { ownerId: 'p1', houses: 5, mortgaged: false };
  s.ownership[3] = { ownerId: 'p1', houses: 5, mortgaged: false };
  s.phase = 'awaiting_end_turn';
  const money = s.players[0].money;
  s = sellHouse(s, 1, 'p1');
  assert.equal(s.ownership[1].houses, 2, 'drops to the 2 houses the bank still has');
  assert.ok(countBuildingsInUse(s).houses <= BANK_HOUSES);
  const houseCost = getBoardTiles(s.editionId)[1].houseCost ?? 0;
  assert.equal(s.players[0].money, money + 3 * Math.floor(houseCost * 0.5), 'paid for the 3 levels sold');
});

test('a person short of cash can still buy and then mortgage to pay', () => {
  let s = makeGame();
  s.players[0].isBot = false;
  s.ownership[6] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.ownership[8] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.players[0].money = 100;
  s.players[0].position = 0;
  s = rollDiceAndMove(s, [0, 1]);
  assert.equal(s.phase, 'awaiting_buy', 'offered to buy, not sent to auction');
  s = buyCurrentProperty(s);
  assert.equal(s.ownership[1]?.ownerId, 'p1');
  assert.equal(s.phase, 'awaiting_debt', 'now has to mortgage to cover the price');
});

test('"+1 дом на квартал" builds one level on every street of the group', () => {
  let s = makeGame();
  s.ownership[1] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.ownership[3] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.players[0].money = 100000;
  s.phase = 'awaiting_end_turn';
  s = buildHouseRound(s, 1, 'p1');
  assert.equal(s.ownership[1].houses, 1);
  assert.equal(s.ownership[3].houses, 1);
});

test('a purchase on credit can be called off: money back, street to auction', () => {
  let s = makeGame();
  s.players[0].isBot = false;
  s.ownership[6] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.players[0].money = 100;
  s.players[0].position = 0;
  s = rollDiceAndMove(s, [0, 1]);
  s = buyCurrentProperty(s);
  assert.equal(s.purchaseDebtTileId, 1);
  s = cancelCreditPurchase(s, 'p1');
  assert.equal(s.players[0].money, 100);
  assert.equal(s.ownership[1], undefined);
  assert.equal(s.purchaseDebtTileId, null);
  assert.ok(s.phase === 'awaiting_auction' || s.phase === 'awaiting_end_turn');
});

test('the chronicle speaks of the bot Виктория in the feminine', () => {
  let s = makeGame();
  s.players[1].name = 'Виктория';
  s.currentPlayerIndex = 1;
  s.players[1].position = 0;
  s = rollDiceAndMove(s, [0, 1]);
  s = buyCurrentProperty(s);
  assert.match(s.logs[0].text, /Виктория приобрела/);
  s = proposeTrade(s, { fromPlayerId: 'p2', toPlayerId: 'p1', offerTileIds: [], requestTileIds: [], offerMoney: 100, requestMoney: 0 });
  assert.match(s.logs[0].text, /Виктория предложила/, 'also after a pictogram');
  s.pendingTrade = null;
  s.phase = 'awaiting_auction';
  s.auction = { tileId: 5, currentBid: 200, highestBidderId: null, activeBidderIds: ['p2'], turnBidderIndex: 0, minIncrement: 100, bidsCount: 0 };
  s = placeAuctionBid(s, 'p2', 200);
  assert.ok(s.logs.some((l) => /Продано! Виктория выиграла/.test(l.text)), 'and after «Продано!»');
});

test('house rules: no auctions, mortgage fee, starting money, bot level', () => {
  let s = createInitialGameState(
    [
      { id: 'p1', name: 'А', isBot: true, equipped },
      { id: 'p2', name: 'Б', isBot: true, equipped },
    ],
    'bots',
    'hr_test',
    'world',
    { auctions: false, mortgageFee: true, startMoneyFactor: 1.5, botLevel: 'easy' }
  );
  assert.equal(s.players[0].money, 22500);
  assert.equal(s.botLevel, 'easy');
  s.players[0].money = 10;
  s.players[0].position = 0;
  s = rollDiceAndMove(s, [0, 1]);
  assert.notEqual(s.phase, 'awaiting_auction', 'no auction with the house rule off');
  assert.equal(findBotTradeProposal(s, 'p1'), null, 'easy bots do not start trades');
});

test('no mortgage or trade of a street while its colour group has buildings', () => {
  let s = makeGame();
  s.ownership[1] = { ownerId: 'p1', houses: 1, mortgaged: false };
  s.ownership[3] = { ownerId: 'p1', houses: 0, mortgaged: false };
  s.phase = 'awaiting_end_turn';
  assert.equal(groupHasBuildings(s, 3), true);
  assert.equal(toggleMortgage(s, 3, 'p1'), s, 'mortgage refused');
  const offered = proposeTrade(s, { fromPlayerId: 'p1', toPlayerId: 'p2', offerTileIds: [3], requestTileIds: [], offerMoney: 0, requestMoney: 100 });
  assert.deepEqual(offered.pendingTrade?.offerTileIds ?? [], [], 'the street is left out of the offer');
});

test('streets can be managed between turns; whole group doubles rent despite a mortgage', () => {
  let s = makeGame();
  s.ownership[1] = { ownerId: 'p2', houses: 0, mortgaged: false };
  s.ownership[3] = { ownerId: 'p2', houses: 0, mortgaged: true };
  // p1's turn (index 0), p2 manages streets anyway
  s.phase = 'awaiting_roll';
  assert.equal(canManageAssetsNow(s, 'p2'), true);
  s = toggleMortgage(s, 3, 'p2'); // redeem between turns
  assert.equal(s.ownership[3].mortgaged, false);
  s.ownership[3].mortgaged = true;
  const base = getBoardTiles(s.editionId)[1].rents![0] * (s.rentMultiplier || 1);
  assert.equal(calculateRent(s, 1, 7), base * 2, 'whole group owned: double rent even with tile 3 mortgaged');
  s.phase = 'awaiting_auction';
  assert.equal(canManageAssetsNow(s, 'p2'), false, 'not during an auction');
});

test('a match saved with the old seat colours is repainted, a new one is left alone', () => {
  const s = makeGame();
  const fresh = s.players.map((p) => p.color);
  refreshPlayerColors(s);
  assert.deepEqual(s.players.map((p) => p.color), fresh);
  ['#00F0FF', '#FF2A85', '#A3E635'].forEach((c, i) => (s.players[i].color = c));
  refreshPlayerColors(s);
  assert.deepEqual(s.players.map((p) => p.color), fresh);
  refreshPlayerColors(null); // a lobby has no match yet
});

test('a card that moved the figure on stays on the table with what it brought', () => {
  let s = makeGame();
  s.players[0].position = 4;
  s.players[0].money = 50000;
  s = rollDiceAndMove(s, [1, 2], 10);
  assert.equal(s.lastCard, null, 'the landing that follows clears the last card');
  assert.deepEqual(s.draws?.map((d) => [d.card.id, d.playerId, d.cash]), [['c11', 'p1', 0]]);
  s.phase = 'awaiting_roll';
  s = rollDiceAndMove(s, [1, 1]);
  assert.ok(!s.draws?.some((d) => d.card.id === 'c11'), 'the next throw clears the table');
});

test('bots wait while people read their card, but never longer than the card lies open', () => {
  const s = makeGame();
  const card = { id: 'x', deck: 'chance' as const, title: 'x', description: 'x' };
  s.players[0].isBot = true;
  s.draws = [{ card, playerId: 'p1', cash: 0 }];
  s.drawnAt = 1_000_000;
  const full = tablePauseMs(s, false, 1_000_000);
  assert.ok(full > 4000 && full < 7000);
  assert.equal(tablePauseMs(s, false, 1_000_000 + full), 0);
  assert.equal(tablePauseMs(s, false, 0), full, 'a clock set back does not stall the match');
  s.players[0].isBot = false;
  assert.equal(tablePauseMs(s, false, 1_000_000), 0, 'people end their own turn themselves');
});

test('bots wait until the dice have landed', () => {
  const s = makeGame();
  s.rolledAt = 1_000_000;
  assert.ok(tablePauseMs(s, true, 1_000_000) >= 950);
  assert.equal(tablePauseMs(s, true, 1_002_000), 0);
  assert.ok(tablePauseMs(s, true, 0) < 2000, 'a clock set back does not stall the match');
});
