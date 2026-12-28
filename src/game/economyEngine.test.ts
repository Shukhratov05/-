import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySharedBotMatchReward,
  claimAchievement,
  claimDailyReward,
  claimSeasonalMilestone,
  createDefaultProfile,
  equipShopItem,
  purchaseShopItem,
} from './economyEngine';

test('shop purchase deducts coins, prevents duplicates, and auto-equips', () => {
  const profile = createDefaultProfile('u1', 'Алексей', 'alex');
  const startCoins = profile.coins;

  const buyRes = purchaseShopItem(profile, 'dice_gold', 'coins');
  assert.equal(buyRes.ok, true);
  if (buyRes.ok) {
    assert.equal(buyRes.profile.coins, startCoins - 650);
    assert.equal(buyRes.profile.equipped.dice, 'dice_gold');
    assert.ok(buyRes.profile.ownedItems.includes('dice_gold'));

    // Duplicate purchase rejected
    const dupRes = purchaseShopItem(buyRes.profile, 'dice_gold', 'coins');
    assert.equal(dupRes.ok, false);

    // Can re-equip default dice
    const eqRes = equipShopItem(buyRes.profile, 'dice_plasma');
    assert.equal(eqRes.ok, true);
    if (eqRes.ok) {
      assert.equal(eqRes.profile.equipped.dice, 'dice_plasma');
    }
  }
});

test('shop rejects purchase when insufficient coins or seasonal points', () => {
  const profile = createDefaultProfile('u2', 'Мария', 'maria');
  profile.coins = 100;
  const res = purchaseShopItem(profile, 'board_gold_syndicate', 'coins');
  assert.equal(res.ok, false);

  profile.seasonalPoints = 10;
  const sRes = purchaseShopItem(profile, 'board_arctic_neon', 'seasonal');
  assert.equal(sRes.ok, false);
});

test('daily rewards increment streak and block double claim on same day', () => {
  const profile = createDefaultProfile('u3', 'Дмитрий', 'dima');
  const day1 = claimDailyReward(profile, '2026-11-27');
  assert.equal(day1.ok, true);
  if (day1.ok) {
    assert.equal(day1.dayClaimed, 1);
    assert.equal(day1.profile.dailyStreak, 1);
    assert.equal(day1.profile.coins, profile.coins + day1.coinsAwarded);

    const sameDay = claimDailyReward(day1.profile, '2026-11-27');
    assert.equal(sameDay.ok, false);

    const day2 = claimDailyReward(day1.profile, '2026-11-28');
    assert.equal(day2.ok, true);
    if (day2.ok) {
      assert.equal(day2.dayClaimed, 2);
      assert.equal(day2.profile.dailyStreak, 2);
    }
  }
});

test('achievements and seasonal milestones reward coins once when unlocked', () => {
  let profile = createDefaultProfile('u4', 'Елена', 'elena');
  // Not yet unlocked
  assert.equal(claimAchievement(profile, 'ach_first_property').ok, false);

  profile.stats.propertiesBought = 1;
  const achRes = claimAchievement(profile, 'ach_first_property');
  assert.equal(achRes.ok, true);
  if (achRes.ok) {
    assert.equal(achRes.coinsAwarded, 150);
    // Double claim blocked
    assert.equal(claimAchievement(achRes.profile, 'ach_first_property').ok, false);
    profile = achRes.profile;
  }

  // Seasonal milestone s1_m1 requires 60 points (default profile starts with 75)
  const msRes = claimSeasonalMilestone(profile, 's1_m1');
  assert.equal(msRes.ok, true);
  if (msRes.ok) {
    assert.equal(msRes.coinsAwarded, 200);
    assert.equal(claimSeasonalMilestone(msRes.profile, 's1_m1').ok, false);
  }
});

test('shared bot rewards add coins across Mafia/Crocodile/Durak and enforce friends-only ranked points', () => {
  const profile = createDefaultProfile('u5', 'Игорь', 'igor');

  // Bot game gives coins but 0 ranked points
  const botMatch = applySharedBotMatchReward(profile, 'monopoly', true, 'bots');
  assert.ok(botMatch.coinsAdded > 0);
  assert.equal(botMatch.rankedAdded, 0);
  assert.equal(botMatch.profile.rankedPoints, 0);

  // Mafia game with friends gives coins AND ranked points
  const mafiaFriends = applySharedBotMatchReward(
    botMatch.profile,
    'mafia',
    true,
    'friends'
  );
  assert.ok(mafiaFriends.coinsAdded > 0);
  assert.ok(mafiaFriends.rankedAdded > 0);
  assert.equal(mafiaFriends.profile.sharedBotStats.mafia.wins, 2);
});

