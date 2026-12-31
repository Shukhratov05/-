/**
 * Pure CSS 3D cube rotation & cumulative spin math for Telegram-style animated 2D dice.
 * Cube face placement (with front face at +Z):
 *   1 -> Front (+Z)   : translateZ(half)
 *   6 -> Back (-Z)    : rotateY(180deg) translateZ(half)
 *   3 -> Right (+X)   : rotateY(90deg) translateZ(half)
 *   4 -> Left (-X)    : rotateY(-90deg) translateZ(half)
 *   2 -> Top (-Y)     : rotateX(90deg) translateZ(half)
 *   5 -> Bottom (+Y)  : rotateX(-90deg) translateZ(half)
 * Opposite faces always sum to 7: 1<->6, 2<->5, 3<->4.
 */

export interface CubeEulerDeg {
  rx: number;
  ry: number;
  rz: number;
}

export const CUBE_FACE_VALUES: readonly [1, 2, 3, 4, 5, 6] = [1, 2, 3, 4, 5, 6];

export function clampDieValue(value: number): 1 | 2 | 3 | 4 | 5 | 6 {
  const n = Math.round(Number.isFinite(value) ? value : 1);
  if (n <= 1) return 1;
  if (n >= 6) return 6;
  return n as 1 | 2 | 3 | 4 | 5 | 6;
}

/**
 * Returns the base Euler rotation (degrees) that brings `value` (1..6) to face the viewer (+Z).
 */
export function getTargetCubeRotationDeg(value: number): CubeEulerDeg {
  switch (clampDieValue(value)) {
    case 1:
      return { rx: 0, ry: 0, rz: 0 };
    case 2:
      return { rx: -90, ry: 0, rz: 0 };
    case 3:
      return { rx: 0, ry: -90, rz: 0 };
    case 4:
      return { rx: 0, ry: 90, rz: 0 };
    case 5:
      return { rx: 90, ry: 0, rz: 0 };
    case 6:
      return { rx: 180, ry: 0, rz: 0 };
  }
}

/**
 * Advances cumulative rotation monotonically forward so the die tumbles rapidly in 3D space
 * without ever spinning backwards when transitioning between arbitrary faces.
 */
export function advanceCubeRollRotation(
  current: CubeEulerDeg,
  targetValue: number,
  dieIndex: 0 | 1,
  extraSpins = 2
): CubeEulerDeg {
  const target = getTargetCubeRotationDeg(targetValue);
  const spins = Math.max(1, Math.round(extraSpins));

  const advanceAxis = (curDeg: number, targetModDeg: number, minCycles: number, dir: 1 | -1): number => {
    const normalizedTarget = ((targetModDeg % 360) + 360) % 360;
    const baseCycle = Math.floor(curDeg / 360) * 360;
    let candidate = baseCycle + normalizedTarget;
    if (dir > 0) {
      while (candidate <= curDeg + minCycles * 360 - 120) {
        candidate += 360;
      }
    } else {
      while (candidate >= curDeg - minCycles * 360 + 120) {
        candidate -= 360;
      }
    }
    return candidate;
  };

  // Die 0 spins positively on X/Y, Die 1 reverses Y so paired throws look organic
  const dirX: 1 | -1 = 1;
  const dirY: 1 | -1 = dieIndex === 0 ? 1 : -1;
  const dirZ: 1 | -1 = dieIndex === 0 ? 1 : -1;

  return {
    rx: advanceAxis(current.rx, target.rx, spins, dirX),
    ry: advanceAxis(current.ry, target.ry, spins, dirY),
    rz: advanceAxis(current.rz, target.rz, Math.max(1, spins - 1), dirZ),
  };
}

/** Outward normal of each face in the cube's own space (CSS axes: y points down). */
const FACE_NORMALS: Record<number, [number, number, number]> = {
  1: [0, 0, 1],
  6: [0, 0, -1],
  3: [1, 0, 0],
  4: [-1, 0, 0],
  2: [0, -1, 0],
  5: [0, 1, 0],
};

/**
 * Shade of a face at rest, for a lamp above and to the left: negative is darker, positive lighter.
 * `tilt` is the wrapper's presentation turn around X, then Y.
 */
export function cubeFaceShade(face: number, rot: CubeEulerDeg, tilt: { x: number; y: number }): number {
  let [x, y, z] = FACE_NORMALS[face] ?? FACE_NORMALS[1];
  const turn = (a: number, b: number, deg: number): [number, number] => {
    const c = Math.cos((deg * Math.PI) / 180);
    const s = Math.sin((deg * Math.PI) / 180);
    return [a * c - b * s, a * s + b * c];
  };
  // CSS "rotateX(tx) rotateY(ty) rotateX(rx) rotateY(ry) rotateZ(rz)" applies right to left
  [x, y] = turn(x, y, rot.rz);
  [z, x] = turn(z, x, rot.ry);
  [y, z] = turn(y, z, rot.rx);
  [z, x] = turn(z, x, tilt.y);
  [y, z] = turn(y, z, tilt.x);
  const lit = x * -0.35 + y * -0.6 + z * 0.72; // towards the lamp
  return Math.max(-0.3, Math.min(0.12, (lit - 0.5) * 0.3));
}
