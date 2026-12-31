/**
 * The game's own icons: solid two-tone shapes cut like the pieces in the box
 * (cards, pawns, houses, dice), instead of a stock set of thin lines.
 * Both tones come from currentColor, so every style colours them itself.
 */
import React from 'react';

type IconProps = { className?: string; style?: React.CSSProperties };

function Svg({ className = 'w-5 h-5', style, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="currentColor" aria-hidden="true">
      {children}
    </svg>
  );
}
const SOFT = 0.42;

/** Two cards changing hands. */
export function TradeIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="2" y="6.2" width="9" height="12.6" rx="1.6" opacity={SOFT} transform="rotate(-8 6.5 12.5)" />
      <rect x="13" y="5.2" width="9" height="12.6" rx="1.6" transform="rotate(8 17.5 11.5)" />
      <path d="M8.2 1.6h5.1V.2l3.1 2.4-3.1 2.4V3.6H8.2zM15.8 20.4h-5.1V19l-3.1 2.4 3.1 2.4v-1.4h5.1z" />
    </Svg>
  );
}

/** A street's card with its house. */
export function DeedsIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="6.4" y="1.8" width="13" height="17" rx="1.7" opacity={SOFT} transform="rotate(7 13 10)" />
      <path
        fillRule="evenodd"
        d="M4.7 4.2h11c.9 0 1.7.8 1.7 1.7v14.4c0 .9-.8 1.7-1.7 1.7h-11C3.8 22 3 21.2 3 20.3V5.9c0-.9.8-1.7 1.7-1.7ZM4.6 7.8v1.3h11.2V7.8ZM10.2 11l-4.7 3.9h1.2v4.3h7v-4.3h1.2Z"
      />
    </Svg>
  );
}

/** Two pawns. */
export function PawnsIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path
        opacity={SOFT}
        d="M16.4 3.6a3.2 3.2 0 0 1 2 5.7h1.2v1.6h-1.1c.2 3.2 1 5.3 2.5 7.2h.6v2.5h-7.4l-3.6-8.7h1.6V9.3h1.2a3.2 3.2 0 0 1 3-5.7Z"
      />
      <path d="M8.8 2a3.7 3.7 0 0 1 2.3 6.6h1.4v1.9h-1.3c.2 3.7 1.2 6.1 2.9 8.3h.9V22H2.6v-3.2h.9c1.7-2.2 2.7-4.6 2.9-8.3H5.1V8.6h1.4A3.7 3.7 0 0 1 8.8 2Z" />
    </Svg>
  );
}

/** The match's record: an open book. */
export function ChronicleIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path opacity={SOFT} d="M12.7 5.6C15 4 18.2 3.6 21 4.2c.6.1 1 .6 1 1.2v12.4c0 .8-.7 1.3-1.5 1.2-2.7-.4-5.3.1-7.8 1.6Z" />
      <path
        fillRule="evenodd"
        d="M11.3 5.6C9 4 5.8 3.6 3 4.2c-.6.1-1 .6-1 1.2v12.4c0 .8.7 1.3 1.5 1.2 2.7-.4 5.3.1 7.8 1.6ZM4.2 7.5c1.8-.2 3.4 0 4.9.6v1.5c-1.5-.6-3.1-.8-4.9-.6Zm0 3.7c1.8-.2 3.4 0 4.9.6v1.5c-1.5-.6-3.1-.8-4.9-.6Z"
      />
    </Svg>
  );
}

/** A pair of dice. */
export function DicePairIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path
        fillRule="evenodd"
        opacity={0.62}
        d="M13.1 2.3 20.3 4c1 .2 1.6 1.2 1.4 2.2L20 13.4c-.2 1-1.2 1.6-2.2 1.4l-1.5-.4v-3.1a3 3 0 0 0-3-3h-3l1-4.6c.2-1 1.2-1.6 1.8-1.4Zm3.5 3.3a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"
      />
      <path
        fillRule="evenodd"
        d="M4 9.8h9.3c1 0 1.8.8 1.8 1.8v9c0 1-.8 1.8-1.8 1.8H4c-1 0-1.8-.8-1.8-1.8v-9c0-1 .8-1.8 1.8-1.8Zm1.9 2.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm5.5 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm-5.5 5.5a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Zm5.5 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"
      />
    </Svg>
  );
}

