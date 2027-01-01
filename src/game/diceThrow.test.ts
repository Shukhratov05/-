import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { clampDieValue, handPose, planThrow, supportHeight, throwPose } from './diceThrow';

const rest = () => ({ q: new THREE.Quaternion(), p: new THREE.Vector3(0, 0.5, 0) });
const faces = [
  new THREE.Euler(0, 0, 0),
  new THREE.Euler(Math.PI / 2, 0, 0),
  new THREE.Euler(-Math.PI / 2, 0, 0),
  new THREE.Euler(0, 0, Math.PI / 2),
  new THREE.Euler(0, 0, -Math.PI / 2),
  new THREE.Euler(Math.PI, 0, 0),
].map((e) => new THREE.Quaternion().setFromEuler(e));

test('clampDieValue clamps out-of-range and non-finite inputs to 1..6', () => {
  assert.deepEqual([0, 7, 3.6, Number.NaN].map(clampDieValue), [1, 6, 4, 1]);
});

test('a thrown die starts where it was, never sinks into the table and ends flat with the value on top', () => {
  for (const face of faces) {
    for (const die of [0, 1] as const) {
      for (const from of [rest(), handPose(faces[3], die, 540)]) {
        const plan = planThrow(from, face, die);
        const first = throwPose(plan, 0);
        assert.ok(first.q.angleTo(from.q) < 1e-3 && first.p.distanceTo(from.p) < 1e-3, 'no jump at the start');
        let prev = first;
        for (let ms = 8; ms <= plan.ms; ms += 8) {
          const pose = throwPose(plan, ms);
          assert.ok(pose.p.y >= supportHeight(pose.q) - 1e-6, `above the table at ${ms}`);
          assert.ok(pose.p.distanceTo(prev.p) < 0.25 && pose.q.angleTo(prev.q) < 0.5, `smooth at ${ms}`);
          prev = pose;
        }
        const end = throwPose(plan, plan.ms);
        const value = new THREE.Vector3(0, 1, 0).applyQuaternion(face.clone().invert());
        assert.ok(value.applyQuaternion(end.q).y > 0.999, 'the value is on top');
        assert.ok(end.done && end.p.distanceTo(new THREE.Vector3(0, 0.5, 0)) < 1e-6);
      }
    }
  }
});

test('on the cloth the die turns the way it travels', () => {
  const plan = planThrow(rest(), faces[0], 0);
  const a = throwPose(plan, plan.ms * 0.75);
  const b = throwPose(plan, plan.ms * 0.95);
  const turned = b.q.clone().multiply(a.q.clone().invert());
  const axis = new THREE.Vector3(turned.x, turned.y, turned.z).multiplyScalar(Math.sign(turned.w) || 1);
  const rollingWay = axis.cross(new THREE.Vector3(0, 1, 0));
  assert.ok(rollingWay.dot(b.p.clone().sub(a.p)) > 0);
});
