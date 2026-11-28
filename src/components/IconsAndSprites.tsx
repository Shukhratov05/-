import React from 'react';

export function ThemedMonopolyLogo({
  themeId = 'theme_dynasty',
  className = 'w-full max-w-md',
}: {
  themeId?: string;
  className?: string;
}) {
  if (themeId === 'theme_dynasty') {
    return (
      <svg
        viewBox="0 0 480 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Императорская Монополия"
      >
        <defs>
          <linearGradient id="dynGold" x1="0" y1="0" x2="480" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#F5C451" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        {/* Imperial Octagonal Crimson Seal Crest */}
        <g>
          <polygon
            points="28,16 56,16 74,34 74,62 56,80 28,80 10,62 10,34"
            fill="#881318"
            stroke="#F5C451"
            strokeWidth="2.5"
          />
          <polygon
            points="31,22 53,22 68,37 68,59 53,74 31,74 16,59 16,37"
            fill="none"
            stroke="#FDE68A"
            strokeOpacity="0.6"
            strokeWidth="1.2"
          />
          {/* Stylized Imperial Pagoda Roof & Pillar */}
          <path d="M22 44Q42 30 62 44" stroke="#FDE68A" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M26 53Q42 42 58 53" stroke="#F5C451" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M35 53V65M49 53V65M30 65H54" stroke="#FEF3C7" strokeWidth="2.4" strokeLinecap="round" />
        </g>
        <text
          x="94"
          y="40"
          fill="#F5C451"
          fontFamily="Manrope, system-ui, sans-serif"
          fontWeight="700"
          fontSize="14"
          letterSpacing="5.5"
        >
          ИМПЕРАТОРСКАЯ
        </text>
        <text
          x="92"
          y="86"
          fill="url(#dynGold)"
          fontFamily="'Cormorant Garamond', Georgia, serif"
          fontWeight="700"
          fontSize="50"
          letterSpacing="2"
        >
          МОНОПОЛИЯ
        </text>
        <line x1="94" y1="104" x2="290" y2="104" stroke="#F5C451" strokeWidth="1.8" />
        <rect x="298" y="100" width="8" height="8" transform="rotate(45 302 104)" fill="#DC2626" stroke="#F5C451" strokeWidth="1.4" />
        <line x1="314" y1="104" x2="410" y2="104" stroke="#DC2626" strokeWidth="1.8" />
      </svg>
    );
  }

  if (themeId === 'theme_medieval') {
    return (
      <svg
        viewBox="0 0 480 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Королевская Монополия"
      >
        <defs>
          <linearGradient id="medBronze" x1="0" y1="0" x2="480" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF3C7" />
            <stop offset="55%" stopColor="#E8A84C" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        {/* Heraldic Shield & Royal Crown Crest */}
        <g>
          <path
            d="M14 22H70V54C70 72 42 86 42 86C42 86 14 72 14 54V22Z"
            fill="#450A1B"
            stroke="#E8A84C"
            strokeWidth="2.8"
          />
          <path
            d="M21 29H63V52C63 65 42 76 42 76C42 76 21 65 21 52V29Z"
            fill="none"
            stroke="#FDE68A"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <path
            d="M28 56L31 39L38 47L42 36L46 47L53 39L56 56H28Z"
            fill="#E8A84C"
            stroke="#FEF3C7"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <line x1="29" y1="61" x2="55" y2="61" stroke="#FDE68A" strokeWidth="2.2" strokeLinecap="round" />
        </g>
        <text
          x="92"
          y="40"
          fill="#E8A84C"
          fontFamily="Manrope, system-ui, sans-serif"
          fontWeight="700"
          fontSize="14"
          letterSpacing="5.5"
        >
          КОРОЛЕВСКАЯ
        </text>
        <text
          x="90"
          y="86"
          fill="url(#medBronze)"
          fontFamily="'Cormorant Garamond', Georgia, serif"
          fontWeight="700"
          fontSize="50"
          letterSpacing="2"
        >
          МОНОПОЛИЯ
        </text>
        <line x1="92" y1="104" x2="405" y2="104" stroke="#E8A84C" strokeOpacity="0.7" strokeWidth="2" />
        <polygon points="415,104 422,99 429,104 422,109" fill="#9F1239" stroke="#E8A84C" strokeWidth="1.4" />
      </svg>
    );
  }

  if (themeId === 'theme_anime') {
    return (
      <svg
        viewBox="0 0 480 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Токио Аниме Монополия"
      >
        {/* Dynamic Cel-Shaded Shonen Starburst Badge */}
        <g>
          <polygon
            points="44,12 52,32 74,28 59,46 74,66 52,62 44,84 35,62 12,66 28,46 12,28 35,32"
            fill="#FFE600"
            stroke="#090714"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="44" cy="48" r="15" fill="#FF3E8A" stroke="#090714" strokeWidth="2.5" />
          <path d="M37 54V42L44 49L51 42V54" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        {/* Manga-outlined display text with hard offset shadow */}
        <text
          x="90"
          y="42"
          fill="#FFE600"
          stroke="#090714"
          strokeWidth="4"
          paintOrder="stroke fill"
          fontFamily="Unbounded, system-ui, sans-serif"
          fontWeight="800"
          fontSize="18"
          letterSpacing="4"
        >
          ТОКИО · АНИМЕ
        </text>
        <text
          x="91"
          y="87"
          fill="#090714"
          fontFamily="Unbounded, system-ui, sans-serif"
          fontWeight="800"
          fontSize="37"
          letterSpacing="1"
        >
          МОНОПОЛИЯ
        </text>
        <text
          x="87"
          y="83"
          fill="#FFFFFF"
          stroke="#FF3E8A"
          strokeWidth="3.5"
          paintOrder="stroke fill"
          fontFamily="Unbounded, system-ui, sans-serif"
          fontWeight="800"
          fontSize="37"
          letterSpacing="1"
        >
          МОНОПОЛИЯ
        </text>
        <rect x="88" y="98" width="210" height="6" rx="2" fill="#FF3E8A" stroke="#090714" strokeWidth="2" />
        <rect x="306" y="98" width="76" height="6" rx="2" fill="#FFE600" stroke="#090714" strokeWidth="2" />
      </svg>
    );
  }

  if (themeId === 'theme_steampunk') {
    return (
      <svg
        viewBox="0 0 480 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Стимпанк Монополия"
      >
        <defs>
          <linearGradient id="spBrass" x1="0" y1="0" x2="480" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF3C7" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#C2410C" />
          </linearGradient>
        </defs>
        {/* Brass Clockwork Cogwheel Crest */}
        <g>
          <circle cx="42" cy="50" r="28" fill="#2A180D" stroke="#F59E0B" strokeWidth="3" />
          <circle cx="42" cy="50" r="20" fill="none" stroke="#FDE68A" strokeDasharray="6 4" strokeWidth="3.5" />
          <circle cx="42" cy="50" r="9" fill="#EA580C" stroke="#FEF3C7" strokeWidth="2" />
          <line x1="42" y1="16" x2="42" y2="26" stroke="#F59E0B" strokeWidth="4" />
          <line x1="42" y1="74" x2="42" y2="84" stroke="#F59E0B" strokeWidth="4" />
          <line x1="8" y1="50" x2="18" y2="50" stroke="#F59E0B" strokeWidth="4" />
          <line x1="66" y1="50" x2="76" y2="50" stroke="#F59E0B" strokeWidth="4" />
        </g>
        <text
          x="92"
          y="40"
          fill="#F59E0B"
          fontFamily="Manrope, system-ui, sans-serif"
          fontWeight="700"
          fontSize="14"
          letterSpacing="5.5"
        >
          ВИКТОРИАНСКИЙ СТИМПАНК
        </text>
        <text
          x="90"
          y="86"
          fill="url(#spBrass)"
          fontFamily="'Cormorant Garamond', Georgia, serif"
          fontWeight="700"
          fontSize="50"
          letterSpacing="2"
        >
          МОНОПОЛИЯ
        </text>
        <line x1="92" y1="103" x2="400" y2="103" stroke="#F59E0B" strokeWidth="2" />
        <circle cx="96" cy="103" r="3" fill="#FEF3C7" />
        <circle cx="396" cy="103" r="3" fill="#FEF3C7" />
      </svg>
    );
  }

  if (themeId === 'theme_noir') {
    return (
      <svg
        viewBox="0 0 480 132"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        role="img"
        aria-label="Ар-Деко Нуар Монополия"
      >
        <defs>
          <linearGradient id="noirGold" x1="0" y1="0" x2="480" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FAF3DF" />
            <stop offset="55%" stopColor="#E2C275" />
            <stop offset="100%" stopColor="#A68542" />
          </linearGradient>
        </defs>
        {/* 1920s Art Deco Stepped Diamond Crest */}
        <g>
          <polygon points="42,12 72,50 42,88 12,50" fill="#131518" stroke="#E2C275" strokeWidth="2.2" />
          <polygon points="42,22 63,50 42,78 21,50" fill="none" stroke="#E2C275" strokeOpacity="0.65" strokeWidth="1.2" />
          <path d="M31 58V40L42 52L53 40V58" stroke="#FAF3DF" strokeWidth="2.6" strokeLinejoin="miter" />
        </g>
        <text
          x="92"
          y="40"
          fill="#E2C275"
          fontFamily="Manrope, system-ui, sans-serif"
          fontWeight="600"
          fontSize="13.5"
          letterSpacing="6.5"
        >
          АР-ДЕКО · НУАР
        </text>
        <text
          x="90"
          y="86"
          fill="url(#noirGold)"
          fontFamily="'Cormorant Garamond', Georgia, serif"
          fontWeight="700"
          fontSize="50"
          letterSpacing="3"
        >
          МОНОПОЛИЯ
        </text>
        <line x1="92" y1="100" x2="412" y2="100" stroke="#E2C275" strokeWidth="1.4" />
        <line x1="92" y1="106" x2="364" y2="106" stroke="#E2C275" strokeOpacity="0.55" strokeWidth="1" />
      </svg>
    );
  }

  // theme_cyberpunk
  return (
    <svg
      viewBox="0 0 460 124"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Киберпанк Монополия"
    >
      <defs>
        <linearGradient id="nmCyanGold" x1="0" y1="0" x2="460" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00F0FF" />
          <stop offset="58%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#FACC15" />
        </linearGradient>
      </defs>
      <g>
        <polygon
          points="36,14 66,31 66,65 36,82 6,65 6,31"
          fill="#0B1222"
          stroke="#00F0FF"
          strokeWidth="2.5"
        />
        <polygon
          points="36,24 56,36 56,60 36,72 16,60 16,36"
          fill="rgba(0,240,255,0.12)"
          stroke="#FACC15"
          strokeWidth="1.5"
        />
        <path
          d="M25 58V37L36 49L47 37V58"
          stroke="#F8FAFC"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <text
        x="84"
        y="44"
        fill="#00F0FF"
        fontFamily="Unbounded, system-ui, sans-serif"
        fontWeight="700"
        fontSize="18"
        letterSpacing="4.5"
      >
        КИБЕРПАНК 2099
      </text>
      <text
        x="82"
        y="84"
        fill="url(#nmCyanGold)"
        fontFamily="Unbounded, system-ui, sans-serif"
        fontWeight="800"
        fontSize="36"
        letterSpacing="1"
      >
        МОНОПОЛИЯ
      </text>
      <line x1="84" y1="100" x2="290" y2="100" stroke="#00F0FF" strokeOpacity="0.65" strokeWidth="2" />
      <line x1="298" y1="100" x2="368" y2="100" stroke="#FACC15" strokeOpacity="0.75" strokeWidth="2" />
      <circle cx="378" cy="100" r="3" fill="#FF2A85" />
    </svg>
  );
}

