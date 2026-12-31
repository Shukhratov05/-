import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  advanceCubeRollRotation,
  clampDieValue,
  CUBE_FACE_VALUES,
  cubeFaceShade,
  CubeEulerDeg,
  getTargetCubeRotationDeg,
} from '../game/diceCubeMath';
import { getDiceStyleSpec, getDieFaceDataUrl } from '../game/threeDiceBuilder';

type MotionPhase = 'idle' | 'launch' | 'land' | 'full';

export const TelegramDiceCube: React.FC<{
  value: number;
  diceSkinId?: string;
  rolling?: boolean;
  rollSeq?: number;
  size?: number;
  dieIndex?: 0 | 1;
  canRoll?: boolean;
}> = ({
  value,
  diceSkinId = 'dice_ivory',
  rolling = false,
  rollSeq = 0,
  size = 44,
  dieIndex = 0,
  canRoll = false,
}) => {
  const safeVal = clampDieValue(value);
  const spec = getDiceStyleSpec(diceSkinId);
  const cubeSize = Math.max(24, Math.round(size * 0.78));
  const half = cubeSize / 2;
  const cornerRadius = Math.max(4, Math.round(cubeSize * 0.16));

  // Pre-render all 6 engraved skin face PNGs synchronously (cached per skin+face)
  const faceUrls = useMemo(() => {
    const map: Record<number, string | null> = {};
    for (const f of CUBE_FACE_VALUES) {
      map[f] = getDieFaceDataUrl(spec.id, f);
    }
    return map;
  }, [spec.id]);

  const [rot, setRot] = useState<CubeEulerDeg>(() => getTargetCubeRotationDeg(safeVal));
  const [phase, setPhase] = useState<MotionPhase>('idle');
  const [transitionMs, setTransitionMs] = useState<number>(420);
  const [transitionTiming, setTransitionTiming] = useState<string>(
    'cubic-bezier(0.22, 1.18, 0.36, 1)'
  );
  const [impactGlow, setImpactGlow] = useState(false);

  const prevRollingRef = useRef(rolling);
  const prevRollSeqRef = useRef(rollSeq);
  const wasRollingRecentlyRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const clearMotionTimers = () => {
    for (const t of timersRef.current) {
      window.clearTimeout(t);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearMotionTimers();
  }, []);

  useEffect(() => {
    const prevRolling = prevRollingRef.current;
    const prevSeq = prevRollSeqRef.current;
    prevRollingRef.current = rolling;
    prevRollSeqRef.current = rollSeq;

    // 1. Launch phase: player initiated a roll -> jump upward and spin rapidly in mid-air
    if (rolling && !prevRolling) {
      clearMotionTimers();
      wasRollingRecentlyRef.current = true;
      setPhase('launch');
      setTransitionMs(540);
      setTransitionTiming('cubic-bezier(0.25, 0.55, 0.45, 0.96)');
      setRot((cur) => ({
        rx: cur.rx + 540,
        ry: cur.ry + (dieIndex === 0 ? 720 : -720),
        rz: cur.rz + (dieIndex === 0 ? 270 : -270),
      }));
      return;
    }

    // 2. Landing phase after launch (or value/rollSeq commit right as rolling finishes)
    if (!rolling && prevRolling) {
      clearMotionTimers();
      wasRollingRecentlyRef.current = false;
      setPhase('land');
      setTransitionMs(420);
      setTransitionTiming('cubic-bezier(0.22, 1.24, 0.36, 1)');
      setRot((cur) => advanceCubeRollRotation(cur, safeVal, dieIndex, 1));
      setImpactGlow(true);
      timersRef.current.push(
        window.setTimeout(() => setImpactGlow(false), 380),
        window.setTimeout(() => setPhase('idle'), 500)
      );
      return;
    }

    // 3. Direct rollSeq change without prior rolling=true (e.g. bot roll or remote WS roll)
    if (rollSeq !== prevSeq && !rolling) {
      clearMotionTimers();
      if (wasRollingRecentlyRef.current) {
        wasRollingRecentlyRef.current = false;
        setPhase('land');
        setTransitionMs(420);
        setTransitionTiming('cubic-bezier(0.22, 1.24, 0.36, 1)');
        setRot((cur) => advanceCubeRollRotation(cur, safeVal, dieIndex, 1));
        setImpactGlow(true);
        timersRef.current.push(
          window.setTimeout(() => setImpactGlow(false), 380),
          window.setTimeout(() => setPhase('idle'), 500)
        );
      } else {
        setPhase('full');
        setTransitionMs(650);
        setTransitionTiming('cubic-bezier(0.2, 1.16, 0.32, 1)');
        setRot((cur) => advanceCubeRollRotation(cur, safeVal, dieIndex, 2));
        timersRef.current.push(
          window.setTimeout(() => setImpactGlow(true), 390),
          window.setTimeout(() => setImpactGlow(false), 740),
          window.setTimeout(() => setPhase('idle'), 760)
        );
      }
      return;
    }

    // 4. Value synced externally while idle (e.g. skin change or state hydration)
    if (!rolling && phase === 'idle') {
      setRot((cur) => {
        const mod = (n: number) => ((n % 360) + 360) % 360;
        const target = getTargetCubeRotationDeg(safeVal);
        if (
          mod(cur.rx) === mod(target.rx) &&
          mod(cur.ry) === mod(target.ry) &&
          mod(cur.rz) === mod(target.rz)
        ) {
          return cur;
        }
        return advanceCubeRollRotation(cur, safeVal, dieIndex, 1);
      });
    }
  }, [rolling, rollSeq, safeVal, dieIndex]);

  const outerMotionClass =
    phase === 'launch'
      ? 'animate-tg-dice-launch'
      : phase === 'land'
      ? 'animate-tg-dice-land'
      : phase === 'full'
      ? 'animate-tg-dice-full'
      : canRoll
      ? 'animate-tg-dice-ready'
      : '';

  const shadowMotionClass =
    phase === 'launch'
      ? 'animate-tg-shadow-air'
      : phase === 'land'
      ? 'animate-tg-shadow-land'
      : phase === 'full'
      ? 'animate-tg-shadow-full'
      : '';

  // Subtle presentation isometric tilt so 3D depth & beveled edges are always visible at rest
  const restingTiltX = dieIndex === 0 ? -24 : -22;
  const restingTiltY = dieIndex === 0 ? 24 : -30;
  /** Dice that give no light of their own just lie on the table. */
  const plain = spec.emissiveIntensity === 0;

  const faceConfigs: Array<{ face: number; transform: string }> = [
    { face: 1, transform: `translateZ(${half}px)` },
    { face: 6, transform: `rotateX(180deg) translateZ(${half}px)` },
    { face: 3, transform: `rotateY(90deg) translateZ(${half}px)` },
    { face: 4, transform: `rotateY(-90deg) translateZ(${half}px)` },
    { face: 2, transform: `rotateX(90deg) translateZ(${half}px)` },
    { face: 5, transform: `rotateX(-90deg) translateZ(${half}px)` },
  ];

  const boxGlow =
    !plain && (impactGlow || canRoll || phase !== 'idle')
      ? `0 0 ${impactGlow ? 18 : 11}px ${spec.pipGlowHex}${impactGlow ? 'cc' : '66'}`
      : 'none';

  return (
    <div
      className="relative inline-flex flex-col items-center justify-center select-none pointer-events-none"
      style={{
        width: size,
        height: size + 8,
        perspective: `${Math.round(size * 6.8)}px`,
      }}
      data-testid={`tg-dice-cube-${dieIndex}`}
      data-dice-phase={phase}
      data-dice-value={safeVal}
      aria-label={`Кубик ${safeVal}`}
    >
      {/* Dynamic floor shadow / impact ring */}
      <div
        className={`absolute bottom-0.5 rounded-full transition-colors duration-200 ${shadowMotionClass}`}
        style={{
          width: Math.round(cubeSize * 0.96),
          height: Math.max(6, Math.round(cubeSize * 0.24)),
          background:
            !plain && (impactGlow || canRoll)
              ? `radial-gradient(ellipse at center, ${spec.pipGlowHex}99 0%, rgba(2,6,23,0.75) 60%, transparent 100%)`
              : 'radial-gradient(ellipse at center, rgba(2,6,23,0.85) 0%, rgba(2,6,23,0.35) 60%, transparent 100%)',
          filter: 'blur(2px)',
          opacity: phase === 'idle' ? 0.5 : undefined,
        }}
      />

      {/* Animated Telegram-style jump/drop/rebound stage */}
      <div
        className={`relative flex items-center justify-center ${outerMotionClass}`}
        style={{
          width: cubeSize,
          height: cubeSize,
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Resting 3D presentation tilt wrapper */}
        <div
          style={{
            width: cubeSize,
            height: cubeSize,
            transformStyle: 'preserve-3d',
            transform: `rotateX(${restingTiltX}deg) rotateY(${restingTiltY}deg)`,
          }}
        >
          {/* Rotating 6-sided 3D cube */}
          <div
            style={{
              position: 'relative',
              width: cubeSize,
              height: cubeSize,
              transformStyle: 'preserve-3d',
              transform: `rotateX(${rot.rx}deg) rotateY(${rot.ry}deg) rotateZ(${rot.rz}deg)`,
              transition: `transform ${transitionMs}ms ${transitionTiming}`,
            }}
          >
            {/* Internal solid cross-planes prevent tiny rounded-corner seams during 3D spin */}
            <div
              style={{
                position: 'absolute',
                inset: 1,
                borderRadius: Math.max(3, cornerRadius - 1),
                backgroundColor: spec.edgeHex,
                transform: 'rotateX(0deg)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 1,
                borderRadius: Math.max(3, cornerRadius - 1),
                backgroundColor: spec.edgeHex,
                transform: 'rotateX(90deg)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 1,
                borderRadius: Math.max(3, cornerRadius - 1),
                backgroundColor: spec.edgeHex,
                transform: 'rotateY(90deg)',
              }}
            />

            {/* 6 engraved cube faces */}
            {faceConfigs.map(({ face, transform }) => {
              const url = faceUrls[face];
              return (
                <div
                  key={face}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: cornerRadius,
                    transform,
                    backfaceVisibility: 'hidden',
                    overflow: 'hidden',
                    backgroundColor: spec.baseHex,
                    border: `${plain ? 1 : 1.5}px solid ${spec.frameHex}`,
                    boxShadow: boxGlow,
                  }}
                >
                  {url ? (
                    <img
                      src={url}
                      alt=""
                      width={cubeSize}
                      height={cubeSize}
                      className="w-full h-full object-cover block"
                      draggable={false}
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center font-black text-xs"
                      style={{ color: spec.pipHex }}
                    >
                      {face}
                    </div>
                  )}
                  {(() => {
                    const shade = cubeFaceShade(face, rot, { x: restingTiltX, y: restingTiltY });
                    return (
                      <span
                        className="absolute inset-0"
                        style={{
                          backgroundColor: shade < 0 ? '#1A0D05' : '#FFFFFF',
                          opacity: Math.abs(shade) * 1.6,
                          transition: `opacity ${transitionMs}ms ease-out`,
                        }}
                      />
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
