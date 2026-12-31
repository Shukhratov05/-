import React, { useEffect, useState } from 'react';
import { PLAYER_COLORS } from '../game/monopolyEngine';
import { GAME_NAME } from '../game/themes';
import { Dice3DView } from './ShopToken3DPreview';
import { TelegramDiceCube } from './TelegramDiceCube';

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
function tokenPhoto(tokenId: string, color?: string): string {
  const id = TOKEN_IDS.includes(tokenId) ? tokenId : 'token_crystal';
  const seat = color ? PLAYER_COLORS.indexOf(color) : -1;
  return `/src/assets/tokens/${id}_${seat < 0 ? PLAYER_COLORS.length : seat}.webp`;
}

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

/**
 * True 3D beveled engraved die face rendered via shared WebGL snapshot renderer.
 */
export function NeonDiceFace({
  value,
  diceSkinId = 'dice_ivory',
  rolling = false,
  size = 54,
  telegram3D = false,
  rollSeq = 0,
  dieIndex = 0,
  canRoll = false,
}: {
  value: number;
  diceSkinId?: string;
  rolling?: boolean;
  size?: number;
  telegram3D?: boolean;
  rollSeq?: number;
  dieIndex?: 0 | 1;
  canRoll?: boolean;
}) {
  if (telegram3D) {
    return (
      <TelegramDiceCube
        value={value}
        diceSkinId={diceSkinId}
        rolling={rolling}
        rollSeq={rollSeq}
        size={size}
        dieIndex={dieIndex}
        canRoll={canRoll}
      />
    );
  }
  return <Dice3DView value={value} diceSkinId={diceSkinId} rolling={rolling} size={size} />;
}

