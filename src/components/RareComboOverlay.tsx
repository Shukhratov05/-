import React, { useEffect, useRef } from 'react';
import { getShopItemById } from '../game/catalog';
import type { RareComboInfo } from '../game/types';
import { NeonDiceFace } from './IconsAndSprites';

export function RareComboOverlay({
  combo,
  onDismiss,
  contained = false,
}: {
  combo: RareComboInfo | null;
  onDismiss: () => void;
  contained?: boolean;
}) {
  // Keep the latest callback in a ref: parents re-render often, and a new
  // callback must not restart the timer (the banner would never go away).
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  useEffect(() => {
    if (!combo) return;
    const t = setTimeout(() => dismissRef.current(), 2000);
    return () => clearTimeout(t);
  }, [combo]);

  if (!combo) return null;

  const diceItem = getShopItemById(combo.diceSkinId);
  const accent = diceItem?.accentHex || '#00F0FF';
  const secondary = diceItem?.secondaryHex || '#FF2A85';

  const particlePositions = [
    { x: -120, y: -70, delay: '0ms' },
    { x: 130, y: -60, delay: '60ms' },
    { x: -95, y: 78, delay: '110ms' },
    { x: 115, y: 72, delay: '140ms' },
    { x: 0, y: -105, delay: '40ms' },
    { x: -145, y: 8, delay: '80ms' },
    { x: 148, y: 10, delay: '120ms' },
  ];

  return (
    <div
      className={`${
        contained ? 'absolute pt-8' : 'fixed pt-[150px] sm:pt-[96px] lg:pt-[108px]'
      } inset-0 z-50 flex items-start justify-center pointer-events-none px-4`}
      role="status"
      aria-live="polite"
    >
      {/* Expanding shockwave rings */}
      <div
        className="absolute w-40 h-40 rounded-full border-2 animate-shockwave"
        style={{ borderColor: accent }}
      />
      <div
        className="absolute w-28 h-28 rounded-full border-2 animate-shockwave"
        style={{ borderColor: secondary, animationDelay: '120ms' }}
      />

      {/* Directional burst particles */}
      {particlePositions.map((pt, idx) => (
        <span
          key={idx}
          className="absolute w-2.5 h-2.5 rounded-sm animate-coin-rise"
          style={{
            backgroundColor: idx % 2 === 0 ? accent : secondary,
            transform: `translate(${pt.x}px, ${pt.y}px)`,
            animationDelay: pt.delay,
            boxShadow: `0 0 12px ${accent}`,
          }}
        />
      ))}

      {/* Compact banner: never hides the board for long */}
      <button
        type="button"
        onClick={onDismiss}
        className="pointer-events-auto relative flex items-center gap-3 pl-3 pr-4 py-2 rounded-2xl bg-[#0B1120]/95 border text-left shadow-2xl transition-transform duration-150 active:scale-95 max-w-sm w-full animate-pop-in"
        style={{
          borderColor: accent,
          boxShadow: `0 0 28px ${accent}44`,
        }}
      >
        <div className="flex items-center gap-1 shrink-0">
          <NeonDiceFace value={combo.dice[0]} diceSkinId={combo.diceSkinId} size={30} />
          <NeonDiceFace value={combo.dice[1]} diceSkinId={combo.diceSkinId} size={30} />
        </div>
        <div className="min-w-0">
          <div
            className="font-display text-base font-bold tracking-tight leading-tight truncate"
            style={{ color: accent }}
          >
            {combo.title}
          </div>
          <div className="text-[11px] text-slate-300 leading-tight truncate">
            {combo.playerName} · {combo.subtitle}
          </div>
        </div>
      </button>
    </div>
  );
}
