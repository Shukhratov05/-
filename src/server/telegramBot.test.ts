import test from 'node:test';
import assert from 'node:assert/strict';
import {
  handleBotCommand,
  isPrivateAiStudioDevUrl,
  isTelegramWebAppUrl,
  pickPublicMiniAppUrl,
  resolveMiniAppUrl,
  sanitizeRoomCode,
} from './telegramBot.ts';
import { createDefaultProfile } from '../game/economyEngine.ts';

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

test('bot commands /start, /start room_CODE, /profile, /top, and /room return expected Russian replies and Mini App actions', () => {
  const profile = createDefaultProfile('u_bot', 'ТестИгрок', 'test_player');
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
    createQuickRoomCode: () => 'XYZ789',
  };

  const startReply = handleBotCommand('/start', ctx);
  assert.ok(startReply.text.includes('Добро пожаловать'));
  assert.equal(startReply.buttons[0].action, 'open_mini_app');
  assert.equal(startReply.buttons[0].url, 'https://demo.example.com');

  const inviteReply = handleBotCommand('/start room_ABC123', ctx);
  assert.ok(inviteReply.text.includes('#ABC123'));
  assert.equal(inviteReply.buttons[0].url, 'https://demo.example.com/?startapp=room_ABC123');

  const profileReply = handleBotCommand('/profile', ctx);
  assert.ok(profileReply.text.includes('Императорская Династия'));
  assert.ok(profileReply.text.includes('1'));

  const topReply = handleBotCommand('/top', ctx);
  assert.ok(topReply.text.includes('Артём Неон'));

  const roomReply = handleBotCommand('/room', ctx);
  assert.ok(roomReply.text.includes('XYZ789'));
});
