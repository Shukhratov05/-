import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_SKINS, imageUrl } from './boardSkins';
import { diceSheet, getDiceSkin } from './diceSkins';
import { TABLE_SCENES } from './tableScenes';
import {
  applySharedBotMatchReward,
  claimAchievement,
  claimDailyReward,
  claimSeasonalMilestone,
  createDefaultProfile,
  equipShopItem,
  grantHouseStyle,
  HOUSE_STYLE,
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
    const eqRes = equipShopItem(buyRes.profile, 'dice_ivory');
    assert.equal(eqRes.ok, true);
    if (eqRes.ok) {
      assert.equal(eqRes.profile.equipped.dice, 'dice_ivory');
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

  assert.equal(boards.length, 9);
  assert.equal(tokens.length, 12);
  assert.equal(dice.length, 10);
  assert.equal(frames.length, 10);
  assert.equal(backgrounds.length, 9);
  assert.equal(emojis.length, 12);

  for (const b of boards) {
    assert.ok(BOARD_SKINS[b.id], `Board ${b.id} must have its look`);
    assert.ok(fs.existsSync(`.${b.previewImage}`), `Board ${b.id} must have its picture`);
  }

  for (const d of dice) {
    assert.equal(getDiceSkin(d.id).id, d.id, `Dice ${d.id} must have their look`);
    for (const sheet of ['f', 'c', 'n', 'm'] as const) assert.ok(fs.existsSync(`.${imageUrl(diceSheet(getDiceSkin(d.id), sheet))}`), `${d.id}, ${sheet}`);
  }
  for (const f of frames) assert.ok(fs.existsSync(`src/assets/frames/${f.id.replace('frame_', '')}.webp`), f.id);
  for (const e of emojis) assert.ok(fs.existsSync(`src/assets/stickers/${e.id.replace('emoji_', '')}.webp`), e.id);
  for (const b of backgrounds) {
    assert.ok(TABLE_SCENES[b.id], `Background ${b.id} must have its place`);
    assert.ok(fs.existsSync(`.${b.previewImage}`), `Background ${b.id} must have its picture`);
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

test('shop offers 7 global UI design themes and supports buying and equipping them', async () => {
  const { SHOP_ITEMS } = await import('./catalog');
  const { UI_THEME_LIST } = await import('./themes');
  const themeItems = SHOP_ITEMS.filter((i) => i.category === 'theme');
  assert.equal(themeItems.length, 7);
  assert.equal(UI_THEME_LIST.length, 7);

  for (const t of themeItems) {
    assert.ok(t.previewImage, `Theme ${t.id} must have previewImage`);
  }

  let profile = createDefaultProfile('u7', 'СтильТест', 'styletest');
  assert.equal(profile.equipped.theme, 'theme_kvartal');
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

test('new players start in the house style, and all of it is free', async () => {
  const { getShopItemById } = await import('./catalog');
  const profile = createDefaultProfile('u8', 'Новичок', 'newbie');
  for (const [slot, id] of Object.entries(HOUSE_STYLE)) {
    assert.equal(profile.equipped[slot as keyof typeof HOUSE_STYLE], id);
  }
  for (const id of profile.ownedItems) {
    assert.equal(getShopItemById(id)?.price, 0, `${id} is given for free, so it must cost nothing`);
  }
});

test('an old profile gets the house style once and keeps everything it had', () => {
  const profile = createDefaultProfile('u9', 'Старый игрок', 'old');
  profile.ownedItems = ['theme_cyberpunk', 'board_neon_city', 'token_wolf', 'dice_gold', 'frame_comet', 'bg_obsidian'];
  profile.equipped = {
    theme: 'theme_cyberpunk',
    board: 'board_neon_city',
    token: 'token_wolf',
    dice: 'dice_gold',
    frame: 'frame_comet',
    background: 'bg_obsidian',
  };

  assert.equal(grantHouseStyle(profile), true);
  assert.equal(profile.equipped.theme, 'theme_kvartal');
  assert.equal(profile.equipped.board, 'board_kvartal');
  assert.equal(profile.equipped.token, 'token_wolf', 'the figurine is the player\'s own choice');
  assert.equal(profile.equipped.frame, 'frame_comet');
  for (const id of ['theme_cyberpunk', 'board_neon_city', 'dice_gold', 'bg_obsidian', ...Object.values(HOUSE_STYLE)]) {
    assert.ok(profile.ownedItems.includes(id), `${id} stays in the collection`);
  }

  // The player goes back to neon: the next start of the server must not undo it
  profile.equipped.theme = 'theme_cyberpunk';
  assert.equal(grantHouseStyle(profile), false);
  assert.equal(profile.equipped.theme, 'theme_cyberpunk');
});

test('every figurine has a photo for each seat colour and a neutral one', async () => {
  const { SHOP_ITEMS } = await import('./catalog');
  const { PLAYER_COLORS } = await import('./monopolyEngine');
  for (const item of SHOP_ITEMS.filter((i) => i.category === 'token')) {
    for (let seat = 0; seat <= PLAYER_COLORS.length; seat++) {
      assert.ok(fs.existsSync(`src/assets/tokens/${item.id}_${seat}.webp`), `${item.id}, seat ${seat}`);
    }
  }
});