/**
 * Ornate layered SVG vector medallion frames (10 bespoke artistic styles, zero plain border-2 boxes).
 */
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

  const px = size === 'sm' ? 42 : size === 'md' ? 52 : size === 'lg' ? 66 : 92;
  const tokenSize = size === 'sm' ? 22 : size === 'md' ? 28 : size === 'lg' ? 35 : 46;
  const photoSize = Math.round(px * 0.62);
  const showPhoto = Boolean(avatarUrl && !photoError);

  return (
    <div
      className="relative shrink-0 inline-flex items-center justify-center select-none"
      style={{ width: px, height: px }}
      title={name}
    >
      {/* Ornate layered vector frame backplate + filigree */}
      <svg
        width={px}
        height={px}
        viewBox="0 0 80 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 pointer-events-none"
        aria-hidden="true"
      >
        {/* 1. CYBER VISOR 2099 */}
        {frameId === 'frame_cyber' && (
          <g>
            <polygon points="20,6 60,6 74,20 74,60 60,74 20,74 6,60 6,20" fill="#061326" stroke="#00F0FF" strokeWidth="2.5" />
            <polygon points="24,12 56,12 68,24 68,56 56,68 24,68 12,56 12,24" fill="#091D38" stroke="#38BDF8" strokeOpacity="0.6" strokeWidth="1.2" />
            {/* Glowing HUD corner clamps */}
            <path d="M6 24V12L12 6H24M56 6H68L74 12V24M74 56V68L68 74H56M24 74H12L6 68V56" stroke="#7DF9FF" strokeWidth="3.2" strokeLinecap="round" />
            <rect x="30" y="3" width="20" height="4" rx="1.5" fill="#00F0FF" />
            <rect x="34" y="73" width="12" height="3.5" rx="1.5" fill="#FF2A85" />
            <line x1="2" y1="36" x2="8" y2="36" stroke="#00F0FF" strokeWidth="2.5" />
            <line x1="72" y1="36" x2="78" y2="36" stroke="#00F0FF" strokeWidth="2.5" />
            <line x1="2" y1="44" x2="8" y2="44" stroke="#FF2A85" strokeWidth="2.5" />
            <line x1="72" y1="44" x2="78" y2="44" stroke="#FF2A85" strokeWidth="2.5" />
          </g>
        )}

        {/* 2. NEON COMET */}
        {frameId === 'frame_comet' && (
          <g>
            <circle cx="40" cy="40" r="30" fill="#1D0830" stroke="#A855F7" strokeWidth="3" />
            <circle cx="40" cy="40" r="26" fill="none" stroke="#FF2A85" strokeOpacity="0.65" strokeWidth="1.5" strokeDasharray="5 4" />
            {/* Sweeping orbital comet arcs */}
            <path d="M10 34C12 15 32 4 54 11" stroke="#FF2A85" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M70 46C68 65 48 76 26 69" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
            {/* Shooting star heads */}
            <polygon points="58,12 61,6 64,12 70,15 64,18 61,24 58,18 52,15" fill="#FDE047" />
            <polygon points="20,65 22,60 24,65 29,67 24,69 22,74 20,69 15,67" fill="#7DF9FF" />
          </g>
        )}

        {/* 3. SAKURA SHINOBI */}
        {frameId === 'frame_sakura_blade' && (
          <g>
            {/* Crossed katana hilts behind crest */}
            <line x1="12" y1="12" x2="68" y2="68" stroke="#E2E8F0" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="68" y1="12" x2="12" y2="68" stroke="#E2E8F0" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="40" cy="40" r="28" fill="#1F0B1D" stroke="#FF3E8A" strokeWidth="3" />
            <circle cx="40" cy="40" r="24" fill="none" stroke="#FFE600" strokeWidth="1.4" />
            {/* Blossom cluster top-left & bottom-right */}
            {[
              [17, 22],
              [26, 13],
              [62, 58],
              [53, 66],
            ].map(([bx, by], i) => (
              <g key={i} transform={`translate(${bx}, ${by})`}>
                <circle cx="0" cy="-4.5" r="3.4" fill="#FF6EA8" />
                <circle cx="4.2" cy="-1.2" r="3.4" fill="#FF3E8A" />
                <circle cx="2.6" cy="3.8" r="3.4" fill="#FF85B8" />
                <circle cx="-2.6" cy="3.8" r="3.4" fill="#FF3E8A" />
                <circle cx="-4.2" cy="-1.2" r="3.4" fill="#FF6EA8" />
                <circle cx="0" cy="0" r="2.2" fill="#FFE600" />
              </g>
            ))}
          </g>
        )}

        {/* 4. STEAMPUNK CLOCKWORK GEAR */}
        {frameId === 'frame_steampunk_gear' && (
          <g>
            {/* 12 precision brass gear teeth */}
            {Array.from({ length: 12 }).map((_, i) => {
              const deg = i * 30;
              return (
                <rect
                  key={i}
                  x="36"
                  y="3"
                  width="8"
                  height="9"
                  rx="1.5"
                  fill="#D97706"
                  stroke="#FDE68A"
                  strokeWidth="1"
                  transform={`rotate(${deg} 40 40)`}
                />
              );
            })}
            <circle cx="40" cy="40" r="30" fill="#23140A" stroke="#F59E0B" strokeWidth="4.2" />
            <circle cx="40" cy="40" r="24.5" fill="none" stroke="#FDE68A" strokeWidth="1.4" strokeDasharray="3 4" />
            {/* Corner copper rivets */}
            {[0, 90, 180, 270].map((deg) => (
              <circle
                key={deg}
                cx="40"
                cy="10"
                r="2.6"
                fill="#FEF3C7"
                stroke="#92400E"
                strokeWidth="1.2"
                transform={`rotate(${deg} 40 40)`}
              />
            ))}
          </g>
        )}

        {/* 5. IMPERIAL GOLD CROWN & LAURELS */}
        {frameId === 'frame_gold_aura' && (
          <g>
            <circle cx="40" cy="42" r="28" fill="#211404" stroke="#FACC15" strokeWidth="3.2" />
            <circle cx="40" cy="42" r="24" fill="none" stroke="#FEF08A" strokeOpacity="0.65" strokeWidth="1.2" />
            {/* Golden laurel leaves flanking left & right */}
            {[24, 34, 44, 54].map((ly, i) => (
              <g key={i}>
                <ellipse cx={12 + i * 0.8} cy={ly} rx="5.5" ry="2.6" transform={`rotate(${-35 + i * 16} ${12 + i * 0.8} ${ly})`} fill="#F5C451" stroke="#92400E" strokeWidth="0.8" />
                <ellipse cx={68 - i * 0.8} cy={ly} rx="5.5" ry="2.6" transform={`rotate(${35 - i * 16} ${68 - i * 0.8} ${ly})`} fill="#F5C451" stroke="#92400E" strokeWidth="0.8" />
              </g>
            ))}
            {/* Sculpted Imperial Crown seated on top */}
            <path d="M25 18L28 6L35 12L40 3L45 12L52 6L55 18H25Z" fill="#FACC15" stroke="#FEF9C3" strokeWidth="1.5" strokeLinejoin="round" />
            <circle cx="40" cy="12" r="2.4" fill="#DC2626" />
            {/* Bottom diamond clasp */}
            <polygon points="40,66 45,71 40,76 35,71" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" />
          </g>
        )}

        {/* 6. IMPERIAL DRAGON SEAL (Octagonal Crimson Lacquer + Gold Dynasty Key-Fret) */}
        {frameId === 'frame_dragon_seal' && (
          <g>
            <polygon points="24,6 56,6 74,24 74,56 56,74 24,74 6,56 6,24" fill="#590B12" stroke="#F5C451" strokeWidth="3.2" />
            <polygon points="27,12 53,12 68,27 68,53 53,68 27,68 12,53 12,27" fill="#2A080C" stroke="#FDE68A" strokeWidth="1.4" />
            {/* Gold Dynasty corner brackets */}
            <path d="M22 4H58M22 76H58M4 22V58M76 22V58" stroke="#DC2626" strokeWidth="2.8" strokeLinecap="round" />
            {/* Cardinal imperial jade studs */}
            <circle cx="40" cy="7" r="3.4" fill="#10B981" stroke="#F5C451" strokeWidth="1.4" />
            <circle cx="40" cy="73" r="3.4" fill="#10B981" stroke="#F5C451" strokeWidth="1.4" />
            <circle cx="7" cy="40" r="3.4" fill="#F5C451" />
            <circle cx="73" cy="40" r="3.4" fill="#F5C451" />
          </g>
        )}

        {/* 7. OBSIDIAN VOLCANIC FLAME */}
        {frameId === 'frame_obsidian_flame' && (
          <g>
            {/* Jagged basalt & lava spikes */}
            <polygon
              points="40,2 48,12 63,8 62,22 76,28 68,40 76,52 62,58 63,72 48,68 40,78 32,68 17,72 18,58 4,52 12,40 4,28 18,22 17,8 32,12"
              fill="#1E0B0E"
              stroke="#F97316"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <circle cx="40" cy="40" r="27" fill="#120709" stroke="#EA580C" strokeWidth="2.8" />
            <circle cx="40" cy="40" r="23.5" fill="none" stroke="#FDE047" strokeOpacity="0.65" strokeWidth="1.2" strokeDasharray="6 4" />
            {/* Glowing molten ember tips */}
            <circle cx="40" cy="5" r="2.6" fill="#FEF08A" />
            <circle cx="73" cy="40" r="2.2" fill="#FB923C" />
            <circle cx="7" cy="40" r="2.2" fill="#FB923C" />
          </g>
        )}

        {/* 8. EMERALD ART-DECO TYCOON */}
        {frameId === 'frame_emerald_tycoon' && (
          <g>
            {/* Art-Deco geometric diamond + stepped fan */}
            <polygon points="40,4 76,40 40,76 4,40" fill="#0B1F19" stroke="#E2C275" strokeWidth="2.6" />
            <rect x="13" y="13" width="54" height="54" rx="8" fill="#0A1A15" stroke="#10B981" strokeWidth="2.4" />
            <rect x="17" y="17" width="46" height="46" rx="5" fill="none" stroke="#E2C275" strokeWidth="1.2" />
            {/* 4 Cut Emerald Gems */}
            <polygon points="40,2 45,9 40,15 35,9" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.2" />
            <polygon points="40,65 45,71 40,78 35,71" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.2" />
            <polygon points="2,40 9,35 15,40 9,45" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.2" />
            <polygon points="65,40 71,35 78,40 71,45" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.2" />
          </g>
        )}

        {/* 9. FROST CRYSTAL TIARA */}
        {frameId === 'frame_frost_crown' && (
          <g>
            {/* Glacial crystal spikes top & sides */}
            <polygon points="40,2 45,16 35,16" fill="#E0F2FE" stroke="#38BDF8" strokeWidth="1.4" />
            <polygon points="26,6 34,17 24,19" fill="#7DD3FC" stroke="#38BDF8" strokeWidth="1.2" />
            <polygon points="54,6 56,19 46,17" fill="#7DD3FC" stroke="#38BDF8" strokeWidth="1.2" />
            <polygon points="4,40 15,35 15,45" fill="#C084FC" stroke="#7DD3FC" strokeWidth="1.2" />
            <polygon points="76,40 65,35 65,45" fill="#C084FC" stroke="#7DD3FC" strokeWidth="1.2" />
            <circle cx="40" cy="42" r="28" fill="#071E36" stroke="#7DD3FC" strokeWidth="3" />
            <circle cx="40" cy="42" r="24" fill="none" stroke="#C084FC" strokeWidth="1.5" strokeDasharray="4 4" />
            <polygon points="40,67 45,72 40,77 35,72" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="1.2" />
          </g>
        )}

        {/* 10. DEFAULT: PLAIN BRASS RING (frame_basic) */}
        {(frameId === 'frame_basic' ||
          ![
            'frame_cyber',
            'frame_comet',
            'frame_sakura_blade',
            'frame_steampunk_gear',
            'frame_gold_aura',
            'frame_dragon_seal',
            'frame_obsidian_flame',
            'frame_emerald_tycoon',
            'frame_frost_crown',
          ].includes(frameId)) && (
          <g>
            <circle cx="40" cy="40" r="35" fill="#2A1A10" stroke="#6B4A1C" strokeWidth="1.5" />
            <circle cx="40" cy="40" r="32" fill="none" stroke="#C79A4B" strokeWidth="5" />
            <path d="M12 30A30 30 0 0 1 58 14.500" fill="none" stroke="#F6E2B0" strokeWidth="2.200" strokeLinecap="round" />
            <path d="M68 50A30 30 0 0 1 22 65.500" fill="none" stroke="#7F591F" strokeWidth="2" strokeLinecap="round" />
            <circle cx="40" cy="40" r="28.500" fill="none" stroke="#7F591F" strokeWidth="1.200" />
          </g>
        )}
      </svg>

      {/* Centered Telegram avatar photo (with graceful TokenSprite fallback) */}
      <div className="relative z-10 flex items-center justify-center">
        {showPhoto ? (
          <img
            src={avatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setPhotoError(true)}
            style={{ width: photoSize, height: photoSize }}
            className="rounded-full object-cover ring-1 ring-white/25 bg-slate-900"
          />
        ) : (
          <TokenSprite tokenId={tokenId} color={color} size={tokenSize} />
        )}
      </div>
    </div>
  );
}

