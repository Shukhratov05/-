import * as THREE from 'three';
import { DISTRICT_COLORS } from './catalog';
import { specialPlate, type BoardSkin } from './boardSkins';
import { canvasTexture, photoImage } from './tablePhotos';
import type { BoardTile } from './types';

/** Cells of the 3D board: drawn on canvases in the inks of the board's skin. */

export const SERIF = '"Bitter", Georgia, serif';
const NARROW = '"PT Sans Narrow", "Arial Narrow", sans-serif';

/** Web fonts the boards are printed with: load them before drawing. */
export const TABLE_FONTS = [`800 40px "Bitter"`, `700 40px "PT Sans Narrow"`, `800 40px "Unbounded"`];

/** Colours of the icons on a light and on a dark ground. */
const ICONS = {
  light: { red: '#B8372C', blue: '#2F5C9E', dark: '#3B2D1F', steel: '#465469', amber: '#C98A1B', lock: '#E0B030', paper: '#FFF7E6' },
  dark: { red: '#FF8A78', blue: '#86C3F0', dark: '#E6DCD2', steel: '#D5DEEA', amber: '#FFCB5C', lock: '#3A2A10', paper: '#141018' },
};

/** Icons of the cells without a street, drawn around (0, 0) in a box about 200 wide. */
function drawIcon(ctx: CanvasRenderingContext2D, tile: BoardTile, c: (typeof ICONS)['light']): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (tile.kind) {
    case 'corner_go': {
      ctx.fillStyle = c.red;
      ctx.beginPath();
      for (const [x, y] of [[-150, 0], [-60, -86], [-60, -36], [150, -36], [150, 36], [-60, 36], [-60, 86]] as const) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'corner_jail': {
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = 16;
      ctx.strokeRect(-92, -92, 184, 184);
      ctx.lineWidth = 12;
      for (const x of [-46, 0, 46]) {
        ctx.beginPath();
        ctx.moveTo(x, -90);
        ctx.lineTo(x, 90);
        ctx.stroke();
      }
      break;
    }
    case 'corner_parking': {
      ctx.fillStyle = c.blue;
      ctx.beginPath();
      ctx.roundRect(-92, -92, 184, 184, 30);
      ctx.fill();
      ctx.fillStyle = c.paper;
      ctx.font = `800 160px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', 4, 10);
      break;
    }
    case 'corner_goto_jail': {
      // a pair of handcuffs
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = 20;
      for (const x of [-72, 72]) {
        ctx.beginPath();
        ctx.arc(x, 20, 52, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(-46, -30);
      ctx.quadraticCurveTo(0, -84, 46, -30);
      ctx.stroke();
      break;
    }
    case 'chance': {
      ctx.fillStyle = c.red;
      ctx.font = `800 250px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 12);
      break;
    }
    case 'treasury': {
      // a chest
      ctx.fillStyle = c.blue;
      ctx.beginPath();
      ctx.roundRect(-104, -14, 208, 104, 12);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-104, -28);
      ctx.lineTo(-104, -48);
      ctx.quadraticCurveTo(-104, -96, -56, -96);
      ctx.lineTo(56, -96);
      ctx.quadraticCurveTo(104, -96, 104, -48);
      ctx.lineTo(104, -28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c.lock;
      ctx.fillRect(-20, -40, 40, 54);
      break;
    }
    case 'tax': {
      ctx.fillStyle = c.red;
      ctx.font = `800 210px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('%', 0, 8);
      break;
    }
    case 'station': {
      // an airliner seen from above
      ctx.fillStyle = c.steel;
      ctx.save();
      ctx.rotate(0.62);
      ctx.beginPath();
      for (const [x, y] of [
        [0, -104], [15, -78], [17, -28], [104, 30], [104, 50], [17, 24], [13, 70], [42, 92], [42, 106],
        [0, 94], [-42, 106], [-42, 92], [-13, 70], [-17, 24], [-104, 50], [-104, 30], [-17, -28], [-15, -78],
      ] as const) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'utility': {
      ctx.fillStyle = c.amber;
      ctx.beginPath();
      for (const [x, y] of [[26, -108], [-66, 16], [-8, 16], [-28, 108], [66, -18], [8, -18]] as const) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fill();
      break;
    }
    default:
      break;
  }
}

/** Splits a long name in two at a space or a dash; keeps short ones whole. */
function nameLines(name: string): string[] {
  const cut = name.search(/[\s-]/);
  if (cut > 1 && name.length > 9) return [name.slice(0, name[cut] === '-' ? cut + 1 : cut), name.slice(cut + 1)];
  return [name];
}

const CELL_PX = 384;

/** One cell, as printed on the board: colour band, name, price. */
export function createPrintedTileTexture(
  tile: BoardTile,
  skin: BoardSkin,
  ownerColor: string | null,
  /** Photo of the owner's figure (see tablePhotos). */
  ownerFigure: string | null,
  mortgaged: boolean,
  currencySymbol: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const { cell } = skin;
  const size = 512; // drawn in these units, kept a little smaller: forty of them lie in memory
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELL_PX;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(CELL_PX / size, CELL_PX / size);
  const special = specialPlate(tile.kind, skin);
  // an owned airport takes the owner's colour like any street and keeps a header in its own
  const plate = ownerColor ? null : special;
  ctx.fillStyle = ownerColor ?? plate?.ground ?? cell.stock;
  ctx.fillRect(0, 0, size, size);
  // paper grain; the same for the same cell, so a redraw does not flicker
  let seed = tile.id * 7919 + 17;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const photo = !plate && !ownerColor && cell.photo && photoImage(cell.photo.file);
  if (photo) {
    // stone shows through the print, another piece of it in every cell
    const cut = photo.naturalWidth * 0.5;
    ctx.globalAlpha = cell.photo!.strength;
    ctx.drawImage(photo, rnd() * cut, rnd() * cut, cut, cut, 0, 0, size, size);
    ctx.globalAlpha = 1;
  } else {
    const speck = cell.light ? '96, 64, 30' : '255, 255, 255';
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(${speck}, ${(rnd() * 0.06).toFixed(3)})`;
      ctx.fillRect(rnd() * size, rnd() * size, 3, 3);
    }
  }
  if (ownerColor) {
    // their figure behind the name, larger than the cell, the stand under the edge
    const figure = ownerFigure && photoImage(ownerFigure);
    if (figure) {
      const top = tile.group ? 125 : 216;
      const h = (size - top) * 1.75;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top, size, size - top);
      ctx.clip();
      ctx.globalAlpha = 0.75;
      ctx.drawImage(figure, size / 2 - (h * 5) / 12, top + 6, (h * 5) / 6, h);
      ctx.restore();
    }
    ctx.fillStyle = mortgaged ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(0, 0, size, size);
  }

  const corner = tile.side === 'corner';
  if (ownerColor && special) {
    ctx.fillStyle = special.ground;
    ctx.fillRect(0, 0, size, 216);
  }
  let y = 0;
  if (tile.group) {
    ctx.fillStyle = DISTRICT_COLORS[tile.group].hex;
    ctx.fillRect(0, 0, size, 118);
    ctx.fillStyle = cell.rule;
    ctx.fillRect(0, 118, size, 7);
    y = 118;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const amount =
    tile.price > 0
      ? `${tile.price.toLocaleString('ru-RU')} ${currencySymbol}`
      : tile.taxAmount
      ? `−${tile.taxAmount.toLocaleString('ru-RU')} ${currencySymbol}`
      : '';
  const icon = !tile.group;
  if (icon) {
    ctx.save();
    ctx.translate(size / 2, amount ? 122 : corner ? 190 : 180);
    ctx.scale(amount ? 0.82 : corner ? 1.15 : 1.1, amount ? 0.82 : corner ? 1.15 : 1.1);
    const inks = cell.light ? ICONS.light : ICONS.dark;
    drawIcon(ctx, tile, special ? { ...inks, red: special.icon, blue: special.icon, steel: special.icon, amber: special.icon, lock: special.ground } : inks);
    ctx.restore();
  }

  const lines = nameLines(tile.shortName);
  let font = lines.length > 1 ? 108 : 128;
  ctx.font = `700 ${font}px ${corner ? SERIF : NARROW}`;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  if (widest > size - 40) font = Math.floor((font * (size - 40)) / widest);
  ctx.font = `700 ${font}px ${corner ? SERIF : NARROW}`;
  ctx.fillStyle = ownerColor ? '#FFFFFF' : plate?.ink ?? cell.ink;
  if (ownerColor) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 16;
  }
  const nameY = icon ? (amount ? 292 : corner ? 412 : 404) : y + (lines.length > 1 ? 72 : 118);
  lines.forEach((l, i) => ctx.fillText(l, size / 2, nameY + i * font * 0.94, size - 24));

  if (amount && !mortgaged) {
    ctx.fillStyle = ownerColor ? '#FFFFFF' : tile.taxAmount ? cell.tax : plate?.ink ?? cell.price;
    ctx.font = `700 112px ${NARROW}`;
    ctx.fillText(amount, size / 2, 428, size - 40);
  }

  ctx.shadowColor = 'transparent';

  if (plate?.glow) {
    // light from under the edge
    for (const [width, alpha] of [[84, 0.25], [54, 0.4], [28, 1]] as const) {
      ctx.strokeStyle = plate.glow;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.strokeRect(0, 0, size, size);
    }
    ctx.globalAlpha = 1;
  }

  // printed outline, or the owner's frame
  ctx.strokeStyle = ownerColor ?? cell.rule;
  ctx.lineWidth = ownerColor ? 34 : 7;
  ctx.strokeRect(0, 0, size, size);

  if (mortgaged) {
    ctx.save();
    // stamped over the price; the name stays readable
    ctx.translate(size / 2, 420);
    ctx.rotate(-0.09);
    ctx.strokeStyle = ctx.fillStyle = '#FFFFFF';
    ctx.lineWidth = 11;
    ctx.strokeRect(-170, -56, 340, 112);
    ctx.font = `700 96px ${NARROW}`;
    ctx.fillText('ЗАЛОГ', 0, 7);
    ctx.restore();
  }

  const tex = canvasTexture(canvas, maxAnisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}
