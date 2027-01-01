import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp2DPan,
  compute2DBoardBounds,
  compute3DCameraPreset,
  computeFocusTilePan,
  computeRaycasterNDC,
  fitTileName,
  mapRotatedPointerDelta,
} from './boardCamera';

describe('2D Board Swipe/Pan & Rotated Landscape Camera Math', () => {
  it('shows the whole board at 100% and unlocks swiping when zoomed in', () => {
    const fit = compute2DBoardBounds({ width: 760, height: 760 }, 1);
    assert.equal(fit.canSwipe, false);
    assert.ok(fit.boardSize < 760, 'leaves room for the frame');
    assert.deepEqual(clamp2DPan({ x: 80, y: -50 }, fit), { x: 0, y: 0 });

    const zoomed = compute2DBoardBounds({ width: 760, height: 760 }, 1.5);
    assert.equal(zoomed.canSwipe, true);
    assert.ok(zoomed.maxPanX > 150);
    assert.ok(zoomed.maxPanY > 150);
  });

  it('offers a readable zoom on a low landscape phone and none where the board is large enough', () => {
    const low = compute2DBoardBounds({ width: 470, height: 270 }, 1);
    assert.ok(low.readableZoom > 1.4, `got ${low.readableZoom}`);
    assert.ok(low.boardSize * low.readableZoom >= 380);
    assert.ok(low.maxZoom >= low.readableZoom);
    assert.equal(compute2DBoardBounds({ width: 760, height: 760 }, 1).readableZoom, 1);
  });

  it('clamps pan values symmetrically within computed swipe limits', () => {
    const bounds = compute2DBoardBounds({ width: 370, height: 390 }, 1.8);
    const clampedRight = clamp2DPan({ x: 9999, y: -9999 }, bounds);
    assert.equal(clampedRight.x, bounds.maxPanX);
    assert.equal(clampedRight.y, -bounds.maxPanY);
  });

  it('maps pointer deltas accurately in both normal and +90deg CSS-rotated landscape modes', () => {
    assert.deepEqual(mapRotatedPointerDelta(40, -25, false), { x: 40, y: -25 });
    // Rotated +90deg clockwise: dragging down (+dy) pans right (+x); dragging right (+dx) pans up (-y)
    assert.deepEqual(mapRotatedPointerDelta(40, 25, true), { x: 25, y: -40 });
  });

  it('computes accurate WebGL raycaster NDC across all corners when CSS-rotated +90deg', () => {
    const rect = { left: 0, top: 0, width: 390, height: 844 };
    // Local top-left maps to physical top-right (390, 0) -> NDC (-1, +1)
    assert.deepEqual(computeRaycasterNDC(390, 0, rect, true), { x: -1, y: 1 });
    // Local bottom-right maps to physical bottom-left (0, 844) -> NDC (+1, -1)
    assert.deepEqual(computeRaycasterNDC(0, 844, rect, true), { x: 1, y: -1 });
    // Center maps to (0, 0)
    assert.deepEqual(computeRaycasterNDC(195, 422, rect, true), { x: 0, y: 0 });
  });

  it('centers auto-focus camera on Start (10,10) and Parking (0,0) corners', () => {
    const bounds = compute2DBoardBounds({ width: 370, height: 390 }, 1.8);
    const startPan = computeFocusTilePan(10, 10, bounds);
    assert.equal(startPan.x, -bounds.maxPanX);
    assert.equal(startPan.y, -bounds.maxPanY);

    const parkingPan = computeFocusTilePan(0, 0, bounds);
    assert.equal(parkingPan.x, bounds.maxPanX);
    assert.equal(parkingPan.y, bounds.maxPanY);
  });
});

describe('Tile names on the phone 2D board', () => {
  it('breaks long names once and keeps every line inside the cell', () => {
    assert.deepEqual(fitTileName('Рим', 26).lines, ['Рим']);
    assert.equal(fitTileName('Барселона', 26).lines.join('').replace('-', ''), 'Барселона');
    assert.equal(fitTileName('Барселона', 26).lines.length, 2);
    assert.deepEqual(fitTileName('Нью-Йорк', 26).lines, ['Нью-', 'Йорк']);
    assert.ok(fitTileName('Иерусалим', 26).font >= 7);
  });

  it('keeps the near row of cells inside the picture of an upright phone', () => {
    for (const aspect of [0.55, 0.75, 0.94]) {
      for (const preset of ['overview', 'top'] as const) {
        const { fov, position: p, target: t } = compute3DCameraPreset(aspect, preset);
        const view = [t[0] - p[0], t[1] - p[1], t[2] - p[2]];
        const length = Math.hypot(...view);
        // the corner of the Start cell
        const corner = [8.03 - p[0], 0.24 - p[1], 8.03 - p[2]];
        const depth = corner.reduce((sum, v, i) => sum + (v * view[i]) / length, 0);
        const halfWidth = depth * Math.tan((fov * Math.PI) / 360) * aspect;
        assert.ok(8.03 <= halfWidth * 1.005, `${preset} at ${aspect}: ${halfWidth.toFixed(2)}`);
      }
    }
  });
});