export function NeonMonopolyLogo({ className = 'w-full max-w-md' }: { className?: string }) {
  return <ThemedMonopolyLogo themeId="theme_cyberpunk" className={className} />;
}

export function TokenSprite({
  tokenId,
  color = '#00F0FF',
  size = 28,
}: {
  tokenId: string;
  color?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Dark silhouette base for crisp contrast against tiles */}
      <circle cx="18" cy="18" r="16" fill="#070B14" stroke={color} strokeWidth="2.2" />

      {tokenId === 'token_wolf' && (
        <g>
          <path
            d="M10 11L14 15H22L26 11L25 22L18 28L11 22L10 11Z"
            fill="#1E1B4B"
            stroke="#FF2A85"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M13.5 18.5L16.5 20M22.5 18.5L19.5 20" stroke="#00F0FF" strokeWidth="2" strokeLinecap="round" />
          <path d="M16 24H20" stroke="#F8FAFC" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}

      {tokenId === 'token_crown' && (
        <g>
          <path
            d="M9 24L11 13L15.5 18L18 11L20.5 18L25 13L27 24H9Z"
            fill="#422006"
            stroke="#FACC15"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="10" r="1.8" fill="#FEF08A" />
          <line x1="10" y1="26.5" x2="26" y2="26.5" stroke="#FACC15" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {tokenId === 'token_drone' && (
        <g>
          <circle cx="18" cy="18" r="5.5" fill="#052E16" stroke="#A3E635" strokeWidth="2" />
          <circle cx="18" cy="18" r="2.2" fill="#A3E635" />
          <path d="M9 12L14 15M27 12L22 15M9 24L14 21M27 24L22 21" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="9" cy="12" r="2" fill="#A3E635" />
          <circle cx="27" cy="12" r="2" fill="#A3E635" />
          <circle cx="9" cy="24" r="2" fill="#A3E635" />
          <circle cx="27" cy="24" r="2" fill="#A3E635" />
        </g>
      )}

      {tokenId === 'token_phoenix' && (
        <g>
          <path
            d="M18 8L22 15L28 14L23 21L25 27L18 23L11 27L13 21L8 14L14 15L18 8Z"
            fill="#0C4A6E"
            stroke="#7DD3FC"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="17.5" r="2.2" fill="#E0F2FE" />
        </g>
      )}

      {tokenId === 'token_classic_car' && (
        <g>
          <path
            d="M8 21L10.5 14H24.5L27.5 19V23H8.5V21Z"
            fill="#4C0519"
            stroke="#FB7185"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <rect x="13" y="15.5" width="9" height="4" rx="1" fill="#38BDF8" fillOpacity="0.7" />
          <circle cx="12.5" cy="24" r="2.6" fill="#0F172A" stroke="#FACC15" strokeWidth="1.6" />
          <circle cx="23.5" cy="24" r="2.6" fill="#0F172A" stroke="#FACC15" strokeWidth="1.6" />
        </g>
      )}

      {(tokenId === 'token_crystal' ||
        ![
          'token_wolf',
          'token_crown',
          'token_drone',
          'token_phoenix',
          'token_classic_car',
        ].includes(tokenId)) && (
        <g>
          <polygon
            points="18,7 26,18 18,29 10,18"
            fill="#082F49"
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon points="18,11 22,18 18,25 14,18" fill={color} fillOpacity="0.45" />
        </g>
      )}
    </svg>
  );
}

const DICE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[24, 24]],
  2: [
    [14, 14],
    [34, 34],
  ],
  3: [
    [14, 14],
    [24, 24],
    [34, 34],
  ],
  4: [
    [14, 14],
    [34, 14],
    [14, 34],
    [34, 34],
  ],
  5: [
    [14, 14],
    [34, 14],
    [24, 24],
    [14, 34],
    [34, 34],
  ],
  6: [
    [14, 13],
    [34, 13],
    [14, 24],
    [34, 24],
    [14, 35],
    [34, 35],
  ],
};

