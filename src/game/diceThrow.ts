/**
 * How a die moves, for the flat board and the 3D one alike. Space: y up, the player at
 * +z, lengths in edges of the die. It is thrown away from the player, turns about one
 * level axis, lands, bounces, rolls over its edges and drops flat with the value on top.
 *
 * The path is built backwards from the final pose, so the turning always agrees with the
 * way the die travels; whatever it looked like before blends in while it is in the air.
 */
import * as THREE from 'three';
import { DICE_MS } from './pacing';

export interface DiePose {
  q: THREE.Quaternion;
  /** Centre of the die; at rest (0, 0.5, 0). */
  p: THREE.Vector3;
}

const UP = new THREE.Vector3(0, 1, 0);
const HALF_TURN_OVER_EDGE = Math.PI / 4;
/** The two dice lie at slightly different angles, and so fly slightly apart. */
export const DIE_YAW: readonly [number, number] = [-0.3, 0.38];
const SPIN_IN_HAND = 11;
const HAND_MS = 180;

export function clampDieValue(value: number): 1 | 2 | 3 | 4 | 5 | 6 {
  return Math.max(1, Math.min(6, Math.round(Number.isFinite(value) ? value : 1))) as 1 | 2 | 3 | 4 | 5 | 6;
}

const headingOf = (die: 0 | 1) => new THREE.Vector3(0, 0, -1).applyAxisAngle(UP, DIE_YAW[die]);
/** A wheel rolling along `heading` turns about this axis; it is parallel to an edge of the lying die. */
const axisOf = (heading: THREE.Vector3) => UP.clone().cross(heading).normalize();

/** Half the height the turned cube takes up: its centre can never be lower than this. */
export function supportHeight(q: THREE.Quaternion): number {
  const e = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;
  return (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])) / 2;
}

/** The die in the hand: lifted towards the player and turning until the result is known. */
export function handPose(from: THREE.Quaternion, die: 0 | 1, ms: number): DiePose {
  const heading = headingOf(die);
  const lift = Math.min(1, ms / HAND_MS);
  const ease = lift * (2 - lift);
  const q = new THREE.Quaternion().setFromAxisAngle(axisOf(heading), (ms / 1000) * SPIN_IN_HAND * ease).multiply(from);
  const shake = Math.sin(ms / 45 + die * 2) * 0.07 * ease;
  const p = heading.multiplyScalar(-1.9 * ease);
  p.y = 0.5 + (1.15 + shake) * ease;
  return { q, p };
}

export interface ThrowPlan {
  end: THREE.Quaternion;
  axis: THREE.Vector3;
  heading: THREE.Vector3;
  /** Angle still to roll at the start. */
  turn: number;
  /** What the start pose differs by from the path built backwards. */
  offQ: THREE.Quaternion;
  offP: THREE.Vector3;
  ms: number;
}

const rolledBack = (plan: Pick<ThrowPlan, 'axis' | 'end'>, angle: number) =>
  new THREE.Quaternion().setFromAxisAngle(plan.axis, -angle).multiply(plan.end);

/** Edges left to travel: rolling on the cloth covers one per quarter turn, flying spins faster. */
const distanceLeft = (angle: number) => {
  const quarters = angle / (Math.PI / 2);
  return quarters <= 1.5 ? quarters : 1.5 + (quarters - 1.5) * 0.22;
};

function bounce(u: number): number {
  if (u < 0.34) return 1.1 * (1 - (u / 0.34) ** 2);
  const hop = (a: number, b: number, h: number) => (u > a && u < b ? h * 4 * ((u - a) / (b - a)) * (1 - (u - a) / (b - a)) : 0);
  return hop(0.34, 0.58, 0.26) + hop(0.58, 0.72, 0.06);
}

/** It slows down until it balances on an edge, then falls over onto its face. */
function angleLeft(turn: number, u: number): number {
  const tip = 0.8;
  if (u >= tip) return HALF_TURN_OVER_EDGE * (1 - ((u - tip) / (1 - tip)) ** 2);
  return HALF_TURN_OVER_EDGE + (turn - HALF_TURN_OVER_EDGE) * (1 - u / tip) ** 2;
}

/** `faceUp` turns the die so that its value is on top (any yaw). */
export function planThrow(from: DiePose, faceUp: THREE.Quaternion, die: 0 | 1): ThrowPlan {
  const heading = headingOf(die);
  const axis = axisOf(heading);
  let best: { end: THREE.Quaternion; turn: number; offQ: THREE.Quaternion; miss: number } | null = null;
  // the same number can lie in four ways: take the one the die is already close to
  for (let k = 0; k < 4; k++) {
    const end = new THREE.Quaternion().setFromAxisAngle(UP, DIE_YAW[die] + (k * Math.PI) / 2).multiply(faceUp);
    for (let deg = 360; deg < 540; deg += 15) {
      const turn = (deg * Math.PI) / 180;
      const offQ = from.q.clone().multiply(rolledBack({ axis, end }, turn).invert());
      const miss = offQ.angleTo(new THREE.Quaternion());
      if (!best || miss < best.miss) best = { end, turn, offQ, miss };
    }
  }
  const { end, turn, offQ } = best!;
  const start = pathPoint({ axis, end, heading, turn }, 0);
  return { end, axis, heading, turn, offQ, offP: from.p.clone().sub(start), ms: DICE_MS - (die === 0 ? 110 : 0) };
}

function pathPoint(plan: Pick<ThrowPlan, 'axis' | 'end' | 'heading' | 'turn'>, u: number): THREE.Vector3 {
  const angle = angleLeft(plan.turn, u);
  const p = plan.heading.clone().multiplyScalar(-distanceLeft(angle));
  p.y = supportHeight(rolledBack(plan, angle)) + bounce(u);
  return p;
}

export function throwPose(plan: ThrowPlan, ms: number): DiePose & { done: boolean } {
  const u = Math.max(0, Math.min(1, ms / plan.ms));
  if (u >= 1) return { q: plan.end.clone(), p: new THREE.Vector3(0, 0.5, 0), done: true };
  const air = Math.min(1, u / 0.34);
  const left = 1 - air * air * (3 - 2 * air);
  const q = new THREE.Quaternion().slerp(plan.offQ, left).multiply(rolledBack(plan, angleLeft(plan.turn, u)));
  const p = pathPoint(plan, u).addScaledVector(plan.offP, left);
  p.y = Math.max(p.y, supportHeight(q));
  return { q, p, done: false };
}
