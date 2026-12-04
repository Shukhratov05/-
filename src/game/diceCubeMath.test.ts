import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceCubeRollRotation,
  clampDieValue,
  getTargetCubeRotationDeg,
} from './diceCubeMath';

test('clampDieValue clamps out-of-range and non-finite inputs to 1..6', () => {
  assert.equal(clampDieValue(0), 1);
  assert.equal(clampDieValue(7), 6);
  assert.equal(clampDieValue(3.6), 4);
  assert.equal(clampDieValue(Number.NaN), 1);
});

test('getTargetCubeRotationDeg maps every face 1..6 to a distinct canonical orientation', () => {
  const seen = new Set<string>();
  for (let v = 1; v <= 6; v += 1) {
    const rot = getTargetCubeRotationDeg(v);
    seen.add(`${rot.rx},${rot.ry},${rot.rz}`);
  }
  assert.equal(seen.size, 6);
  assert.deepEqual(getTargetCubeRotationDeg(1), { rx: 0, ry: 0, rz: 0 });
  assert.deepEqual(getTargetCubeRotationDeg(6), { rx: 180, ry: 0, rz: 0 });
});

test('advanceCubeRollRotation spins forward across axes and lands congruent to target face', () => {
  let state0 = getTargetCubeRotationDeg(1);
  let state1 = getTargetCubeRotationDeg(6);

  for (const nextFace of [4, 2, 6, 3, 5, 1] as const) {
    const prev0 = state0;
    const prev1 = state1;
    state0 = advanceCubeRollRotation(prev0, nextFace, 0, 2);
    state1 = advanceCubeRollRotation(prev1, nextFace, 1, 2);

    const target = getTargetCubeRotationDeg(nextFace);
    const mod360 = (n: number) => ((n % 360) + 360) % 360;

    // Congruence with target face orientation on all 3 axes
    assert.equal(mod360(state0.rx), mod360(target.rx));
    assert.equal(mod360(state0.ry), mod360(target.ry));
    assert.equal(mod360(state0.rz), mod360(target.rz));

    assert.equal(mod360(state1.rx), mod360(target.rx));
    assert.equal(mod360(state1.ry), mod360(target.ry));
    assert.equal(mod360(state1.rz), mod360(target.rz));

    // Monotonic multi-turn rotation travel (>= 360deg on X, opposite Y between dice)
    assert.ok(state0.rx - prev0.rx >= 360);
    assert.ok(state0.ry - prev0.ry >= 360);
    assert.ok(prev1.ry - state1.ry >= 360);
  }
});