const DICE_PALETTES: Record<
  string,
  { bg: string; border: string; pip: string; glow: string }
> = {
  dice_plasma: {
    bg: '#08182A',
    border: '#00F0FF',
    pip: '#7DF9FF',
    glow: 'rgba(0,240,255,0.45)',
  },
  dice_gold: {
    bg: '#231705',
    border: '#FACC15',
    pip: '#FEF08A',
    glow: 'rgba(250,204,21,0.5)',
  },
  dice_electro: {
    bg: '#240819',
    border: '#FF2A85',
    pip: '#FDA4AF',
    glow: 'rgba(255,42,133,0.5)',
  },
  dice_cosmos: {
    bg: '#1A0B2E',
    border: '#A855F7',
    pip: '#E9D5FF',
    glow: 'rgba(168,85,247,0.5)',
  },
  dice_cryo: {
    bg: '#082032',
    border: '#38BDF8',
    pip: '#E0F2FE',
    glow: 'rgba(56,189,248,0.55)',
  },
};

export function NeonDiceFace({
  value,
  diceSkinId = 'dice_plasma',
  rolling = false,
  size = 52,
}: {
  value: number;
  diceSkinId?: string;
  rolling?: boolean;
  size?: number;
}) {
  const palette = DICE_PALETTES[diceSkinId] || DICE_PALETTES.dice_plasma;
  const pips = DICE_PIPS[Math.max(1, Math.min(6, value))] || DICE_PIPS[1];

  return (
    <div
      className={`inline-flex items-center justify-center rounded-xl transition-transform duration-150 ${
        rolling ? 'animate-dice-tumble' : ''
      }`}
      style={{
        width: size,
        height: size,
        boxShadow: `0 0 18px ${palette.glow}`,
      }}
    >
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
        <rect
          x="2"
          y="2"
          width="44"
          height="44"
          rx="10"
          fill={palette.bg}
          stroke={palette.border}
          strokeWidth="2.5"
        />
        <rect
          x="5.5"
          y="5.5"
          width="37"
          height="37"
          rx="7"
          stroke={palette.border}
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        {pips.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r="4.1" fill={palette.pip} />
        ))}
      </svg>
    </div>
  );
}

