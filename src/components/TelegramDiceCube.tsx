import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clampDieValue, DIE_YAW, handPose, planThrow, throwPose, type DiePose } from '../game/diceThrow';
import { getDiceStyleSpec, getDieFaceDataUrl } from '../game/threeDiceBuilder';

/** Where each face sits: its normal (y up) and the CSS turn that puts it there. */
const FACES: Array<{ face: number; normal: [number, number, number]; css: string }> = [
  { face: 1, normal: [0, 0, 1], css: '' },
  { face: 6, normal: [0, 0, -1], css: 'rotateX(180deg)' },
  { face: 3, normal: [1, 0, 0], css: 'rotateY(90deg)' },
  { face: 4, normal: [-1, 0, 0], css: 'rotateY(-90deg)' },
  { face: 2, normal: [0, 1, 0], css: 'rotateX(90deg)' },
  { face: 5, normal: [0, -1, 0], css: 'rotateX(-90deg)' },
];
const UP = new THREE.Vector3(0, 1, 0);
const NORMALS = FACES.map((f) => new THREE.Vector3(...f.normal));
const faceUp = (value: number) => new THREE.Quaternion().setFromUnitVectors(NORMALS[FACES.findIndex((f) => f.face === value)], UP);
/** The eye looks down at the cloth: the top face with the value is the largest. */
const VIEW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (54 * Math.PI) / 180);
const LAMP = new THREE.Vector3(-0.42, 0.85, 0.32).normalize();
/** The result may be late over the network, but not lost for good. */
const HAND_LIMIT_MS = 4000;

const restPose = (value: number, die: 0 | 1): DiePose => ({
  q: new THREE.Quaternion().setFromAxisAngle(UP, DIE_YAW[die]).multiply(faceUp(value)),
  p: new THREE.Vector3(0, 0.5, 0),
});

/**
 * A die of the flat board, drawn with CSS 3D. While `rolling` it is shaken in the hand;
 * a new `rollSeq` throws it: see diceThrow for how it moves.
 */
