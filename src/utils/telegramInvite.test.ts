import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDirectInviteUrl,
  buildTelegramShareUrl,
  extractInviteRoomCode,
  parseRoomInviteCode,
} from './telegram';

describe('Telegram Room Invite Deep-Link Parsing & Building', () => {
  it('parses room codes with and without room_ prefix case-insensitively', () => {
    assert.equal(parseRoomInviteCode('room_N7X4KP'), 'N7X4KP');
    assert.equal(parseRoomInviteCode('ROOM_ab12cd'), 'AB12CD');
    assert.equal(parseRoomInviteCode('  x9k2m4  '), 'X9K2M4');
    assert.equal(parseRoomInviteCode(''), null);
    assert.equal(parseRoomInviteCode('room_'), null);
    assert.equal(parseRoomInviteCode('invalid code!'), null);
  });

  it('extracts invite room code from Telegram start_param, query params, and hash params', () => {
    assert.equal(
      extractInviteRoomCode({ startParam: 'room_K9P4MX', search: '', hash: '' }),
      'K9P4MX'
    );
    assert.equal(
      extractInviteRoomCode({
        startParam: null,
        search: '?startapp=room_Q2W8ER',
        hash: '',
      }),
      'Q2W8ER'
    );
    assert.equal(
      extractInviteRoomCode({
        startParam: null,
        search: '?tgWebAppStartParam=room_Z7C5VB',
        hash: '',
      }),
      'Z7C5VB'
    );
    assert.equal(
      extractInviteRoomCode({
        startParam: null,
        search: '?room=M4N6B8',
        hash: '',
      }),
      'M4N6B8'
    );
    assert.equal(
      extractInviteRoomCode({
        startParam: null,
        search: '',
        hash: '#tgWebAppStartParam=room_H3J5K7&tgWebAppVersion=7.0',
      }),
      'H3J5K7'
    );
  });

  it('builds true Telegram Mini App deep link when botUsername is configured', () => {
    const url = buildDirectInviteUrl('room_n7x4kp', '@Testmonopolyfortwojokerbot');
    assert.equal(url, 'https://t.me/Testmonopolyfortwojokerbot?startapp=room_N7X4KP');
  });

  it('defaults to Telegram Mini App deep link when botUsername is null, and supports explicit web fallback', () => {
    const defaultTgUrl = buildDirectInviteUrl('N7X4KP', null, 'https://1-2j89.onrender.com/');
    assert.equal(defaultTgUrl, 'https://t.me/Testmonopolyfortwojokerbot?startapp=room_N7X4KP');

    const explicitWebFallback = buildDirectInviteUrl('N7X4KP', '', 'https://1-2j89.onrender.com/');
    assert.equal(explicitWebFallback, 'https://1-2j89.onrender.com/?startapp=room_N7X4KP');
  });

  it('embeds direct Telegram Mini App deep link inside t.me/share/url payload', () => {
    const shareUrl = buildTelegramShareUrl('N7X4KP', 'Testmonopolyfortwojokerbot');
    assert.ok(shareUrl.startsWith('https://t.me/share/url?'));
    const parsed = new URL(shareUrl);
    assert.equal(
      parsed.searchParams.get('url'),
      'https://t.me/Testmonopolyfortwojokerbot?startapp=room_N7X4KP'
    );
    assert.ok((parsed.searchParams.get('text') || '').includes('#N7X4KP'));
  });
});