/** The auctioneer's hammer. */
export function GavelIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path opacity={SOFT} d="M12.9 11.3 21.6 20c.8.8-1.3 2.9-2.1 2.1l-8.7-8.7ZM2.5 19.6h9.3v2.6H2.5z" />
      <path d="m11.3 1.7 7 7c.8.8.8.8.2 1.4l-1 .9-1.1-.1-4.6 4.6.1 1.1-.9.9c-.6.6-.8.6-1.4 0l-7-7c-.6-.6-.6-.8 0-1.4l.9-.9 1.1.1L9.2 3.7l-.1-1.1.9-.9c.5-.6.7-.600 1.3 0Z" />
    </Svg>
  );
}

/** The bank: pledges and debts. */
export function BankIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path opacity={SOFT} d="M4.3 10.6h3v7h-3zM10.5 10.6h3v7h-3zM16.7 10.6h3v7h-3z" />
      <path fillRule="evenodd" d="M12 1.9 22 7.4v2H2v-2Zm0 3.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6ZM3 18.6h18v1.3h1v2.2H2v-2.2h1Z" />
    </Svg>
  );
}

/** A house going up. */
export function BuildIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path opacity={SOFT} d="M4.8 11.3h11.4v10.3H4.8z" />
      <path d="M10.5 3.3 20 11.4l-1.5 1.7-8-6.8-8 6.8L1 11.4Z" />
      <path d="M17 14.7h2.6v-2.6h2v2.6H24v2h-2.4v2.6h-2v-2.6H17zM8.7 15.2h3.6v6.4H8.7z" />
    </Svg>
  );
}

/** Buying a street back from the bank. */
export function KeyIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path opacity={SOFT} d="m10.8 11.2 9.4 9.4-1.6 1.6-2-2-1.5 1.5-1.9-1.9 1.5-1.5-1.4-1.4-1.8 1.8-1.9-1.9 1.8-1.8-2.2-2.2Z" />
      <path fillRule="evenodd" d="M7.7 1.8a5.9 5.9 0 1 1 0 11.8 5.9 5.9 0 0 1 0-11.8Zm-1.3 3a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Z" />
    </Svg>
  );
}

/** The rules of the match: a scroll. */
export function RulesIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path fillRule="evenodd" d="M5 2.5h11.6c1.3 0 2.4 1.1 2.4 2.4v11.2H8.4v3.1a2.4 2.4 0 0 1-4.8 0V3.9c0-.8.6-1.4 1.4-1.4Zm2 4v1.6h8.6V6.5Zm0 4v1.6h8.6v-1.6Z" />
      <path opacity={SOFT} d="M10 17.7h12v1.5a2.4 2.4 0 0 1-2.4 2.4H8.9A4 4 0 0 0 10 19Z" />
    </Svg>
  );
}

/** The shop: a bag with a tag. */
export function BagIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path opacity={0.62} d="M12 1.8a4.6 4.6 0 0 1 4.6 4.6v1.3h-2.3V6.4a2.3 2.3 0 0 0-4.6 0v1.3H7.4V6.4A4.6 4.6 0 0 1 12 1.8Z" />
      <path fillRule="evenodd" d="M4.5 7.7h15c.7 0 1.2.5 1.3 1.2l.9 11.2c.1 1.1-.8 2.1-1.9 2.1H4.2c-1.1 0-2-1-1.9-2.1l.9-11.2c.1-.7.6-1.2 1.3-1.2ZM8 10.6v1.2a4 4 0 0 0 8 0v-1.2h-1.8v1.2a2.2 2.2 0 0 1-4.4 0v-1.2Z" />
    </Svg>
  );
}

/** The leaders' cup. */
export function CupIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path opacity={0.62} d="M2 4.2h4.2v2.2H4.3c.1 2.1 1 3.4 2.9 3.9l.7 2.3C4.2 12.1 2 9.4 2 5.3ZM22 4.2h-4.2v2.2h1.9c-.1 2.1-1 3.4-2.9 3.9l-.7 2.3c3.7-.5 5.9-3.2 5.9-7.3Z" />
      <path d="M6.4 2h11.2v6.7c0 3.5-1.7 5.7-4.3 6.4v2.6h2.9c.7 0 1.2.5 1.2 1.2V22H6.6v-3.1c0-.7.5-1.2 1.2-1.2h2.9v-2.6C8.1 14.4 6.4 12.2 6.4 8.7Z" />
    </Svg>
  );
}

