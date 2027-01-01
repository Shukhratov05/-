import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_SKINS } from './boardSkins';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('names and sums on the cells of every board stand out from the ground', () => {
  for (const { id, cell } of Object.values(BOARD_SKINS)) {
    assert.ok(contrast(cell.ink, cell.stock) >= 10, `${id}: name ${contrast(cell.ink, cell.stock).toFixed(1)}`);
    for (const key of ['price', 'tax', 'salary'] as const) {
      assert.ok(contrast(cell[key], cell.stock) >= 4.5, `${id}: ${key} ${contrast(cell[key], cell.stock).toFixed(1)}`);
    }
  }
});
