/**
 * Make the app icons in public/icons from art/ui/app-icon.grid (32 × 32), each pixel a whole
 * square on the water colour: favicon.png (1×), icon-192.png (6×), icon-512.png (16×), and
 * icon-maskable-512.png (11×, centred, inside the 40% safe circle a launcher may crop to).
 * Also art/logo.png from art/ui/logo.grid (the header's tooth) at 6× on a clear background,
 * for the README (shown at half size, so it stays sharp on high-density screens).
 * Run by hand after editing either grid: `npm run icons`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseGrid } from '../src/theme/grid.ts';
import { encodePng } from './png.ts';

const root = new URL('../', import.meta.url);
const palette = JSON.parse(readFileSync(new URL('art/palette.json', root), 'utf8')) as {
  colors: string[];
  ui: { water: string; logo: Record<string, string> };
};
const rows = parseGrid(readFileSync(new URL('art/ui/app-icon.grid', root), 'utf8'));
const n = rows.length;

function rgb(hex: string): [number, number, number] {
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function icon(file: string, size: number, scale: number): void {
  const px = new Uint8Array(size * size * 4);
  const water = rgb(palette.ui.water);
  for (let i = 0; i < size * size; i++) px.set([...water, 255], i * 4);
  const offset = Math.floor((size - n * scale) / 2);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const hex = palette.ui.logo[ch];
      if (ch === '.') return;
      if (!hex || !palette.colors.includes(hex))
        throw new Error(`app-icon.grid: no colour for ${ch}`);
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const i = ((offset + y * scale + dy) * size + offset + x * scale + dx) * 4;
          px.set([...rgb(hex), 255], i);
        }
      }
    });
  });
  writeFileSync(new URL(`public/icons/${file}`, root), encodePng(size, size, px));
  console.log(`icons: ${file} (${size} × ${size}, ${scale}×)`);
}

/** The header logo on a clear background, every pixel a `scale` × `scale` square. */
function logo(scale: number): void {
  const grid = parseGrid(readFileSync(new URL('art/ui/logo.grid', root), 'utf8'));
  const h = grid.length;
  const w = Math.max(...grid.map((r) => r.length));
  const px = new Uint8Array(w * scale * h * scale * 4);
  grid.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const hex = palette.ui.logo[ch];
      if (!hex || !palette.colors.includes(hex)) throw new Error(`logo.grid: no colour for ${ch}`);
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          px.set([...rgb(hex), 255], ((y * scale + dy) * w * scale + x * scale + dx) * 4);
        }
      }
    });
  });
  writeFileSync(new URL('art/logo.png', root), encodePng(w * scale, h * scale, px));
  console.log(`icons: art/logo.png (${w * scale} × ${h * scale}, ${scale}×)`);
}

icon('favicon.png', 32, 1);
icon('icon-192.png', 192, 6);
icon('icon-512.png', 512, 16);
icon('icon-maskable-512.png', 512, 11);
logo(6);