/** Daily rewards: a box with a ribbon. */
export function GiftIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3.2 12.6h7.5V22H4.9c-.9 0-1.7-.8-1.7-1.7ZM13.3 12.6h7.5v7.7c0 .9-.8 1.7-1.7 1.7h-5.8ZM2 7.4h8.7V11H2ZM13.3 7.4H22V11h-8.7Z" />
      <path opacity={0.62} d="M11.9 5.9C11 3.2 9.5 1.8 7.7 1.8a2.5 2.5 0 0 0-2.5 2.5c0 .6.2 1.2.6 1.6h2.7c-.7-.2-1.1-.8-1.1-1.4 0-.5.3-.8.8-.8.9 0 1.6.8 2.1 2.2ZM12.1 5.9c.9-2.7 2.4-4.1 4.2-4.1a2.5 2.5 0 0 1 2.5 2.5c0 .6-.2 1.2-.6 1.6h-2.7c.7-.2 1.1-.8 1.1-1.4 0-.5-.3-.8-.8-.8-.9 0-1.6.8-2.1 2.2Z" />
    </Svg>
  );
}

/** A green house as it stands on the board. */
export function HouseMark({ size = 9 }: { size?: number }) {
  return (
    <svg viewBox="0 0 10 10" width={size} height={size} aria-hidden="true" className="shrink-0">
      <path d="M5 .6 9.6 4.7V9.5H.4V4.7Z" fill="#2F8F57" />
      <path d="M5 .6 9.6 4.7H.4Z" fill="#1F6B40" />
    </svg>
  );
}

/** A red hotel. */
export function HotelMark({ size = 11 }: { size?: number }) {
  return (
    <svg viewBox="0 0 14 10" width={size * 1.4} height={size} aria-hidden="true" className="shrink-0">
      <path d="M3 .6h8l2.6 3.6v5.3H.4V4.2Z" fill="#C23B2E" />
      <path d="M3 .6h8l2.6 3.6H.4Z" fill="#8F241A" />
      <path d="M2.6 5.7h1.6v1.6H2.6zM6.2 5.7h1.6v1.6H6.2zM9.8 5.7h1.6v1.6H9.8z" fill="#F6ECD7" />
    </svg>
  );
}

/** The treasury's chest. */
export function ChestMark(p: IconProps) {
  return (
    <Svg {...p}>
      <path opacity={0.62} d="M5.6 4.5h12.8A3.6 3.6 0 0 1 22 8.1v2.4H2V8.1a3.6 3.6 0 0 1 3.6-3.6Z" />
      <path fillRule="evenodd" d="M2 11.7h6.9v1.4c0 .9.7 1.6 1.6 1.6h3c.9 0 1.6-.7 1.6-1.6v-1.4H22v7c0 .8-.600 1.4-1.4 1.4H3.4c-.8 0-1.4-.6-1.4-1.4Zm8.4-1.7h3.2v3.2h-3.2Z" />
    </Svg>
  );
}

/** What is printed in the corners of the board. */
export function CornerMark({ kind, size, ink }: { kind: string; size: number; ink: string }) {
  if (size < 10) return null;
  const box = { width: size, height: size };
  switch (kind) {
    case 'corner_go':
      return (
        <svg viewBox="0 0 24 24" style={box} aria-hidden="true">
          <path d="M1.5 12 9.5 4.5v4.7h13v5.6h-13v4.7Z" fill="#B8372C" />
        </svg>
      );
    case 'corner_parking':
      return (
        <svg viewBox="0 0 24 24" style={box} aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="4" fill="#2F5C9E" />
          <path fillRule="evenodd" d="M8 5.5h5.2a4.1 4.1 0 0 1 0 8.2h-2.4v4.8H8Zm2.8 2.5v3.2h2.1a1.6 1.6 0 0 0 0-3.2Z" fill="#FFF7E6" />
        </svg>
      );
    case 'corner_jail':
      return (
        <svg viewBox="0 0 24 24" style={box} aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="2" fill="#D9772F" opacity="0.32" />
          <path d="M2 2h20v2.6H2zM2 19.4h20V22H2zM5 4h2.2v16H5zM9 4h2.2v16H9zM13 4h2.2v16H13zM17 4h2.2v16H17z" fill={ink} />
        </svg>
      );
    default:
      // the arrest: a road sign everyone knows
      return (
        <svg viewBox="0 0 24 24" style={box} aria-hidden="true">
          <circle cx="12" cy="12" r="10.5" fill="#B8372C" />
          <path d="M5.5 9.6h13v4.8h-13z" fill="#FFF7E6" />
        </svg>
      );
  }
}
