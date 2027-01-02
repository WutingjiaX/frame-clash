import {units, ZETA} from '../content/roster.js';
import { DataTexture, RGBAFormat, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { RANGER, SIEGE, RAPTOR, HINU, MARK42, CLERK, PT30, XFRAME, SF, SI, WATARU, RX0 } from '../content/roster.js';

// A page is a layout, not a replacement colour scheme. Each rig keeps
// its own foundry colours, squad marks, bevels and luminous inserts.
// Width of the lacquer highlight, tool marks, ink colour and access cuts.
// Paths are in a 256-unit tile so the illustrated paths remain editable.
const finishes = [];
function page(slot, rough, weather, ink, paths) {
  finishes[slot] = { slot, rough, weather, ink, paths };
}
page(RANGER, 0.37, 0.83, 0xe7b047, [
  [12, 60, 39, 60, 63, 36, 118, 36],
  [192, 221, 192, 172, 221, 143, 245, 143],
  [25, 177, 56, 208, 94, 208]
]);
page(SIEGE, 0.5, 1, 0xff8b2c, [
  [10, 86, 46, 86, 46, 53, 210, 53, 210, 86, 246, 86],
  [24, 130, 48, 154, 48, 225],
  [232, 130, 208, 154, 208, 225]
]);
page(RAPTOR, 0.34, 0.52, 0xff7347, [
  [16, 95, 112, 25, 148, 25],
  [72, 236, 174, 134, 224, 134],
  [179, 182, 234, 127, 234, 62]
]);
page(HINU, 0.315, 0.49, 0xf3994b, [
  [21, 90, 21, 73, 69, 25, 115, 25],
  [192, 240, 192, 171, 221, 142, 221, 64],
  [31, 196, 50, 215, 100, 215]
]);
page(MARK42, 0.275, 0.38, 0x71ddff, [
  [31, 24, 31, 66, 53, 88, 53, 166, 31, 188],
  [228, 36, 188, 76, 188, 151, 210, 173, 210, 227]
]);
page(CLERK, 0.75, 0.09, 0x48d8aa, [
  [60, 20, 36, 75, 36, 175, 64, 227],
  [196, 20, 220, 75, 220, 175, 192, 227]
]);
page(PT30, 0.352, 0.54, 0xffc750, [
  [19, 112, 79, 52, 196, 52, 232, 88],
  [59, 219, 126, 152, 201, 152],
  [179, 116, 230, 116]
]);
page(XFRAME, 0.43, 0.63, 0xffba60, [
  [30, 32, 66, 68, 190, 68, 226, 32],
  [20, 131, 56, 167, 56, 231],
  [236, 131, 200, 167, 200, 231]
]);
page(SF, 0.294, 0.35, 0xffce62, [
  [56, 18, 56, 58, 95, 97],
  [156, 18, 156, 42, 213, 99, 213, 182],
  [33, 144, 87, 198, 145, 198, 171, 224]
]);
page(SI, 0.348, 0.68, 0xff632e, [
  [22, 101, 65, 58, 92, 58, 112, 38],
  [223, 33, 223, 138, 178, 183, 178, 226],
  [37, 174, 87, 224, 118, 224]
]);
page(WATARU, 0.286, 0.13, 0xffcf66, [
  [29, 54, 29, 134, 79, 184],
  [227, 54, 227, 134, 177, 184]
]);
page(RX0, 0.364, 0.57, 0xc13527, [
  [19, 113, 54, 78, 54, 42, 100, 42, 124, 18],
  [177, 27, 177, 76, 226, 125],
  [28, 167, 92, 231, 151, 231, 199, 183, 199, 141]
]);
page(ZETA, .34, .59, 0xeeb034, [
  [14,74,63,25,214,25,191,48,112,48],
  [226,97,185,97,111,171,31,171],
  [55,222,193,222,228,187]
]);
page(units.length, 0.443, 0.94, 0xfebc55, [
  [19, 40, 72, 40, 112, 80, 143, 80, 183, 40, 237, 40],
  [25, 82, 25, 155, 59, 189, 59, 231],
  [231, 82, 231, 155, 197, 189, 197, 231],
  [105, 125, 150, 125, 163, 138, 163, 188, 94, 188, 94, 136, 105, 125]
]);
page(units.length+1, 0.472, 1, 0xff883c, [
  [32, 41, 224, 41],
  [32, 66, 59, 93, 59, 224],
  [224, 66, 197, 93, 197, 224],
  [85, 20, 85, 67, 105, 87, 151, 87, 171, 67, 171, 20],
  [79, 147, 123, 191, 178, 191]
]);
export const finishFor = (id) => finishes[id] ?? finishes[RANGER];

const tile = 256,
  width = tile * 4;
function paint(bytes, profile) {
  const { slot, paths } = profile;
  const base = (slot % 4) * tile + Math.floor(slot / 4) * tile * width;
  // Private integer stream. Creating a material must never consume simulation
  // or VFX randomness or change the order of a seeded replay.
  let seed = 14361 + 5107 * slot;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function mark(x, y, channel, value) {
    if (x < 4 || y < 4 || x >= 252 || y >= 252) return;
    bytes[(base + (y | 0) * width + (x | 0)) * 4 + channel] = value;
  }
  function line(x, y, u, v, channel, value) {
    const n = Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))) || 1;
    for (let i = 0; i <= n; i++) mark(x + ((u - x) * i) / n, y + ((v - y) * i) / n, channel, value);
  }
  // R relief. G directional satin/grit. B service ink. A exposed substrate.
  let streak = 0;
  for (let y = 0; y < tile; y++) {
    let brush = (rand() - 0.5) * 114;
    for (let x = 0, j = (base + y * width) * 4; x < tile; x++, j += 4) {
      if (rand() < 0.046) brush = (rand() - 0.5) * 110;
      streak = streak * 0.82 + 0.18 * brush;
      bytes[j] = 128;
      bytes[j + 1] = 128 + streak + (rand() - 0.5) * 86;
    }
  }
  for (const path of paths) {
    for (let i = 0; i + 3 < path.length; i += 2) {
      const [x, y, u, v] = path.slice(i, i + 4);
      const a = Math.sign(v - y),
        b = Math.sign(x - u);
      line(x + a, y + b, u + a, v + b, 0, 203);
      line(x - a, y - b, u - a, v - b, 0, 92);
      line(x, y, u, v, 0, 9);
      for (let j = 0; j < 21; j++) {
        const t = rand(),
          d = rand() * 5 - 2.5;
        mark(x + t * (u - x) + a * d, y + t * (v - y) + b * d, 3, 130 + rand() * 125);
      }
    }
    const x = path[2],
      y = path[3] + 7;
    for (let j = 0; j < 4; j++) line(x + j - 2, y - 1, x + j - 2, y + 2, 0, 31);
    line(x - 1, y + 1, x + 1, y + 1, 0, 170);
  }
  // Fine transfer marks and the interrupted edge of an access latch.
  const x = 64 + ((13 * slot) % 100),
    y = 69 + ((19 * slot) % 93);
  for (let k = 0; k < 3; k++) line(x, y + k, x + 11, y + k, 2, 255);
  for (let k = 0; k < 4; k++) line(x, y + 6 + k * 2, x + 16 - 3 * k, y + 6 + k * 2, 2, 145);
  for (let k = 0; k < 4; k++) line(152 + k * 5, 213, 155 + k * 5, 218, 2, 206);
  for (let j = 0; j < 82; j++) {
    const x = 13 + rand() * 231,
      y = 15 + rand() * 226,
      length = 1 + rand() ** 3 * 18;
    line(x, y, x + length, y - length * (0.22 + rand() * 0.58), 3, 103 + rand() * 152);
  }
}

let atlas;
export function finishAtlas() {
  if (atlas) return atlas;
  const data = new Uint8Array(width * width * 4);
  for (const profile of finishes) if (profile) paint(data, profile);
  atlas = new DataTexture(data, width, width, RGBAFormat);
  atlas.name = 'Maintenance / relief, grain, ink, wear';
  atlas.magFilter = LinearFilter;
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  atlas.userData.shared = true;
  return atlas;
}