export function AvatarWithFrame({
  name,
  frameId = 'frame_basic',
  tokenId = 'token_crystal',
  color = '#00F0FF',
  size = 'md',
}: {
  name: string;
  frameId?: string;
  tokenId?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-11 h-11';
  const tokenSize = size === 'sm' ? 20 : size === 'lg' ? 32 : 24;

  let ringClass = 'border-2 border-slate-600 bg-slate-900';
  let boxShadow = 'none';

  if (frameId === 'frame_cyber') {
    ringClass = 'border-2 border-cyan-400 bg-slate-950';
    boxShadow = '0 0 14px rgba(0,240,255,0.45), inset 0 0 8px rgba(0,240,255,0.2)';
  } else if (frameId === 'frame_gold_aura') {
    ringClass = 'border-2 border-amber-400 bg-amber-950/60';
    boxShadow = '0 0 16px rgba(250,204,21,0.5), inset 0 0 10px rgba(250,204,21,0.22)';
  } else if (frameId === 'frame_comet') {
    ringClass = 'border-2 border-pink-500 bg-fuchsia-950/50';
    boxShadow = '0 0 15px rgba(255,42,133,0.5), inset 0 0 8px rgba(168,85,247,0.28)';
  } else if (frameId === 'frame_frost_crown') {
    ringClass = 'border-2 border-sky-300 bg-sky-950/70';
    boxShadow = '0 0 16px rgba(56,189,248,0.55), inset 0 0 10px rgba(129,140,248,0.3)';
  }

  return (
    <div
      className={`relative shrink-0 rounded-xl flex items-center justify-center ${dims} ${ringClass}`}
      style={{ boxShadow }}
      title={name}
    >
      <TokenSprite tokenId={tokenId} color={color} size={tokenSize} />
      {frameId === 'frame_frost_crown' && (
        <span
          className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-1.5 rounded-sm bg-sky-300"
          aria-hidden="true"
        />
      )}
      {frameId === 'frame_gold_aura' && (
        <span
          className="absolute -top-1 -right-1 w-2.5 h-2.5 rotate-45 bg-amber-400"
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export function ChatEmojiSticker({
  emojiId,
  size = 44,
}: {
  emojiId: string;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#0B1120" stroke="#1E293B" strokeWidth="1.5" />
      {emojiId === 'emoji_stonks' && (
        <g>
          <path d="M10 34L19 25L25 29L37 14" stroke="#A3E635" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M29 14H37V22" stroke="#A3E635" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="19" cy="25" r="2.5" fill="#00F0FF" />
        </g>
      )}
      {emojiId === 'emoji_jackpot' && (
        <g>
          <rect x="9" y="13" width="14" height="14" rx="3" fill="#422006" stroke="#FACC15" strokeWidth="2" />
          <rect x="25" y="21" width="14" height="14" rx="3" fill="#422006" stroke="#FACC15" strokeWidth="2" />
          <circle cx="16" cy="20" r="2" fill="#FEF08A" />
          <circle cx="32" cy="28" r="2" fill="#FEF08A" />
          <path d="M29 11L31 15L35 16L31 17L29 21L27 17L23 16L27 15L29 11Z" fill="#00F0FF" />
        </g>
      )}
      {emojiId === 'emoji_bankrupt' && (
        <g>
          <circle cx="24" cy="24" r="13" fill="#3B0722" stroke="#FF2A85" strokeWidth="2.2" />
          <path d="M17 19L21 23M21 19L17 23M27 19L31 23M31 19L27 23" stroke="#FDA4AF" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18 31C20 28 28 28 30 31" stroke="#FF2A85" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
      {emojiId === 'emoji_tycoon' && (
        <g>
          <path d="M12 20L15 12L21 17L24 10L27 17L33 12L36 20H12Z" fill="#FACC15" />
          <rect x="13" y="23" width="10" height="6" rx="2" fill="#00F0FF" />
          <rect x="25" y="23" width="10" height="6" rx="2" fill="#00F0FF" />
          <path d="M19 35C22 37 26 37 29 35" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
      {emojiId === 'emoji_frost_king' && (
        <g>
          <path d="M24 9V39M9 24H39M13.5 13.5L34.5 34.5M34.5 13.5L13.5 34.5" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="24" cy="24" r="5" fill="#0C4A6E" stroke="#C084FC" strokeWidth="2" />
        </g>
      )}
    </svg>
  );
}

export function getArenaBackgroundClass(bgId: string): React.CSSProperties {
  switch (bgId) {
    case 'bg_synthwave':
      return {
        background:
          'radial-gradient(circle at 20% 10%, rgba(255,42,133,0.18), transparent 45%), radial-gradient(circle at 85% 90%, rgba(168,85,247,0.22), transparent 50%), #090616',
      };
    case 'bg_gold_vault':
      return {
        background:
          'radial-gradient(circle at 80% 15%, rgba(250,204,21,0.14), transparent 45%), radial-gradient(circle at 15% 85%, rgba(217,119,6,0.14), transparent 50%), #0C0A09',
      };
    case 'bg_aurora':
      return {
        background:
          'radial-gradient(circle at 30% 0%, rgba(56,189,248,0.2), transparent 50%), radial-gradient(circle at 80% 75%, rgba(192,132,252,0.18), transparent 50%), #060D1A',
      };
    default:
      return {
        background:
          'radial-gradient(circle at 15% 15%, rgba(0,240,255,0.12), transparent 42%), radial-gradient(circle at 88% 85%, rgba(255,42,133,0.1), transparent 45%), #07090F',
      };
  }
}