test('shop offers expanded 3D boards, smooth tokens, 3D dice, ornate frames, 3D backgrounds, and stickers', async () => {
  const { SHOP_ITEMS } = await import('./catalog');
  const boards = SHOP_ITEMS.filter((i) => i.category === 'board');
  const tokens = SHOP_ITEMS.filter((i) => i.category === 'token');
  const dice = SHOP_ITEMS.filter((i) => i.category === 'dice');
  const frames = SHOP_ITEMS.filter((i) => i.category === 'frame');
  const backgrounds = SHOP_ITEMS.filter((i) => i.category === 'background');
  const emojis = SHOP_ITEMS.filter((i) => i.category === 'emoji');

  assert.equal(boards.length, 8);
  assert.equal(tokens.length, 12);
  assert.equal(dice.length, 9);
  assert.equal(frames.length, 10);
  assert.equal(backgrounds.length, 8);
  assert.equal(emojis.length, 12);

  for (const b of boards) {
    assert.ok(b.board3D?.sculpture, `Board ${b.id} must have 3D sculpture metadata`);
  }

  let profile = createDefaultProfile('u6', 'Тест3D', 'test3d');
  profile.coins = 20000;

  const boughtBoard = purchaseShopItem(profile, 'board_emerald_classic', 'coins');
  assert.equal(boughtBoard.ok, true);
  if (boughtBoard.ok) {
    assert.equal(boughtBoard.profile.equipped.board, 'board_emerald_classic');
    profile = boughtBoard.profile;
  }

  const boughtDragon = purchaseShopItem(profile, 'token_dragon', 'coins');
  assert.equal(boughtDragon.ok, true);
  if (boughtDragon.ok) {
    assert.equal(boughtDragon.profile.equipped.token, 'token_dragon');
    profile = boughtDragon.profile;
  }

  const boughtDice = purchaseShopItem(profile, 'dice_imperial_jade', 'coins');
  assert.equal(boughtDice.ok, true);
  if (boughtDice.ok) {
    assert.equal(boughtDice.profile.equipped.dice, 'dice_imperial_jade');
    profile = boughtDice.profile;
  }

  const boughtFrame = purchaseShopItem(profile, 'frame_dragon_seal', 'coins');
  assert.equal(boughtFrame.ok, true);
  if (boughtFrame.ok) {
    assert.equal(boughtFrame.profile.equipped.frame, 'frame_dragon_seal');
    profile = boughtFrame.profile;
  }

  const boughtBg = purchaseShopItem(profile, 'bg_magma_forge', 'coins');
  assert.equal(boughtBg.ok, true);
  if (boughtBg.ok) {
    assert.equal(boughtBg.profile.equipped.background, 'bg_magma_forge');
    profile = boughtBg.profile;
  }

  const boughtSticker = purchaseShopItem(profile, 'emoji_crown_win', 'coins');
  assert.equal(boughtSticker.ok, true);
  if (boughtSticker.ok) {
    assert.ok(boughtSticker.profile.ownedItems.includes('emoji_crown_win'));
  }
});

test('shop offers 6 global UI design themes and supports buying and equipping them', async () => {
  const { SHOP_ITEMS } = await import('./catalog');
  const { UI_THEME_LIST } = await import('./themes');
  const themeItems = SHOP_ITEMS.filter((i) => i.category === 'theme');
  assert.equal(themeItems.length, 6);
  assert.equal(UI_THEME_LIST.length, 6);

  for (const t of themeItems) {
    assert.ok(t.previewImage, `Theme ${t.id} must have previewImage`);
  }

  let profile = createDefaultProfile('u7', 'СтильТест', 'styletest');
  assert.equal(profile.equipped.theme, 'theme_cyberpunk');
  assert.ok(profile.ownedItems.includes('theme_dynasty'));

  const buyAnime = purchaseShopItem(profile, 'theme_anime', 'coins');
  assert.equal(buyAnime.ok, true);
  if (buyAnime.ok) {
    assert.equal(buyAnime.profile.equipped.theme, 'theme_anime');
    assert.ok(buyAnime.profile.ownedItems.includes('theme_anime'));

    const switchBack = equipShopItem(buyAnime.profile, 'theme_dynasty');
    assert.equal(switchBack.ok, true);
    if (switchBack.ok) {
      assert.equal(switchBack.profile.equipped.theme, 'theme_dynasty');
    }
  }
});
