import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTelegramInlineKeyboard,
  buildTurnPushNotification,
  escapeHtml,
  formatCoins,
  handleBotCommand,
  isPrivateAiStudioDevUrl,
  isTelegramWebAppUrl,
  pickPublicMiniAppUrl,
  resolveMiniAppUrl,
  sanitizeRoomCode,
} from './telegramBot.ts';
import { claimDailyReward, createDefaultProfile } from '../game/economyEngine.ts';

test('resolveMiniAppUrl preserves https URL, appends safe room deep-link, and rejects unsafe or private Google-auth dev URLs', () => {
  assert.equal(
    resolveMiniAppUrl('https://example.com/app/'),
    'https://example.com/app'
  );
  assert.equal(
    resolveMiniAppUrl('https://example.com', 'ab12cd'),
    'https://example.com/?startapp=room_AB12CD'
  );
  assert.equal(
    resolveMiniAppUrl('https://example.com', undefined, { tab: 'shop' }),
    'https://example.com/?tab=shop'
  );
  assert.equal(
    resolveMiniAppUrl('javascript:alert(1)'),
    'http://localhost:3000'
  );
  assert.equal(sanitizeRoomCode('../evil'), null);
  assert.equal(isTelegramWebAppUrl('https://example.com'), true);
  assert.equal(isTelegramWebAppUrl('http://localhost:3000'), false);
  assert.equal(
    isPrivateAiStudioDevUrl('https://ais-dev-abc123.asia-northeast1.run.app'),
    true
  );
  assert.equal(
    isTelegramWebAppUrl('https://ais-dev-abc123.asia-northeast1.run.app'),
    false
  );
  assert.equal(
    pickPublicMiniAppUrl([
      'https://ais-dev-abc123.asia-northeast1.run.app',
      'https://my-monopoly.onrender.com',
    ]),
    'https://my-monopoly.onrender.com'
  );
  assert.equal(
    pickPublicMiniAppUrl(['https://ais-dev-abc123.asia-northeast1.run.app'], 3000),
    'http://localhost:3000'
  );
});

test('bot commands format rich HTML safely, show accurate balance, support Russian aliases, /daily, and active rooms', () => {
  const profile = createDefaultProfile('tg_100', 'Elyor <Pro> & Co', 'elyor_pro', '100');
  const leaderboard = [
    {
      userId: 'seed_1',
      displayName: 'Артём Неон',
      username: 'artem_neon',
      frameId: 'frame_gold_aura',
      tokenId: 'token_crown',
      rankedPoints: 1840,
      friendsWins: 14,
      friendsGames: 19,
      sharedBotGames: 48,
    },
  ];
  const ctx = {
    profile,
    leaderboard,
    miniAppUrl: 'https://demo.example.com',
    botUsername: 'Testmonopolyfortwojokerbot',
    createQuickRoomCode: () => 'XYZ789',
    claimDaily: (p: typeof profile) => claimDailyReward(p, '2026-12-01'),
  };

  assert.equal(formatCoins(1200), '1 200');
  assert.equal(escapeHtml('<b>A & B</b>'), '&lt;b&gt;A &amp; B&lt;/b&gt;');

  const startReply = handleBotCommand('/start', ctx);
  assert.ok(startReply.htmlText.includes('<b>3D МОНОПОЛИЯ'));
  assert.ok(startReply.htmlText.includes('Elyor &lt;Pro&gt; &amp; Co'));
  assert.ok(startReply.htmlText.includes('<code>1 200</code> коинов'));
  assert.ok(!startReply.text.includes('<b>'), 'plain text strips HTML tags');
  assert.equal(startReply.buttons[0].action, 'open_mini_app');
  assert.equal(startReply.buttons[0].url, 'https://demo.example.com');

  // Plain Russian alias "старт" works identically to /start
  const ruStart = handleBotCommand('старт', ctx);
  assert.ok(ruStart.htmlText.includes('<code>1 200</code> коинов'));

  // Active room appears prominently on /start with quick rejoin button
  const activeStart = handleBotCommand('/start', {
    ...ctx,
    activeRoom: {
      code: 'LIVE99',
      name: 'Стол друзей',
      editionId: 'world',
      status: 'playing',
      playersCount: 3,
      turnNumber: 7,
      isMyTurn: true,
    },
  });
  assert.ok(activeStart.htmlText.includes('#LIVE99'));
  assert.ok(activeStart.htmlText.includes('Ваш ход!'));
  assert.equal(
    activeStart.buttons[0].url,
    'https://demo.example.com/?startapp=room_LIVE99'
  );

  // /daily awards Day 1 reward (+120 coins) and updates shown balance to 1 320
  const dailyReply = handleBotCommand('/daily', ctx);
  assert.ok(dailyReply.htmlText.includes('+120'));
  assert.ok(dailyReply.htmlText.includes('1 320'));

  const inviteReply = handleBotCommand('/start room_ABC123', ctx);
  assert.ok(inviteReply.htmlText.includes('#ABC123'));
  assert.equal(inviteReply.buttons[0].url, 'https://demo.example.com/?startapp=room_ABC123');

  const profileReply = handleBotCommand('/profile', ctx);
  assert.ok(profileReply.htmlText.includes('Императорская Династия'));
  assert.ok(profileReply.htmlText.includes('1 200'));

  const topReply = handleBotCommand('/top', ctx);
  assert.ok(topReply.htmlText.includes('Артём Неон'));
  assert.ok(topReply.htmlText.includes('🥇'));

  const roomReply = handleBotCommand('/room', ctx);
  assert.ok(roomReply.htmlText.includes('<code>XYZ789</code>'));
  assert.ok(
    roomReply.htmlText.includes('t.me/Testmonopolyfortwojokerbot?startapp=room_XYZ789')
  );
  assert.ok(roomReply.buttons.some((b) => b.action === 'share_room'));
});

