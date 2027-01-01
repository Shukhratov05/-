import * as THREE from 'three';
import { diceSheet, getDiceSkin } from './diceSkins';
import { tablePhoto } from './tablePhotos';

// Opposite faces sum to 7:
// +X=3, -X=4, +Y=1, -Y=6, +Z=2, -Z=5
const FACE_VALUES = [3, 4, 1, 6, 2, 5];

/**
 * Returns the quaternion that rotates the die so that `value` (1..6) faces straight up (+Y),
 * with an optional yaw angle around the vertical axis.
 */
export function getDieQuaternionForValue(value: number, yawRad = 0): THREE.Quaternion {
  const baseEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  switch (value) {
    case 1:
      baseEuler.set(0, 0, 0);
      break;
    case 2:
      baseEuler.set(-Math.PI / 2, 0, 0);
      break;
    case 3:
      baseEuler.set(0, 0, Math.PI / 2);
      break;
    case 4:
      baseEuler.set(0, 0, -Math.PI / 2);
      break;
    case 5:
      baseEuler.set(Math.PI / 2, 0, 0);
      break;
    case 6:
    default:
      baseEuler.set(Math.PI, 0, 0);
      break;
  }
  const qFace = new THREE.Quaternion().setFromEuler(baseEuler);
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawRad);
  return qYaw.multiply(qFace);
}

/** Points along an edge of a face; enough for a round bevel. */
const SEGMENTS = 10;
const geometries = new Map<number, THREE.BufferGeometry>();

/** A cube of size 1 with rounded edges; each side shows its face of the sheet, so one material does for all. */
function dieGeometry(radius: number): THREE.BufferGeometry {
  const made = geometries.get(radius);
  if (made) return made;
  const geo = new THREE.BoxGeometry(1, 1, 1, SEGMENTS, SEGMENTS, SEGMENTS);
  geo.clearGroups();
  const { position, normal, uv } = geo.attributes;
  const inner = 0.5 - radius;
  const perFace = (SEGMENTS + 1) ** 2;
  const at = new THREE.Vector3();
  const core = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    // every point is pushed onto a ball rolled along the inside of the cube
    at.fromBufferAttribute(position as THREE.BufferAttribute, i);
    core.copy(at).clampScalar(-inner, inner);
    at.sub(core);
    if (at.lengthSq() > 1e-12) {
      at.normalize();
      normal.setXYZ(i, at.x, at.y, at.z);
      core.addScaledVector(at, radius);
      position.setXYZ(i, core.x, core.y, core.z);
    }
    const face = FACE_VALUES[Math.floor(i / perFace)] - 1;
    // a hair inside the face, so that the neighbours on the sheet never show
    const inset = (v: number) => 0.004 + v * 0.992;
    uv.setXY(i, ((face % 3) + inset(uv.getX(i))) / 3, 1 - (Math.floor(face / 3) + 1 - inset(uv.getY(i))) / 2);
  }
  geo.computeBoundingSphere();
  geometries.set(radius, geo);
  return geo;
}

/** A die of the given skin; plain in its colour until the pictures of dicePhotos are loaded. */
export function build3DDie(diceSkinId: string, size = 1, maxAnisotropy = 4): THREE.Mesh {
  const skin = getDiceSkin(diceSkinId);
  const map = tablePhoto(diceSheet(skin, 'c'), 1, 1, maxAnisotropy);
  const normalMap = tablePhoto(diceSheet(skin, 'n'), 1, 1, maxAnisotropy, 'data');
  const surface = tablePhoto(diceSheet(skin, 'm'), 1, 1, maxAnisotropy, 'data');
  const mesh = new THREE.Mesh(
    dieGeometry(skin.radius),
    new THREE.MeshPhysicalMaterial({
      color: map ? '#FFFFFF' : skin.body,
      map,
      normalMap,
      roughness: surface ? 1 : 0.35,
      roughnessMap: surface,
      metalness: surface ? 1 : 0,
      metalnessMap: surface,
      clearcoat: skin.clearcoat,
      clearcoatRoughness: 0.16,
      ...(map && skin.glow ? { emissive: '#FFFFFF', emissiveMap: map, emissiveIntensity: skin.glow } : {}),
    })
  );
  mesh.scale.setScalar(size);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.sharedGeometry = true;
  return mesh;
}
