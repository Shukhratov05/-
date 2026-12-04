import React, { useEffect } from 'react';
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
  useEffect(() => {
    if (!combo) return;
    const t = setTimeout(onDismiss, 2600);
    return () => clearTimeout(t);
  }, [combo, onDismiss]);

  if (!combo) return null;

  const diceItem = getShopItemById(combo.diceSkinId);
  const accent = diceItem?.accentHex || '#00F0FF';
  const secondary = diceItem?.secondaryHex || '#FF2A85';
  const effectLabel = diceItem?.effectLabel || 'Плазменная волна';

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
        contained ? 'absolute pt-8' : 'fixed pt-14 sm:pt-20'
      } inset-0 z-50 flex items-start justify-center pointer-events-none px-4`}
      role="status"
      aria-live="polite"
    >
      {/* Expanding shockwave rings */}
      <div
        className="absolute w-56 h-56 rounded-full border-2 animate-shockwave"
        style={{ borderColor: accent }}
      />
      <div
        className="absolute w-40 h-40 rounded-full border-2 animate-shockwave"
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

      {/* Crisp centered announcement card */}
      <button
        type="button"
        onClick={onDismiss}
        className="pointer-events-auto relative flex flex-col items-center gap-3 px-7 py-5 rounded-2xl bg-[#0B1120]/95 border text-center shadow-2xl transition-transform duration-150 active:scale-95"
        style={{
          borderColor: accent,
          boxShadow: `0 0 40px ${accent}44`,
        }}
      >
        <div className="text-xs font-medium tracking-wide text-slate-400">
          {combo.playerName} · {diceItem?.name || 'Кубики'} · {effectLabel}
        </div>

        <div className="flex items-center gap-3">
          <NeonDiceFace value={combo.dice[0]} diceSkinId={combo.diceSkinId} size={50} />
          <NeonDiceFace value={combo.dice[1]} diceSkinId={combo.diceSkinId} size={50} />
        </div>

        <div
          className="font-display text-xl sm:text-2xl font-bold tracking-tight"
          style={{ color: accent }}
        >
          {combo.title}
        </div>
        <div className="text-sm text-slate-200 max-w-xs">{combo.subtitle}</div>
      </button>
    </div>
  );
}
