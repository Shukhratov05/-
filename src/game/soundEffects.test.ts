import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHouse,
  buyCurrentProperty,
  chooseBotAction,
  createInitialGameState,
  declineCurrentProperty,
  endTurn,
  passAuction,
  payJailBail,
  placeAuctionBid,
  rollDiceAndMove,
  toggleMortgage,
} from './monopolyEngine';
import { resolveSoundCueForGameEvent, soundFX } from '../utils/sound';

const baseEquipped = {
  board: 'board_neon_city',
  token: 'token_crystal',
  dice: 'dice_plasma',
  frame: 'frame_basic',
  background: 'bg_obsidian',
};

function makeGame() {
  return createInitialGameState(
    [
      { id: 'p1', name: 'Игрок 1', isBot: false, equipped: baseEquipped },
      { id: 'p2', name: 'Бот 1', isBot: true, equipped: baseEquipped },
      { id: 'p3', name: 'Бот 2', isBot: true, equipped: baseEquipped },
    ],
    'bots',
    'sfx_test_match'
  );
}

test('property purchase, monopoly completion, house/hotel build, and mortgage emit unique soundFX cues', () => {
  soundFX.setMuted(false);
  soundFX.clearRecentCues();

  let state = makeGame();
  // Land on tile 1 (brown group, 2 tiles: 1 and 3)
  state = rollDiceAndMove(state, [0, 1]);
  state = buyCurrentProperty(state);
  assert.equal(state.lastSoundEvent?.type, 'property_buy');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'buyProperty');

  // Buy tile 3 to complete brown monopoly -> monopoly_complete
  state.phase = 'awaiting_buy';
  state.pendingTileId = 3;
  state = buyCurrentProperty(state);
  assert.equal(state.lastSoundEvent?.type, 'monopoly_complete');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'monopolyComplete');

  // Build evenly 1..4 on both streets -> build_house; level 5 -> build_hotel
  state.players[0].money = 100000;
  for (let i = 1; i <= 4; i++) {
    for (const tileId of [1, 3]) {
      state = buildHouse(state, tileId, 'p1');
      assert.equal(state.ownership[tileId].houses, i);
      assert.equal(state.lastSoundEvent?.type, 'build_house');
      assert.equal(resolveSoundCueForGameEvent(state.lastSoundEvent!, 'p1'), 'buildHouse');
    }
  }
  state = buildHouse(state, 1, 'p1');
  assert.equal(state.lastSoundEvent?.type, 'build_hotel');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'buildHotel');

  // Mortgage and redeem tile 3 (cleared of houses for this check)
  state.ownership[3].houses = 0;
  state.ownership[1].houses = 0;
  state = toggleMortgage(state, 3, 'p1');
  assert.equal(state.lastSoundEvent?.type, 'mortgage');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'mortgageProperty');

  state = toggleMortgage(state, 3, 'p1');
  assert.equal(state.lastSoundEvent?.type, 'redeem');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'redeemProperty');
});

test('entering and exiting jail emit distinct jail_enter and jail_exit soundFX cues', () => {
  let state = makeGame();
  // Position 27 + 3 = 30 (Go To Jail corner)
  state.players[0].position = 27;
  state = rollDiceAndMove(state, [1, 2]);
  assert.equal(state.players[0].inJail, true);
  assert.equal(state.lastSoundEvent?.type, 'jail_enter');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'enterJail');

  // Exit via bail
  state.phase = 'awaiting_roll';
  state = payJailBail(state);
  assert.equal(state.players[0].inJail, false);
  assert.equal(state.lastSoundEvent?.type, 'jail_exit');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'exitJail');

  // Enter via triple double
  state.consecutiveDoubles = 2;
  state = rollDiceAndMove(state, [4, 4]);
  assert.equal(state.players[0].inJail, true);
  assert.equal(state.lastSoundEvent?.type, 'jail_enter');
  assert.equal(resolveSoundCueForGameEvent(state.lastSoundEvent!, 'p1'), 'enterJail');
});

