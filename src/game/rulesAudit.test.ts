/** Rules checked against the classic board game: each of these was wrong before. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { getEdition } from './catalog';
import {
  acceptTrade,
  applyAfkTimeoutAction,
  calculateRent,
  createInitialGameState,
  declareBankruptcy,
  endTurn,
  getPlayerActionHints,
  passAuction,
  placeAuctionBid,
  proposeTrade,
  rollDiceAndMove,
  toggleMortgage,
  useJailFreeCard,
  type CreateGameOptions,
} from './monopolyEngine';
import type { MonopolyGameState } from './types';

const equipped = { board: 'b', token: 't', dice: 'd', frame: 'f', background: 'g' };

function game(kinds: string, options: CreateGameOptions = { classicRules: true }): MonopolyGameState {
  return createInitialGameState(
    kinds.split('').map((k, i) => ({ id: `p${i + 1}`, name: `Игрок ${i + 1}`, isBot: k === 'b', equipped })),
    'friends',
    'audit',
    'world',
    options
  );
}
const own = (s: MonopolyGameState, id: number, ownerId: string, houses = 0, mortgaged = false) => {
  s.ownership[id] = { ownerId, houses, mortgaged };
};
const cards = getEdition('world');
const chance = (pick: (c: (typeof cards.chanceCards)[number]) => unknown) => cards.chanceCards.findIndex((c) => Boolean(pick(c)));

test('third failed try in jail with no cash: raise the fine first, then walk the roll', () => {
  let s = game('hhh');
  s.players[0].inJail = true;
  s.players[0].jailTurns = 2;
  s.players[0].position = 10;
  s.players[0].money = 100;
  own(s, 39, 'p1');
  s = rollDiceAndMove(s, [1, 2]); // 10 + 3 = 13, a free street
  assert.equal(s.phase, 'awaiting_debt');
  assert.equal(s.debtorId, 'p1');
  assert.equal(s.players[0].position, 10, 'does not move before paying');
  s = toggleMortgage(s, 39, 'p1');
  assert.equal(s.debtorId, null);
  assert.equal(s.players[0].money, 100 - 500 + 2000);
  assert.equal(s.players[0].position, 13, 'moves by the same roll once the fine is paid');
  assert.equal(s.phase, 'awaiting_buy');
});

test('after a fine raised by hand the turn goes on, whatever cell the token walks to', () => {
  const debtor = () => {
    const s = game('hhh');
    Object.assign(s.players[0], { inJail: true, jailTurns: 2, position: 10, money: 100 });
    own(s, 39, 'p1');
    return s;
  };
  // 10 + 5: a rival's airport, 10 + 7: a card that pays
  let s = debtor();
  own(s, 15, 'p2');
  s = toggleMortgage(rollDiceAndMove(s, [2, 3]), 39, 'p1');
  assert.deepEqual([s.players[0].position, s.phase], [15, 'awaiting_end_turn']);
  s = debtor();
  s.treasuryDeckOrder = [cards.treasuryCards.findIndex((c) => (c.cashDelta ?? 0) > 0)];
  s = toggleMortgage(rollDiceAndMove(s, [3, 4]), 39, 'p1');
  assert.deepEqual([s.players[0].position, s.phase], [17, 'awaiting_end_turn'], 'used to hang here for good');
});

test('bankrupt by the jail fine: the token does not walk on', () => {
  let s = game('bhh');
  s.players[0].inJail = true;
  s.players[0].jailTurns = 2;
  s.players[0].position = 10;
  s.players[0].money = 100;
  own(s, 13, 'p2');
  const owner = s.players[1].money;
  s = rollDiceAndMove(s, [1, 2]);
  assert.equal(s.players[0].bankrupt, true);
  assert.equal(s.players[1].money, owner, 'no rent from a player who is out');
  assert.equal(s.players[0].money, 0);
  assert.equal(s.phase, 'awaiting_end_turn');
});

test('"everyone pays you": two players short of cash settle one after another', () => {
  let s = game('hhhh');
  s.players[0].position = 4;
  for (const [i, tile] of [[1, 5], [2, 15]]) {
    s.players[i].money = 50;
    own(s, tile, `p${i + 1}`);
  }
  s = rollDiceAndMove(s, [1, 2], chance((c) => c.collectFromEach));
  assert.equal(s.phase, 'awaiting_debt');
  const first = s.debtorId!;
  s = toggleMortgage(s, first === 'p2' ? 5 : 15, first);
  assert.equal(s.phase, 'awaiting_debt', 'the second debt is not forgotten');
  const second = s.debtorId!;
  assert.notEqual(second, first);
  s = toggleMortgage(s, second === 'p2' ? 5 : 15, second);
  assert.notEqual(s.phase, 'awaiting_debt');
  assert.ok(s.players.every((p) => p.money >= 0));
});

test('a trade cannot push a player below zero through the 10% mortgage fee', () => {
  let s = game('hh');
  s.phase = 'awaiting_end_turn';
  own(s, 39, 'p1', 0, true); // fee 200
  s.players[1].money = 150;
  s = proposeTrade(s, { fromPlayerId: 'p1', toPlayerId: 'p2', offerTileIds: [39], requestTileIds: [], offerMoney: 0, requestMoney: 100 });
  s = acceptTrade(s, 'p2');
  assert.ok(s.players[1].money >= 0, `money ${s.players[1].money}`);
  assert.equal(s.ownership[39].ownerId, 'p1', 'the deal is off');
  assert.equal(s.pendingTrade, null);
});

test('"back 3 cells" onto a card cell draws that card', () => {
  let s = game('hh');
  s.players[0].position = 33;
  s = rollDiceAndMove(s, [1, 2], chance((c) => c.moveSteps === -3)); // 36 -> 33, the other deck
  assert.equal(s.players[0].position, 33);
  assert.equal(s.lastCard?.deck, 'treasury');
});

test('airports and utilities count for the rent of the others even when mortgaged', () => {
  const s = game('hh');
  own(s, 5, 'p1');
  own(s, 15, 'p1', 0, true);
  assert.equal(calculateRent(s, 5, 7), 500, 'two airports owned');
  assert.equal(calculateRent(s, 15, 7), 0);
  own(s, 12, 'p1');
  own(s, 28, 'p1', 0, true);
  assert.equal(calculateRent(s, 12, 7), 700, 'both utilities owned');
});

test('bankrupt to the bank: the streets are auctioned one by one, free of mortgage', () => {
  let s = game('hhh');
  s.players[0].position = 1;
  s.players[0].money = 10;
  own(s, 6, 'p1', 0, true);
  own(s, 24, 'p1', 0, true);
  s = rollDiceAndMove(s, [1, 2]); // income tax 2000
  assert.equal(s.players[0].bankrupt, true);
  assert.equal(s.phase, 'awaiting_auction');
  assert.equal(s.auction?.tileId, 6);
  assert.ok(!s.auction!.activeBidderIds.includes('p1'));
  const bidder = s.auction!.activeBidderIds[0];
  s = placeAuctionBid(s, bidder, s.auction!.currentBid);
  s = passAuction(s, s.auction!.activeBidderIds[s.auction!.turnBidderIndex]);
  assert.deepEqual(s.ownership[6], { ownerId: bidder, houses: 0, mortgaged: false });
  assert.equal(s.auction?.tileId, 24, 'then the next street');
  s = passAuction(s, s.auction!.activeBidderIds[s.auction!.turnBidderIndex]);
  s = passAuction(s, s.auction!.activeBidderIds[s.auction!.turnBidderIndex]);
  assert.equal(s.ownership[24], undefined, 'nobody wanted it: stays free');
  assert.equal(s.phase, 'awaiting_end_turn');
  s = endTurn(s);
  assert.equal(s.currentPlayerIndex, 1);
});

test('giving up on one\'s own turn: the streets are auctioned, then the next player rolls', () => {
  let s = game('hhh');
  own(s, 6, 'p1');
  s = declareBankruptcy(s, 'p1');
  assert.equal(s.phase, 'awaiting_auction');
  assert.equal(s.currentPlayerIndex, 1);
  s = passAuction(s, s.auction!.activeBidderIds[s.auction!.turnBidderIndex]);
  s = passAuction(s, s.auction!.activeBidderIds[s.auction!.turnBidderIndex]);
  assert.equal(s.phase, 'awaiting_roll');
  assert.equal(s.currentPlayerIndex, 1);
});

test('leaving during an auction or a pending offer does not hang the match', () => {
  let s = game('hhh');
  s.players[0].money = 10; // cannot buy: straight to auction
  s = rollDiceAndMove(s, [1, 2]);
  assert.equal(s.auction?.activeBidderIds[0], 'p2');
  s = declareBankruptcy(s, 'p2');
  assert.deepEqual(s.auction?.activeBidderIds, ['p3']);
  s = placeAuctionBid(s, 'p3', s.auction!.currentBid);
  assert.equal(s.ownership[3]?.ownerId, 'p3');

  let t = game('hhh');
  t = proposeTrade(t, { fromPlayerId: 'p1', toPlayerId: 'p2', offerTileIds: [], requestTileIds: [], offerMoney: 100, requestMoney: 0 });
  t = declareBankruptcy(t, 'p2');
  assert.equal(t.pendingTrade, null);
});

test('no mortgaging a street that is on offer behind the partner\'s back', () => {
  let s = game('hh');
  s.phase = 'awaiting_end_turn';
  own(s, 39, 'p1');
  s = proposeTrade(s, { fromPlayerId: 'p1', toPlayerId: 'p2', offerTileIds: [39], requestTileIds: [], offerMoney: 0, requestMoney: 4000 });
  s = toggleMortgage(s, 39, 'p1');
  assert.equal(s.ownership[39].mortgaged, true);
  assert.equal(s.pendingTrade, null, 'the offer is withdrawn: it promised a street without a mortgage');
});

test('a jail pass in someone\'s hand is not in the deck, and returns once used', () => {
  let s = game('hh');
  const pass = chance((c) => c.jailFree);
  s.players[0].position = 4;
  s = rollDiceAndMove(s, [1, 2], pass);
  assert.equal(s.players[0].jailFreeCards, 1);
  const drawAll = () => {
    const seen: string[] = [];
    s.chanceDeckOrder = [];
    for (let i = 0; i < cards.chanceCards.length - 1; i++) {
      s.phase = 'awaiting_roll';
      s.currentPlayerIndex = 0;
      s.consecutiveDoubles = 0;
      s.players.forEach((p) => (p.money = 50000));
      Object.assign(s.players[0], { position: 4, inJail: false });
      s.ownership = {};
      s = rollDiceAndMove(s, [1, 2]);
      seen.push(s.logs.map((l) => l.text).find((l) => l.includes('открыл карту')) ?? '');
    }
    return seen.join('\n');
  };
  assert.ok(!drawAll().includes(cards.chanceCards[pass].title));
  Object.assign(s.players[0], { inJail: true, position: 10 });
  s.phase = 'awaiting_roll';
  s = useJailFreeCard(s);
  s.chanceDeckOrder = [pass];
  s.phase = 'awaiting_roll';
  Object.assign(s.players[0], { position: 4, inJail: false });
  s = rollDiceAndMove(s, [1, 2]);
  assert.equal(s.players[0].jailFreeCards, 1, 'the used pass can be drawn again');
});

test('time ran out in debt: cheap assets go first, buildings are sold evenly', () => {
  let s = game('hh');
  own(s, 16, 'p1', 3);
  own(s, 18, 'p1', 3);
  own(s, 19, 'p1', 3);
  own(s, 1, 'p1');
  own(s, 12, 'p1');
  s.phase = 'awaiting_debt';
  s.debtorId = 'p1';
  s.players[0].money = -900;
  s = applyAfkTimeoutAction(s);
  assert.ok(s.players[0].money >= 0);
  assert.deepEqual([16, 18, 19].map((id) => s.ownership[id].houses), [3, 3, 3], 'the working street group is untouched');
  assert.ok(s.ownership[1].mortgaged && s.ownership[12].mortgaged);

  let t = game('hh');
  [16, 18, 19].forEach((id) => own(t, id, 'p1', 3));
  t.phase = 'awaiting_debt';
  t.debtorId = 'p1';
  t.players[0].money = -1000;
  t = applyAfkTimeoutAction(t);
  const left = [16, 18, 19].map((id) => t.ownership[id].houses);
  assert.ok(Math.max(...left) - Math.min(...left) <= 1, `even: ${left}`);
  assert.equal(left.reduce((a, b) => a + b, 0), 7, 'and no more than the debt needs');
});

test('the "+" on «Мои улицы» counts only what the rules allow right now', () => {
  const s = game('hh');
  own(s, 1, 'p1', 1);
  own(s, 3, 'p1', 0);
  const hints = getPlayerActionHints(s, 'p1');
  assert.deepEqual(hints.buildableTileIds, [3], 'even building: tile 1 already has a house more');
  assert.deepEqual(hints.mortgageableTileIds, [], 'no mortgage in a group with buildings');
  own(s, 3, 'p1', 2);
  assert.deepEqual(getPlayerActionHints(s, 'p1').sellableHouseTileIds, [3], 'even selling');
});

test('another player settling a debt does not eat the doubles roll of the current one', () => {
  let s = game('hhh');
  s.players[0].position = 5;
  s.players[1].money = 50;
  own(s, 6, 'p2', 0);
  own(s, 39, 'p2', 0);
  s = rollDiceAndMove(s, [1, 1], chance((c) => c.collectFromEach));
  assert.equal(s.debtorId, 'p2');
  s = declareBankruptcy(s, 'p2');
  assert.equal(s.players[1].bankrupt, true);
  assert.equal(s.ownership[39]?.ownerId, 'p1', 'the creditor takes the streets');
  assert.equal(s.phase, 'awaiting_roll');
  assert.equal(s.currentPlayerIndex, 0);
});

test('a player in debt can save themselves by selling a street to another player', () => {
  let s = game('hh');
  own(s, 39, 'p1');
  s.phase = 'awaiting_debt';
  s.debtorId = 'p1';
  s.players[0].money = -2500;
  s = proposeTrade(s, { fromPlayerId: 'p1', toPlayerId: 'p2', offerTileIds: [39], requestTileIds: [], offerMoney: 0, requestMoney: 3000 });
  s = acceptTrade(s, 'p2');
  assert.equal(s.ownership[39].ownerId, 'p2');
  assert.equal(s.players[0].money, 500);
  assert.equal(s.debtorId, null);
  assert.equal(s.phase, 'awaiting_end_turn');
});

test('giving up as the last seat still counts the round', () => {
  let s = game('hhh');
  s.currentPlayerIndex = 2;
  s = declareBankruptcy(s, 'p3');
  assert.equal(s.turnNumber, 2);
  assert.equal(s.currentPlayerIndex, 0);
});
