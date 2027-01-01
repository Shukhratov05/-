/** How the bots play: single decisions a strong player would check, and whole matches. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { getBoardTiles } from './catalog';
import { dangerAhead } from './boardMath';
import { evaluateBotTradeDecision, tradeOutlook } from './bots';
import {
  BANK_HOTELS,
  BANK_HOUSES,
  applyAfkTimeoutAction,
  applyBotAction,
  chooseBotAction,
  countBuildingsInUse,
  createInitialGameState,
  declineCurrentProperty,
  declineTrade,
  proposeTrade,
  type CreateGameOptions,
} from './monopolyEngine';
import type { BotLevel, MonopolyGameState, TradeOffer } from './types';

const equipped = { board: 'b', token: 't', dice: 'd', frame: 'f', background: 'g' };

function table(botLevel: BotLevel, players = 4, options: CreateGameOptions = {}): MonopolyGameState {
  return createInitialGameState(
    Array.from({ length: players }, (_, i) => ({ id: `b${i}`, name: `Бот ${i}`, isBot: true, equipped })),
    'bots',
    'bots_test',
    'world',
    { classicRules: true, botLevel, ...options }
  );
}
const own = (s: MonopolyGameState, ids: number[], ownerId: string, houses = 0, mortgaged = false) =>
  ids.forEach((id) => (s.ownership[id] = { ownerId, houses, mortgaged }));
const offer = (o: Partial<TradeOffer>): TradeOffer => ({
  id: 't', fromPlayerId: 'b1', toPlayerId: 'b0', offerTileIds: [], requestTileIds: [],
  offerMoney: 0, requestMoney: 0, offerJailCards: 0, requestJailCards: 0, createdAt: 0, ...o,
});

test('hard: does not hand over the last street of a strong group for a bit over its price', () => {
  const s = table('hard');
  own(s, [16, 18], 'b1');
  own(s, [19], 'b0');
  own(s, [39], 'b2');
  assert.equal(evaluateBotTradeDecision(s, offer({ requestTileIds: [19], offerMoney: 3000 })), false);
  // a beginner counts by the card: two prices for the last street of a colour
  s.botLevel = 'easy';
  assert.equal(evaluateBotTradeDecision(s, offer({ requestTileIds: [19], offerMoney: 3000 })), false);
  assert.equal(evaluateBotTradeDecision(s, offer({ requestTileIds: [19], offerMoney: 4000 })), true);
});

test('hard: takes a fair swap that gives both sides a whole group', () => {
  const s = table('hard');
  own(s, [16, 18, 21], 'b1');
  own(s, [19, 23, 24], 'b0');
  const swap = offer({ offerTileIds: [21], requestTileIds: [19] });
  const outlook = tradeOutlook(s, swap);
  assert.ok(outlook.from > 0 && outlook.to > 0, 'both gain at the expense of the other two');
  assert.deepEqual([outlook.completesFrom, outlook.completesTo], [[16], [21]]);
  // the partner's oranges are worth more than the bot's reds: even is not fair, a little cash makes it so
  assert.equal(evaluateBotTradeDecision(s, swap), false);
  assert.equal(evaluateBotTradeDecision(s, { ...swap, offerMoney: 1500 }), true);
  // the same swap when it closes the group for the other side only
  s.ownership[24].ownerId = 'b2';
  assert.equal(evaluateBotTradeDecision(s, swap), false);
});

test('hard: builds the group with the best return first, up to three houses', () => {
  let s = table('hard');
  own(s, [16, 18, 19, 31, 32, 34], 'b0');
  s.players[0].money = 9500;
  s.phase = 'awaiting_end_turn';
  for (let i = 0; i < 40; i++) {
    const a = chooseBotAction(s)!;
    if (a.type === 'end_turn') break;
    s = applyBotAction(s, a);
  }
  assert.deepEqual([16, 18, 19].map((id) => s.ownership[id].houses), [3, 3, 3]);
  assert.equal(s.ownership[31].houses, 0, 'the dear green streets wait');
});

test('hard: mortgages a lone street to pay for the third house, never a street of its groups', () => {
  let s = table('hard');
  own(s, [16, 18, 19], 'b0', 2);
  own(s, [5, 37], 'b0');
  s.players[0].money = 1400;
  s.phase = 'awaiting_end_turn';
  let mortgaged = 0;
  for (let i = 0; i < 40; i++) {
    const a = chooseBotAction(s)!;
    if (a.type === 'end_turn') break;
    if (a.type === 'mortgage') mortgaged += 1;
    s = applyBotAction(s, a);
  }
  assert.ok(mortgaged >= 1);
  assert.ok([16, 18, 19].every((id) => s.ownership[id].houses >= 3 && !s.ownership[id].mortgaged));
});

test('hard: buys the street that completes its group on credit; normal cannot', () => {
  const make = (level: BotLevel) => {
    const s = table(level);
    own(s, [16, 18], 'b0');
    own(s, [5, 12], 'b0');
    s.players[0].money = 1200;
    s.players[0].position = 19;
    s.phase = 'awaiting_buy';
    s.pendingTileId = 19;
    return s;
  };
  let s = make('hard');
  for (let i = 0; i < 5 && s.phase === 'awaiting_buy'; i++) s = applyBotAction(s, chooseBotAction(s)!);
  assert.equal(s.ownership[19]?.ownerId, 'b0');
  assert.ok(s.players[0].money >= 0);
  assert.equal(chooseBotAction(make('normal'))!.type, 'decline');
});

test('hard: leaves jail while there are streets to buy, stays when the board is full of hotels', () => {
  const s = table('hard');
  Object.assign(s.players[0], { inJail: true, position: 10, money: 9000 });
  assert.equal(chooseBotAction(s)!.type, 'jail_bail');
  own(s, [11, 13, 14, 16, 18, 19], 'b1', 5);
  own(s, [1, 3, 5, 6, 8, 9, 12, 15, 21, 23, 24, 25, 26, 27, 28, 29, 31, 32, 34, 35, 37, 39], 'b2');
  assert.equal(chooseBotAction(s)!.type, 'roll');
});

test('hard: bids over a rival to keep the last street of their group away from them', () => {
  const s = table('hard');
  own(s, [16, 18], 'b1');
  s.phase = 'awaiting_auction';
  s.auction = { tileId: 19, currentBid: 2000, highestBidderId: 'b1', activeBidderIds: ['b0', 'b1'], turnBidderIndex: 0, minIncrement: 100, bidsCount: 5 };
  assert.equal(chooseBotAction(s)!.type, 'auction_bid', 'over the list price');
  s.ownership = {};
  s.auction.currentBid = 3400;
  assert.equal(chooseBotAction(s)!.type, 'auction_pass', 'but not at any price for a plain street');
});

/** The table as a person sees it: seat 1 is theirs. */
const withPerson = (s: MonopolyGameState) => {
  s.players[1].isBot = false;
  return s;
};

