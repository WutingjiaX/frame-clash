// Receiver origin is the centre of the folded fingers. -Z is above the
// hand, +Y down the bore. Batch static fittings once across all RX units.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { T } from '../common.js';
import { tubeTip } from '../rxMounts.js';

let prefab;
function build() {
  const frame = new T.Group();
  const slide = new T.Group();
  frame.add(slide);
  const parts = new Map();
  const graphite = 0x273447,
    alloy = 0x8697ac,
    dark = 0x101724,
    ivory = 0xe1e8ef,
    safety = 0xe09a49,
    glass = 0x44ffdb;
  function add(g, color, x, y, z, slideWithBarrel) {
    const key = color + (slideWithBarrel ? 0x1000000 : 0);
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push((g.index ? g.toNonIndexed() : g).translate(x, y, z));
  }
  const height = tubeTip.z;
  function casing(color, y, length, width, depth, z = height, x = 0) {
    add(new RoundedBoxGeometry(width, length, depth, 1, 0.047), color, x, y, z, false);
  }
  function ring(color, y, length, radius, moving = false, open = false) {
    add(new T.CylinderGeometry(radius, radius, length, 32, 1, open), color, 0, y, height, moving);
  }
  // Pistol grip, heel, trigger guard and shoulder pad.
  casing(graphite, 0, 0.215, 0.235, 1.15, -0.12);
  casing(alloy, 0, 0.32, 0.37, 0.11, 0.38);
  casing(graphite, 0.44, 0.09, 0.13, 0.64, -0.25);
  casing(graphite, 0.24, 0.48, 0.13, 0.09, 0.046);
  casing(dark, -0.76, 0.77, 0.63, 0.24, height + 0.43);
  casing(graphite, -0.27, 2.28, 0.78, 0.8);
  casing(alloy, -0.84, 1.16, 0.85, 0.85);
  casing(graphite, -0.92, 0.97, 0.88, 0.79);
  casing(dark, 0.21, 1.12, 0.81, 0.63);
  for (const s of [-1, 1]) {
    casing(alloy, 0.21, 1.06, 0.046, 0.48, height, 0.407 * s);
    casing(graphite, 0.21, 0.96, 0.054, 0.37, height, 0.425 * s);
    for (let n = 0; n < 5; n++) casing(dark, 0.04 + n * 0.122, 0.062, 0.05, 0.22, height, 0.448 * s);
    casing(safety, -0.21, 0.116, 0.05, 0.34, height, 0.448 * s);
    casing(ivory, -0.92, 0.76, 0.04, 0.17, height - 0.1, 0.44 * s);
  }
  casing(graphite, -0.31, 0.78, 0.27, 0.19, height - 0.47);
  casing(alloy, -0.33, 0.46, 0.32, 0.23, height - 0.62);
  casing(glass, -0.09, 0.033, 0.215, 0.12, height - 0.62);
  ring(dark, -1.86, 1.12, 0.315);
  for (const y of [-2.33, -1.89, -1.51, 0.86, 1.02]) ring(alloy, y, 0.125, 0.398);
  ring(graphite, -2.5, 0.28, 0.43);
  ring(dark, -2.65, 0.035, 0.35);
  ring(graphite, 1.39, 1.04, 0.347);
  for (let i = 0; i < 6; i++) ring(dark, 1.15 + i * 0.121, 0.066, 0.36);
  ring(alloy, 1.91, 0.18, 0.385);
  ring(alloy, 2.37, 1.97, 0.255, true);
  ring(graphite, 2.68, 1.07, 0.272, true);
  for (const y of [2.21, 2.85, 3.04]) ring(dark, y, 0.07, 0.29, true);
  ring(safety, 3.12, 0.075, 0.315, true);
  ring(dark, 3.39, 0.51, 0.368, true);
  ring(alloy, 3.7, 0.12, 0.402, true);
  ring(graphite, tubeTip.y - 0.12, 0.24, 0.404, true, true);
  ring(dark, tubeTip.y - 0.223, 0.025, 0.316, true);
  add(new T.RingGeometry(0.309, 0.404, 32).rotateX(-Math.PI / 2), alloy, 0, tubeTip.y, height, true);
  for (const [key, list] of parts) {
    const color = key & 0xffffff;
    const mat =
      color === glass
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshStandardMaterial({ color, metalness: color === alloy ? 0.63 : 0.32, roughness: 0.41 });
    (key > 0xffffff ? slide : frame).add(new T.Mesh(mergeGeometries(list), mat));
  }
  return frame;
}
export function launcherOn(hand) {
  const launcher = (prefab ??= build()).clone();
  hand.add(launcher);
  return launcher;
}