export const TelegramDiceCube: React.FC<{
  value: number;
  diceSkinId?: string;
  rolling?: boolean;
  rollSeq?: number;
  size?: number;
  dieIndex?: 0 | 1;
  canRoll?: boolean;
}> = ({ value, diceSkinId = 'dice_ivory', rolling = false, rollSeq = 0, size = 44, dieIndex = 0, canRoll = false }) => {
  const safeVal = clampDieValue(value);
  const spec = getDiceStyleSpec(diceSkinId);
  const edge = Math.max(22, Math.round(size * 0.76));
  const cornerRadius = Math.max(4, Math.round(edge * 0.16));
  /** Dice that give no light of their own just lie on the table. */
  const plain = spec.emissiveIntensity === 0;

  const faceUrls = useMemo(() => new Map(FACES.map((f) => [f.face, getDieFaceDataUrl(spec.id, f.face)])), [spec.id]);

  const cubeRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const shadeRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const poseRef = useRef<DiePose | null>(null);
  const seqRef = useRef(rollSeq);
  const handRef = useRef<{ from: THREE.Quaternion; since: number } | null>(null);

  const draw = (pose: DiePose) => {
    poseRef.current = pose;
    const cube = cubeRef.current;
    if (!cube) return;
    // y points down on the page: mirror the matrix and the place
    const e = new THREE.Matrix4().makeRotationFromQuaternion(VIEW.clone().multiply(pose.q)).elements;
    const at = (y: number) => new THREE.Vector3(pose.p.x, y, pose.p.z).applyQuaternion(VIEW).multiplyScalar(edge);
    const c = at(pose.p.y - 0.5);
    cube.style.transform = `matrix3d(${[e[0], -e[1], e[2], 0, -e[4], e[5], -e[6], 0, e[8], -e[9], e[10], 0, c.x, -c.y, c.z, 1].map((n) => n.toFixed(4)).join()})`;
    FACES.forEach((_, i) => {
      const shade = shadeRefs.current[i];
      if (!shade) return;
      const lit = NORMALS[i].clone().applyQuaternion(pose.q).dot(LAMP);
      shade.style.opacity = Math.max(0, Math.min(0.5, (0.8 - lit) * 0.46)).toFixed(3);
    });
    const shadow = shadowRef.current;
    if (shadow) {
      const g = at(-0.5);
      const high = Math.max(0, pose.p.y - 0.5);
      shadow.style.transform = `translate(${(g.x + edge * 0.1).toFixed(1)}px, ${(-g.y + edge * 0.02).toFixed(1)}px) scale(${(1 + high * 0.25).toFixed(3)})`;
      shadow.style.opacity = (0.62 / (1 + high * 1.1)).toFixed(3);
    }
  };

  useLayoutEffect(() => {
    const thrown = rollSeq !== seqRef.current;
    seqRef.current = rollSeq;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = poseRef.current ?? restPose(safeVal, dieIndex);
    const started = performance.now();
    let frame = 0;

    if (thrown && !still && poseRef.current) {
      handRef.current = null;
      const plan = planThrow(from, faceUp(safeVal), dieIndex);
      const roll = (now: number) => {
        const pose = throwPose(plan, now - started);
        draw(pose);
        if (!pose.done) frame = requestAnimationFrame(roll);
      };
      roll(started);
      return () => cancelAnimationFrame(frame);
    }

    // shaken until the throw comes, also a little longer than `rolling` if the network is slow
    if (rolling && !still && !handRef.current) handRef.current = { from: from.q, since: started };
    const hand = handRef.current;
    if (hand && !thrown) {
      const shake = (now: number) => {
        const ms = Math.max(0, now - hand.since);
        if (ms > HAND_LIMIT_MS) {
          handRef.current = null;
          draw(restPose(safeVal, dieIndex));
          return;
        }
        draw(handPose(hand.from, dieIndex, ms));
        frame = requestAnimationFrame(shake);
      };
      shake(started);
      return () => cancelAnimationFrame(frame);
    }

    draw(restPose(safeVal, dieIndex));
    // `draw` only reads the size of the die
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling, rollSeq, safeVal, dieIndex, edge, spec.id]);

  return (
    <div
      className="relative inline-flex items-center justify-center select-none pointer-events-none"
      style={{ width: size, height: size + 8, perspective: `${Math.round(size * 9)}px` }}
      data-testid={`tg-dice-cube-${dieIndex}`}
      data-dice-value={safeVal}
      aria-label={`Кубик ${safeVal}`}
    >
      <div
        ref={shadowRef}
        className="absolute"
        style={{
          width: edge * 1.3,
          height: edge * 1.08,
          background: 'radial-gradient(closest-side, rgba(8,4,2,0.95) 35%, rgba(8,4,2,0.5) 68%, transparent)',
        }}
      />
      <div ref={cubeRef} style={{ position: 'relative', width: edge, height: edge, transformStyle: 'preserve-3d' }}>
        {/* solid planes inside hide the gaps at the rounded corners */}
        {['', 'rotateX(90deg)', 'rotateY(90deg)'].map((turn) => (
          <div key={turn} style={{ position: 'absolute', inset: 1, borderRadius: Math.max(3, cornerRadius - 1), backgroundColor: spec.edgeHex, transform: turn || undefined }} />
        ))}
        {FACES.map(({ face, css }, i) => {
          const url = faceUrls.get(face);
          return (
            <div
              key={face}
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: cornerRadius,
                transform: `${css} translateZ(${edge / 2}px)`,
                backfaceVisibility: 'hidden',
                overflow: 'hidden',
                backgroundColor: spec.baseHex,
                border: `${plain ? 1 : 1.5}px solid ${spec.frameHex}`,
                boxShadow: !plain && canRoll ? `0 0 11px ${spec.pipGlowHex}66` : 'none',
              }}
            >
              {url && <img src={url} alt="" width={edge} height={edge} className="w-full h-full object-cover block" draggable={false} />}
              <span
                ref={(el) => {
                  shadeRefs.current[i] = el;
                }}
                className="absolute inset-0"
                style={{ backgroundColor: '#1A0D05' }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