test('nobody earns by selling a street to a bot and buying it back', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) {
    let s = withPerson(table(level));
    own(s, [16, 18], 'b0');
    own(s, [19], 'b1');
    own(s, [39], 'b2');
    const takes = (o: Partial<TradeOffer>) => evaluateBotTradeDecision(s, offer(o));
    let dearest = 0;
    for (let m = 100; m < 15000; m += 100) if (takes({ offerTileIds: [19], requestMoney: m })) dearest = m;
    assert.ok(dearest > 2000, `${level} pays over the price for its last street`);
    s = structuredClone(s);
    s.ownership[19].ownerId = 'b0';
    s.players[0].money -= dearest;
    s.players[1].money += dearest;
    assert.equal(takes({ requestTileIds: [19], offerMoney: dearest }), false, `${level} does not give it back for the same money`);
  }
});

test('a person who asks too cheap hears the price of the bot, once a round', () => {
  let s = withPerson(table('normal'));
  own(s, [16, 18, 21], 'b1');
  own(s, [19, 23, 24], 'b0');
  s.turnNumber = 8;
  s.phase = 'awaiting_end_turn';
  s.currentPlayerIndex = 1;
  const ask = { fromPlayerId: 'b1', toPlayerId: 'b0', offerTileIds: [21], requestTileIds: [19], offerMoney: 0, requestMoney: 0 };
  s = proposeTrade(s, ask);
  const answer = chooseBotAction(s)!;
  assert.equal(answer.type, 'trade_counter');
  s = applyBotAction(s, answer);
  const counter = s.pendingTrade!;
  assert.deepEqual([counter.fromPlayerId, counter.toPlayerId, counter.offerTileIds, counter.requestTileIds], ['b0', 'b1', [19], [21]]);
  assert.ok(counter.requestMoney > 0 && counter.requestMoney < 3000, `asks ${counter.requestMoney} on top`);
  // the price is an honest one: offered by the person, the bot takes it
  assert.equal(evaluateBotTradeDecision(s, offer({ ...ask, offerMoney: counter.requestMoney })), true);
  assert.equal(chooseBotAction(s), null, 'and it waits for the answer');
  s = declineTrade(s, 'b1');
  s = proposeTrade(s, ask);
  assert.equal(chooseBotAction(s)!.type, 'trade_decline', 'no haggling without end');
});

