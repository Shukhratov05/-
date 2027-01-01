import React, { useEffect, useState } from 'react';
import { imageUrl } from '../game/boardSkins';
import { PLAYER_COLORS } from '../game/monopolyEngine';
import { GAME_NAME } from '../game/themes';

/** Name of the game, set in the face of the current style. */
export function GameLogo({ className = '' }: { className?: string }) {
  return (
    <div className={className}>
      <h1 className="game-logo-word">{GAME_NAME}</h1>
      <p className="game-logo-tag">Настольная игра у вас в кармане</p>
    </div>
  );
}

const TOKEN_IDS = [
  'token_crystal',
  'token_tophat',
  'token_classic_car',
  'token_chess_knight',
  'token_wolf',
  'token_drone',
  'token_yacht',
  'token_rocket',
  'token_crown',
  'token_katana_helm',
  'token_dragon',
  'token_phoenix',
];

/** Photo of a figurine (made from the 3D model): one per seat colour, the last with a brass ring. */
/** File of a figure's photo on its stand in the seat's colour (see imageUrl). */
export function tokenPhotoFile(tokenId: string, color?: string): string {
  const id = TOKEN_IDS.includes(tokenId) ? tokenId : 'token_crystal';
  const seat = color ? PLAYER_COLORS.indexOf(color) : -1;
  return `tokens/${id}_${seat < 0 ? PLAYER_COLORS.length : seat}`;
}
const tokenPhoto = (tokenId: string, color?: string) => imageUrl(tokenPhotoFile(tokenId, color));

/** A figurine standing on the board; the box around it only marks the spot. */
export function TokenFigure({ tokenId, color, height }: { tokenId: string; color?: string; height: number }) {
  return (
    <img
      src={tokenPhoto(tokenId, color)}
      alt=""
      draggable={false}
      className="token-figure absolute left-1/2 max-w-none"
      style={{ height, width: (height * 5) / 6, bottom: -height * 0.08, transform: 'translateX(-50%)' }}
    />
  );
}

/** Round badge with the player's figurine, for lists and chips. */
export function TokenSprite({ tokenId, color, size = 28 }: { tokenId: string; color?: string; size?: number }) {
  const ring = Math.max(1.5, size * 0.075);
  return (
    <span
      className="token-badge relative inline-block shrink-0 rounded-full overflow-hidden"
      style={{ width: size, height: size, backgroundColor: color ?? '#C9A056' }}
      aria-hidden="true"
    >
      <span className="token-badge-ground absolute rounded-full overflow-hidden" style={{ inset: ring }}>
        <img
          src={tokenPhoto(tokenId, color)}
          alt=""
          draggable={false}
          className="absolute left-1/2 max-w-none"
          style={{ height: size * 1.2, width: size, bottom: -size * 0.3, transform: 'translateX(-50%)' }}
        />
      </span>
    </span>
  );
}

const FRAME_IDS = ['basic', 'cyber', 'comet', 'sakura_blade', 'steampunk_gear', 'gold_aura', 'dragon_seal', 'obsidian_flame', 'emerald_tycoon', 'frost_crown'];

/** Picture of a frame: a real object, seen from the front, with a round hole in the middle. */
function framePicture(frameId: string): string {
  const id = frameId.replace('frame_', '');
  return `/src/assets/frames/${FRAME_IDS.includes(id) ? id : 'basic'}.webp`;
}

/** A player's photo (or figurine) in the frame bought in the shop. */
export function AvatarWithFrame({
  name,
  avatarUrl,
  frameId = 'frame_basic',
  tokenId = 'token_crystal',
  color,
  size = 'md',
}: {
  name: string;
  avatarUrl?: string;
  frameId?: string;
  tokenId?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const [photoError, setPhotoError] = useState(false);

  useEffect(() => {
    setPhotoError(false);
  }, [avatarUrl]);

  const px = { sm: 42, md: 52, lg: 66, xl: 92 }[size];
  // a little larger than the hole of the frame, so that no gap shows between them
  const inner = Math.round(px * 0.66);

  return (
    <div className="relative shrink-0 inline-flex items-center justify-center select-none" style={{ width: px, height: px }} title={name}>
      {avatarUrl && !photoError ? (
        <img
          src={avatarUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setPhotoError(true)}
          style={{ width: inner, height: inner }}
          className="rounded-full object-cover bg-slate-900"
        />
      ) : (
        <TokenSprite tokenId={tokenId} color={color} size={inner} />
      )}
      {/* crowns, horns and crystals reach a little over the box */}
      <img src={framePicture(frameId)} alt="" draggable={false} className="avatar-frame absolute max-w-none pointer-events-none" style={{ width: '116%', height: '116%', inset: '-8%' }} />
    </div>
  );
}

const STICKER_IDS = ['stonks', 'gg', 'deal', 'jackpot', 'jail', 'bankrupt', 'fire_streak', 'mind_blown', 'diamond_hands', 'tycoon', 'crown_win', 'frost_king'];

/** A chat sticker; `lively` ones bounce in and keep swaying, for the large ones over the board. */
export function ChatEmojiSticker({ emojiId, size = 48, lively = false }: { emojiId: string; size?: number; lively?: boolean }) {
  const id = emojiId.replace('emoji_', '');
  return (
    <img
      src={`/src/assets/stickers/${STICKER_IDS.includes(id) ? id : 'stonks'}.webp`}
      alt=""
      width={size}
      height={size}
      draggable={false}
      className={`inline-block max-w-none select-none ${lively ? 'sticker-lively' : ''}`}
    />
  );
}