test('income (passing Start, Bonus Zone, rent received vs rent paid, tax) emit unique soundFX cues', () => {
  // Passing Start onto neutral tile (tile 10 = Jail Just Visiting) -> income_salary
  let state = makeGame();
  state.players[0].position = 39;
  state = rollDiceAndMove(state, [5, 6]); // 39 + 11 = 50 -> pos 10 (just visiting)
  assert.equal(state.players[0].position, 10);
  assert.equal(state.lastSoundEvent?.type, 'income_salary');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'incomeGain');

  // Landing on Bonus Zone / Parking (tile 20) -> income_salary
  state.phase = 'awaiting_roll';
  state.players[0].position = 15;
  state = rollDiceAndMove(state, [2, 3]);
  assert.equal(state.players[0].position, 20);
  assert.equal(state.lastSoundEvent?.type, 'income_salary');
  assert.equal(resolveSoundCueForGameEvent(state.lastSoundEvent!, 'p1'), 'incomeGain');

  // Landing on Tax tile (tile 4) -> tax_paid
  state.phase = 'awaiting_roll';
  state.players[0].position = 1;
  state = rollDiceAndMove(state, [1, 2]);
  assert.equal(state.players[0].position, 4);
  assert.equal(state.lastSoundEvent?.type, 'tax_paid');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'taxPaid');

  // Opponent pays rent to p1 -> owner hears rentReceived, payer hears rentPaid
  state.ownership[6] = { ownerId: 'p1', houses: 0, mortgaged: false };
  state.currentPlayerIndex = 1;
  state.phase = 'awaiting_roll';
  state.players[1].position = 2;
  state = rollDiceAndMove(state, [1, 3]); // p2 lands on tile 6 owned by p1
  assert.equal(state.lastSoundEvent?.type, 'rent_received');
  assert.equal(resolveSoundCueForGameEvent(state.lastSoundEvent!, 'p1'), 'rentReceived');
  assert.equal(resolveSoundCueForGameEvent(state.lastSoundEvent!, 'p2'), 'rentPaid');
});

test('auction lifecycle emits auction_start, auction_bid, auction_pass, and auction_win soundFX cues', () => {
  let state = makeGame();
  // p1 lands on tile 3 (price 600) and sends it to auction
  state = rollDiceAndMove(state, [1, 2]);
  assert.equal(state.phase, 'awaiting_buy');

  state = declineCurrentProperty(state);
  assert.equal(state.phase, 'awaiting_auction');
  assert.ok(state.auction);
  assert.equal(state.lastSoundEvent?.type, 'auction_start');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'auctionStart');

  // Bot p2 bids first
  const botAction = chooseBotAction(state);
  assert.equal(botAction?.type, 'auction_bid');
  if (botAction?.type === 'auction_bid') {
    state = placeAuctionBid(state, botAction.playerId, botAction.amount);
  }
  assert.equal(state.lastSoundEvent?.type, 'auction_bid');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'auctionBid');

  // Bot p3 passes
  const p3Id = state.auction!.activeBidderIds[state.auction!.turnBidderIndex];
  state = passAuction(state, p3Id);
  assert.equal(state.lastSoundEvent?.type, 'auction_pass');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'auctionPass');

  // p1 outbids p2
  const bidForP1 = state.auction!.currentBid + 100;
  state = placeAuctionBid(state, 'p1', bidForP1);
  assert.equal(state.auction?.highestBidderId, 'p1');
  assert.equal(state.lastSoundEvent?.type, 'auction_bid');

  // p2 passes -> p1 wins the auction!
  const p1MoneyBefore = state.players[0].money;
  state = passAuction(state, 'p2');
  assert.equal(state.phase, 'awaiting_end_turn');
  assert.equal(state.auction, null);
  assert.equal(state.ownership[3]?.ownerId, 'p1');
  assert.equal(state.players[0].money, p1MoneyBefore - bidForP1);
  assert.equal(state.lastSoundEvent?.type, 'auction_win');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'auctionWin');

  // End turn emits turn_change
  state = endTurn(state);
  assert.equal(state.lastSoundEvent?.type, 'turn_change');
  assert.equal(soundFX.playGameEvent(state.lastSoundEvent!, 'p1'), 'turnChange');
});

test('soundFX respects mute flag cleanly', () => {
  soundFX.clearRecentCues();
  soundFX.setMuted(true);
  soundFX.buyProperty();
  soundFX.enterJail();
  soundFX.incomeGain();
  soundFX.auctionWin();
  assert.deepEqual(soundFX.getRecentCues(), []);
  soundFX.setMuted(false);
  soundFX.auctionWin();
  assert.deepEqual(soundFX.getRecentCues(), ['auctionWin']);
});