/**
 * 12 glossy, expressive illustrated vector chat stickers.
 */
export function ChatEmojiSticker({
  emojiId,
  size = 48,
}: {
  emojiId: string;
  size?: number;
}) {
  const uid = `st_${emojiId}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}_bg`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B2848" />
          <stop offset="100%" stopColor="#090E1D" />
        </linearGradient>
        <linearGradient id={`${uid}_gold`} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      {/* Glossy collectible sticker badge base */}
      <rect x="3" y="3" width="58" height="58" rx="16" fill={`url(#${uid}_bg)`} stroke="#334155" strokeWidth="2.2" />
      <path d="M12 10H52C55 10 57 12 57 15V22C42 26 22 26 7 22V15C7 12 9 10 12 10Z" fill="#FFFFFF" fillOpacity="0.07" />

      {/* 1. STONKS ↑ */}
      {emojiId === 'emoji_stonks' && (
        <g>
          <path d="M12 46L24 34L32 39L49 18" stroke="#A3E635" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M38 18H49V29" stroke="#A3E635" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="24" cy="34" r="4" fill="#38BDF8" stroke="#090E1D" strokeWidth="1.5" />
          <circle cx="17" cy="20" r="5" fill={`url(#${uid}_gold)`} />
          <text x="17" y="23" textAnchor="middle" fill="#422006" fontSize="8" fontWeight="900">$</text>
        </g>
      )}

      {/* 2. GG TROPHY */}
      {emojiId === 'emoji_gg' && (
        <g>
          <path d="M21 15H43V27C43 34 38 39 32 39C26 39 21 34 21 27V15Z" fill={`url(#${uid}_gold)`} stroke="#FEF08A" strokeWidth="1.8" />
          <path d="M21 19H15C15 26 18 29 22 29M43 19H49C49 26 46 29 42 29" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          <rect x="29" y="39" width="6" height="7" fill="#D97706" />
          <rect x="22" y="46" width="20" height="5" rx="2" fill={`url(#${uid}_gold)`} />
          <text x="32" y="29" textAnchor="middle" fill="#451A03" fontSize="11" fontWeight="900" fontFamily="system-ui">GG</text>
          <circle cx="15" cy="12" r="2.2" fill="#38BDF8" />
          <circle cx="50" cy="13" r="2.2" fill="#FF2A85" />
        </g>
      )}

      {/* 3. DEAL HANDSHAKE */}
      {emojiId === 'emoji_deal' && (
        <g>
          <circle cx="32" cy="32" r="21" fill="#064E3B" stroke="#34D399" strokeWidth="2.4" />
          <path d="M15 30L24 23L33 29L42 23L49 30L39 41C36 43 31 43 28 40L15 30Z" fill={`url(#${uid}_gold)`} stroke="#FEF3C7" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M26 33L31 37M31 30L36 34" stroke="#92400E" strokeWidth="2" strokeLinecap="round" />
          <polygon points="32,12 34,16 38,17 34,18 32,22 30,18 26,17 30,16" fill="#A7F3D0" />
        </g>
      )}

      {/* 4. JACKPOT 6-6 */}
      {emojiId === 'emoji_jackpot' && (
        <g>
          <rect x="11" y="16" width="20" height="20" rx="5" fill="#451A03" stroke="#FACC15" strokeWidth="2.4" />
          <rect x="33" y="28" width="20" height="20" rx="5" fill="#451A03" stroke="#FACC15" strokeWidth="2.4" />
          {[
            [17, 22],
            [25, 22],
            [17, 30],
            [25, 30],
            [39, 34],
            [47, 34],
            [39, 42],
            [47, 42],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="2.3" fill="#FEF08A" />
          ))}
          <polygon points="44,10 46.5,16 53,18 46.5,20 44,26 41.5,20 35,18 41.5,16" fill="#00F0FF" />
        </g>
      )}

      {/* 5. JAIL BARS */}
      {emojiId === 'emoji_jail' && (
        <g>
          <circle cx="32" cy="36" r="15" fill="#FDE68A" stroke="#F59E0B" strokeWidth="2" />
          <circle cx="27" cy="34" r="2.4" fill="#1E293B" />
          <circle cx="37" cy="34" r="2.4" fill="#1E293B" />
          <path d="M27 42C29 40 35 40 37 42" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
          {/* Steel bars in front */}
          {[18, 27, 37, 46].map((bx) => (
            <line key={bx} x1={bx} y1="15" x2={bx} y2="53" stroke="#94A3B8" strokeWidth="3.4" strokeLinecap="round" />
          ))}
          {/* Red/blue police siren */}
          <path d="M24 15C24 11 28 9 32 9C36 9 40 11 40 15H24Z" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1.5" />
        </g>
      )}

      {/* 6. BANKRUPT / OUCH RENT */}
      {emojiId === 'emoji_bankrupt' && (
        <g>
          <circle cx="32" cy="33" r="19" fill="#4C0519" stroke="#FF2A85" strokeWidth="2.8" />
          <path d="M22 25L28 31M28 25L22 31M36 25L42 31M42 25L36 31" stroke="#FDA4AF" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="32" cy="42" rx="7" ry="5" fill="#0F172A" stroke="#FF2A85" strokeWidth="2" />
          {/* Flying dollar note */}
          <rect x="40" y="10" width="14" height="9" rx="2" transform="rotate(-18 40 10)" fill="#34D399" stroke="#064E3B" strokeWidth="1.5" />
        </g>
      )}

      {/* 7. FIRE STREAK */}
      {emojiId === 'emoji_fire_streak' && (
        <g>
          <path
            d="M32 10C40 19 48 27 48 38C48 47 41 54 32 54C23 54 16 47 16 38C16 30 22 25 25 21C25 26 28 28 30 26C30 20 29 14 32 10Z"
            fill="#F97316"
            stroke="#FEF08A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M32 27C37 33 40 37 40 43C40 48 36.5 51 32 51C27.5 51 24 48 24 43C24 38 28 34 32 27Z"
            fill="#FDE047"
          />
          <circle cx="20" cy="18" r="2.2" fill="#FDE047" />
          <circle cx="46" cy="16" r="2.6" fill="#FB923C" />
        </g>
      )}

      {/* 8. MIND BLOWN */}
      {emojiId === 'emoji_mind_blown' && (
        <g>
          <circle cx="32" cy="39" r="14" fill="#FDE68A" stroke="#F59E0B" strokeWidth="2" />
          <circle cx="27" cy="37" r="2.3" fill="#0F172A" />
          <circle cx="37" cy="37" r="2.3" fill="#0F172A" />
          <circle cx="32" cy="45" r="3.4" fill="#991B1B" />
          {/* Cosmic nebula explosion cloud */}
          <path
            d="M15 26C14 19 20 15 26 17C28 11 36 11 38 17C44 15 50 19 49 26C43 29 21 29 15 26Z"
            fill="#C084FC"
            stroke="#FF3E8A"
            strokeWidth="2.2"
          />
          <polygon points="32,12 34,17 39,18 34,19 32,24 30,19 25,18 30,17" fill="#FEF08A" />
        </g>
      )}

      {/* 9. DIAMOND HANDS */}
      {emojiId === 'emoji_diamond_hands' && (
        <g>
          <polygon points="20,16 44,16 53,28 32,52 11,28" fill="#0EA5E9" stroke="#E0F2FE" strokeWidth="2.4" strokeLinejoin="round" />
          <polygon points="20,16 32,28 44,16" fill="#7DD3FC" />
          <polygon points="11,28 32,28 32,52" fill="#0284C7" />
          <polygon points="32,28 53,28 32,52" fill="#38BDF8" />
          <polygon points="48,10 50,14 54,15 50,16 48,20 46,16 42,15 46,14" fill="#FFFFFF" />
        </g>
      )}

      {/* 10. SLY TYCOON */}
      {emojiId === 'emoji_tycoon' && (
        <g>
          <circle cx="32" cy="37" r="16" fill="#FDE68A" stroke="#F59E0B" strokeWidth="2" />
          <path d="M18 24L21 13L28 19L32 10L36 19L43 13L46 24H18Z" fill={`url(#${uid}_gold)`} stroke="#FEF9C3" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Cool neon shades */}
          <rect x="18" y="30" width="12" height="7" rx="2.5" fill="#0F172A" stroke="#00F0FF" strokeWidth="2" />
          <rect x="34" y="30" width="12" height="7" rx="2.5" fill="#0F172A" stroke="#00F0FF" strokeWidth="2" />
          <line x1="30" y1="33.5" x2="34" y2="33.5" stroke="#00F0FF" strokeWidth="2" />
          <path d="M26 44C29 47 35 47 39 43" stroke="#78350F" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}

      {/* 11. CROWN WIN */}
      {emojiId === 'emoji_crown_win' && (
        <g>
          <circle cx="32" cy="34" r="20" fill="#450A14" stroke="#F5C451" strokeWidth="2.4" />
          <path d="M15 42L18 22L27 31L32 16L37 31L46 22L49 42H15Z" fill={`url(#${uid}_gold)`} stroke="#FEF9C3" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="16" y="44" width="32" height="4.5" rx="2" fill="#F5C451" />
          <circle cx="32" cy="34" r="3.5" fill="#DC2626" stroke="#FEF08A" strokeWidth="1.3" />
          <circle cx="32" cy="14" r="2.6" fill="#FEF08A" />
        </g>
      )}

      {/* 12. FROST KING */}
      {emojiId === 'emoji_frost_king' && (
        <g>
          <path
            d="M32 11V53M11 32H53M17 17L47 47M47 17L17 47"
            stroke="#38BDF8"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <polygon points="32,19 43,32 32,45 21,32" fill="#0C4A6E" stroke="#E0F2FE" strokeWidth="2.4" />
          <circle cx="32" cy="32" r="5" fill="#C084FC" />
        </g>
      )}
    </svg>
  );
}