test('a bot waits for the answer of a person; if none comes in time it plays on', () => {
  let s = withPerson(table('normal', 4, { turnTimerSec: 30 }));
  own(s, [16, 18, 21], 'b0');
  own(s, [19, 23, 24], 'b1');
  s.turnNumber = 8;
  s.phase = 'awaiting_end_turn';
  s = applyBotAction(s, chooseBotAction(s)!);
  assert.equal(s.pendingTrade?.toPlayerId, 'b1');
  assert.equal(chooseBotAction(s), null);
  s = applyAfkTimeoutAction(s);
  assert.equal(s.pendingTrade, null);
  assert.equal(s.currentPlayerIndex, 0);
  assert.notEqual(chooseBotAction(s)?.type, 'trade_propose', 'the same offer does not come again at once');
});

test('a person who keeps saying no is asked for the same street less and less often', () => {
  let s = withPerson(table('normal'));
  own(s, [16, 18, 21], 'b0');
  own(s, [19, 23, 24], 'b1');
  const asked: Array<{ round: number; street: number }> = [];
  for (s.turnNumber = 6; s.turnNumber <= 35; s.turnNumber++) {
    s.phase = 'awaiting_end_turn';
    const a = chooseBotAction(s)!;
    if (a.type !== 'trade_propose') continue;
    s = applyBotAction(s, a);
    asked.push({ round: s.turnNumber, street: s.pendingTrade!.requestTileIds[0] });
    s = declineTrade(s, 'b1');
  }
  assert.ok(asked.length >= 2 && asked.length <= 6, JSON.stringify(asked));
  const gaps = asked.slice(1).map((x, i) => x.round - asked[i].round);
  assert.ok(gaps.every((gap, i) => gap >= 3 + i), gaps.join());
  for (const { street } of asked) {
    const rounds = asked.filter((x) => x.street === street).map((x) => x.round);
    assert.ok(rounds.every((r, i) => i === 0 || r - rounds[i - 1] >= 6 * i), `${street}: ${rounds}`);
  }
});

test('the leader does not get the last street of a colour from a player who has nothing to lose', () => {
  for (const level of ['normal', 'hard'] as const) {
    const s = withPerson(table(level));
    own(s, [11, 13, 14], 'b1', 3);
    own(s, [16, 18], 'b1');
    own(s, [19], 'b0');
    own(s, [21, 24], 'b2');
    s.players[0].money = 300;
    assert.equal(evaluateBotTradeDecision(s, offer({ requestTileIds: [19], offerMoney: 4000 })), false, level);
  }
});

test('an auction does not creep up from a tenth of the price', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) {
    let s = table(level);
    s.phase = 'awaiting_buy';
    s.pendingTileId = 29;
    s = declineCurrentProperty(s);
    let bids = 0;
    for (; s.phase === 'awaiting_auction'; bids++) s = applyBotAction(s, chooseBotAction(s)!);
    assert.ok(bids <= 14, `${level}: ${bids} bids and passes`);
    assert.ok(s.ownership[29], level);
  }
  // and nobody pays more than it takes to outbid the others
  const s = table('hard');
  s.players.slice(1).forEach((p) => (p.money = 400));
  s.phase = 'awaiting_auction';
  s.auction = { tileId: 29, currentBid: 300, highestBidderId: null, activeBidderIds: ['b0', 'b1', 'b2', 'b3'], turnBidderIndex: 0, minIncrement: 150, bidsCount: 0 };
  assert.deepEqual(chooseBotAction(s), { type: 'auction_bid', playerId: 'b0', amount: 450 });
});