test('buildTelegramInlineKeyboard builds multi-row private WebApp + callback_data buttons and group-safe URL buttons', () => {
  const profile = createDefaultProfile('tg_100', 'Elyor', 'elyor', '100');
  const startReply = handleBotCommand('/start', {
    profile,
    leaderboard: [],
    miniAppUrl: 'https://1-2j89.onrender.com',
    botUsername: 'Testmonopolyfortwojokerbot',
  });

  const privateKb = buildTelegramInlineKeyboard(startReply.buttons, {
    isGroupChat: false,
    botUsername: 'Testmonopolyfortwojokerbot',
  });
  // Row 0: full-width WebApp CTA; Row 1: 2 callback buttons; Row 2: 2 callback buttons; Row 3: Shop WebApp
  assert.equal(privateKb.length, 4);
  assert.equal(privateKb[0].length, 1);
  assert.deepEqual(privateKb[0][0].web_app, { url: 'https://1-2j89.onrender.com' });
  assert.equal(privateKb[1].length, 2);
  assert.equal(privateKb[1][0].callback_data, '/room');
  assert.equal(privateKb[1][1].callback_data, '/daily');
  assert.deepEqual(privateKb[3][0].web_app, {
    url: 'https://1-2j89.onrender.com/?tab=shop',
  });

  const groupKb = buildTelegramInlineKeyboard(startReply.buttons, {
    isGroupChat: true,
    botUsername: 'Testmonopolyfortwojokerbot',
  });
  assert.equal(groupKb[0][0].web_app, undefined);
  assert.equal(
    groupKb[0][0].url,
    'https://t.me/Testmonopolyfortwojokerbot?startapp'
  );
});

test('buildTurnPushNotification formats turn, auction, and trade alerts with direct room deep-link', () => {
  const turnPush = buildTurnPushNotification({
    displayName: 'Илья',
    kind: 'turn',
    roomCode: 'AB12CD',
    roomName: 'Стол друзей',
    turnNumber: 9,
    timerSec: 60,
    miniAppUrl: 'https://1-2j89.onrender.com',
    botUsername: 'Testmonopolyfortwojokerbot',
  });
  assert.ok(turnPush.htmlText.includes('ВАШ ХОД'));
  assert.ok(turnPush.htmlText.includes('#AB12CD'));
  assert.ok(turnPush.htmlText.includes('60 сек.'));
  assert.equal(
    turnPush.buttons[0].url,
    'https://1-2j89.onrender.com/?startapp=room_AB12CD'
  );

  const tradePush = buildTurnPushNotification({
    displayName: 'Алексей',
    kind: 'trade',
    roomCode: 'AB12CD',
    roomName: 'Стол друзей',
    turnNumber: 9,
    miniAppUrl: 'https://1-2j89.onrender.com',
  });
  assert.ok(tradePush.htmlText.includes('ПРЕДЛОЖЕНИЕ ОБМЕНА'));
  assert.ok(tradePush.htmlText.includes('Алексей'));
});