/**
 * Rich, unmistakably distinct arena & shop preview backdrop styling for all 8 backgrounds.
 */
export function getArenaBackgroundClass(bgId: string): React.CSSProperties {
  switch (bgId) {
    case 'bg_walnut':
      return {
        background:
          'radial-gradient(90% 70% at 50% 30%, rgba(255,196,120,0.20), transparent 62%), radial-gradient(120% 100% at 50% 40%, transparent 45%, rgba(8,4,2,0.70)), url(/src/assets/images/kvartal_walnut.webp) center / cover #2a1a10',
      };
    case 'bg_synthwave':
      return {
        background:
          'radial-gradient(circle at 50% 18%, rgba(255,42,133,0.42), transparent 48%), radial-gradient(circle at 85% 88%, rgba(0,240,255,0.28), transparent 46%), linear-gradient(180deg, #12042B 0%, #2D0957 52%, #140529 100%)',
      };
    case 'bg_sakura_night':
      return {
        background:
          'radial-gradient(circle at 68% 22%, rgba(255,244,214,0.34), transparent 28%), radial-gradient(circle at 25% 75%, rgba(255,62,138,0.34), transparent 50%), linear-gradient(180deg, #0E0926 0%, #2E134F 55%, #1A0B2E 100%)',
      };
    case 'bg_gold_vault':
      return {
        background:
          'radial-gradient(circle at 50% 12%, rgba(250,204,21,0.34), transparent 48%), radial-gradient(circle at 18% 85%, rgba(217,119,6,0.28), transparent 48%), linear-gradient(180deg, #171005 0%, #2B1D0A 52%, #0F0A04 100%)',
      };
    case 'bg_royal_velvet':
      return {
        background:
          'radial-gradient(circle at 50% 18%, rgba(245,196,81,0.28), transparent 44%), radial-gradient(circle at 80% 82%, rgba(220,38,38,0.35), transparent 52%), linear-gradient(180deg, #1D050A 0%, #4A0B1B 54%, #1A0409 100%)',
      };
    case 'bg_magma_forge':
      return {
        background:
          'radial-gradient(circle at 50% 88%, rgba(249,115,22,0.52), transparent 52%), radial-gradient(circle at 20% 20%, rgba(220,38,38,0.3), transparent 46%), linear-gradient(180deg, #120506 0%, #380E09 58%, #1C0806 100%)',
      };
    case 'bg_deep_cosmos':
      return {
        background:
          'radial-gradient(circle at 25% 28%, rgba(168,85,247,0.42), transparent 44%), radial-gradient(circle at 78% 72%, rgba(56,189,248,0.32), transparent 46%), linear-gradient(180deg, #040212 0%, #1B0D47 55%, #07041A 100%)',
      };
    case 'bg_aurora':
      return {
        background:
          'radial-gradient(circle at 30% 12%, rgba(16,185,129,0.4), transparent 46%), radial-gradient(circle at 75% 32%, rgba(56,189,248,0.36), transparent 48%), radial-gradient(circle at 60% 85%, rgba(168,85,247,0.3), transparent 50%), linear-gradient(180deg, #041326 0%, #093550 56%, #05172B 100%)',
      };
    default:
      return {
        background:
          'radial-gradient(circle at 18% 18%, rgba(0,240,255,0.24), transparent 44%), radial-gradient(circle at 85% 84%, rgba(37,99,235,0.22), transparent 48%), linear-gradient(180deg, #050A18 0%, #0B1730 54%, #060B17 100%)',
      };
  }
}

/**
 * Standard mobile-OS style screen rotation icon:
 * tilted smartphone silhouette embraced by dual curved rotation arrows.
 */
export function ScreenRotateIcon({
  className = 'w-4 h-4',
  rotated = false,
}: {
  className?: string;
  rotated?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Top-right curved rotate arrow */}
      <path d="M16.48 2.52A9.97 9.97 0 0 1 22 10.5" />
      <path d="M19.8 2.3l-3.45.22.4 3.4" />
      {/* Bottom-left curved rotate arrow */}
      <path d="M7.52 21.48A9.97 9.97 0 0 1 2 13.5" />
      <path d="M4.2 21.7l3.45-.22-.4-3.4" />
      {/* Tilted smartphone body */}
      <g transform={rotated ? 'rotate(45 12 12)' : 'rotate(-45 12 12)'}>
        <rect x="8.2" y="5.2" width="7.6" height="13.6" rx="1.6" />
        <line x1="10.8" y1="16.3" x2="13.2" y2="16.3" strokeWidth={1.7} />
      </g>
    </svg>
  );
}