test('danger ahead: chance and cost of the next throw', () => {
  const s = table('hard');
  s.players[0].position = 0;
  own(s, [6, 8, 9], 'b1', 5);
  const d = dangerAhead(s, 'b0');
  assert.equal(d.worst!.tileId, 9);
  assert.equal(d.worst!.rent, 6000);
  assert.ok(Math.abs(d.chance - (5 + 5 + 4) / 36) < 1e-9);
  s.players[0].inJail = true; // only a double leaves the jail
  assert.ok(Math.abs(dangerAhead(s, 'b0').chance - 2 / 36) < 1e-9);
});

test('bots cannot peek: the card order does not change their decisions', () => {
  let s = table('hard', 4, { fastStart: true });
  for (let i = 0; i < 400 && s.phase !== 'game_over'; i++) {
    const a = chooseBotAction(s)!;
    const other = structuredClone(s);
    other.chanceDeckOrder = [...(s.chanceDeckOrder ?? [])].reverse();
    other.treasuryDeckOrder = undefined;
    assert.deepEqual(chooseBotAction(other), a);
    s = applyBotAction(s, a);
  }
});

test('whole matches end, keep the bank limits and nobody goes below zero', () => {
  for (const botLevel of ['easy', 'normal', 'hard'] as const) {
    for (let g = 0; g < 8; g++) {
      let s = table(botLevel, 2 + (g % 3), { classicRules: g % 2 === 0, maxRounds: 30, fastStart: g % 4 === 0 });
      let steps = 0;
      let same = 0;
      while (s.phase !== 'game_over') {
        const a = chooseBotAction(s);
        assert.ok(a, `${botLevel}: somebody must act in ${s.phase}`);
        const next = applyBotAction(s, a!);
        same = next === s ? same + 1 : 0;
        assert.ok(same < 2, `${botLevel}: repeats ${JSON.stringify(a)}`);
        s = next;
        const used = countBuildingsInUse(s);
        assert.ok(used.houses <= BANK_HOUSES && used.hotels <= BANK_HOTELS);
        if (s.phase !== 'awaiting_debt') assert.ok(s.players.every((p) => p.money >= 0));
        assert.ok(++steps < 5000, 'no endless match');
      }
    }
  }
});

test('the levels are in the right order: hard beats normal beats easy', () => {
  // Fixed dice, so the test does not flake; the margin over many seeds is far larger
  const random = Math.random;
  let seed = 20260101;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    const wins: Record<string, number> = { hard: 0, normal: 0, easy: 0 };
    const line: BotLevel[] = ['hard', 'normal', 'easy'];
    for (let g = 0; g < 90; g++) {
      const seat = (i: number) => line[(i + g) % 3];
      let s = table('normal', 3);
      while (s.phase !== 'game_over' && s.turnNumber < 200) {
        const actor =
          s.pendingTrade?.toPlayerId ??
          (s.phase === 'awaiting_auction' ? s.auction!.activeBidderIds[s.auction!.turnBidderIndex] : s.players[s.currentPlayerIndex].id);
        s.botLevel = seat(Number(actor.slice(1)));
        s = applyBotAction(s, chooseBotAction(s)!);
      }
      if (s.winnerId) wins[seat(Number(s.winnerId.slice(1)))] += 1;
    }
    assert.ok(wins.hard > wins.normal && wins.normal > wins.easy, JSON.stringify(wins));
  } finally {
    Math.random = random;
  }
});

test('bots trade with each other only to complete a colour', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) {
    for (let m = 0; m < 12; m++) {
      let s = table(level, 4, { classicRules: false, maxRounds: 30, fastStart: m % 2 === 0 });
      const streets = getBoardTiles('world').filter((t) => t.group);
      // pledged streets count too: they will be redeemed
      const whole = (x: MonopolyGameState) =>
        streets
          .filter((t) => x.ownership[t.id] && streets.every((o) => o.group !== t.group || x.ownership[o.id]?.ownerId === x.ownership[t.id]!.ownerId))
          .map((t) => `${t.id}:${x.ownership[t.id]!.ownerId}`);
      for (let i = 0; i < 4000 && s.phase !== 'game_over'; i++) {
        const action = chooseBotAction(s);
        if (!action) break;
        const next = applyBotAction(s, action);
        if (action.type === 'trade_accept' && next.ownership !== s.ownership && Object.keys(next.ownership).some((id) => next.ownership[+id]!.ownerId !== s.ownership[+id]?.ownerId)) {
          const before = new Set(whole(s));
          assert.ok(whole(next).some((w) => !before.has(w)), `${level}: a deal that closes nothing`);
        }
        s = next;
      }
    }
  }
});
