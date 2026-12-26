import { sides } from '../common.js';
import { Parts, emitter, gun, paint, steel, al, sprite } from '../geometry.js';

// One static draw in the cached background, independent of the turntable.
// Service booms sit behind the maximum swept volume of the back weapons.
export function serviceTruss(root, material) {
  const p = new Parts(),
    sodium = emitter(0xff781f),
    strip = paint(0xa6e5ff, 0.2, 0.1, 2.4);
  const pipe = paint(0x212d3c, 0.44, 0.66),
    vent = paint(0x0b131d, 0.64, 0.27);
  for (const s of sides) {
    // The two knee braces run to a cantilevered work platform.
    const x = s * 6.21,
      z = -9.7;
    p.box(x, 3.27, z, 2.97, 0.19, 1.78, gun, 0.047);
    p.box(x, 3.34, z + 0.86, 3.06, 0.18, 0.133, steel, 0.019);
    for (const offset of [-0.9, 0.89]) {
      const u = x + offset;
      p.rod([u, 1.84, z - 1.76], [u, 3.23, z + 0.71], 0.086, gun);
      p.rod([u, 2.64, z - 1.76], [u, 3.23, z + 0.71], 0.044, steel);
    }
    for (let i = -2; i <= 2; i++) p.box(x + 0.68 * i, 3.64, z + 0.78, 0.041, 0.56, 0.041, al);
    for (const y of [3.65, 3.915]) p.box(x, y, z + 0.78, 2.98, 0.033, 0.039, y > 3.7 ? sodium : gun);
    p.box(x, 3.09, z + 0.75, 1.74, 0.051, 0.09, strip);
    // Segmented cable tray, clamps and low marker lights.
    for (let i = 0; i < 4; i++) {
      const u = s * (4.15 + i * 0.145),
        v = 7.22 + i * 0.168;
      p.rod([u, 0, -12.2], [u, v, -12.2], 0.047, i % 3 ? pipe : steel);
      p.rod([u, v, -12.2], [s * 2.9, v + 1.23, -12.2], 0.047, i % 3 ? pipe : steel);
      p.rod([s * 2.9, v + 1.23, -12.2], [0, v + 1.23, -12.2], 0.047, pipe);
    }
    for (let j = 0; j < 6; j++) p.box(4.37 * s, 0.59 + j * 1.31, -12.2, 0.72, 0.13, 0.27, gun, 0.016);
    for (const y of [0.88, 7.27]) {
      p.box(x, y, -11.55, 0.83, 0.325, 0.53, vent, 0.07);
      for (let i = 0; i < 3; i++) p.box(x + 0.212 * (i - 1), y, -11.26, 0.155, 0.12, 0.051, sodium);
      const glow = sprite(root, x, y, -11.14, 0xff8431, 1.4, 0.58);
      glow.scale.set(2.29, 0.79, 1);
    }
    // Paired coolant lines on the floor with cable protectors.
    for (const n of [0, 1]) {
      const u = s * (6.88 + n * 0.29);
      p.rod([u, 0.12, -8.89], [u, 0.12, 5.78], 0.071, n ? gun : steel, 10);
      for (let j = 0; j < 9; j++) p.box(u, 0.131, -8 + j * 1.6, 0.245, 0.188, 0.125, pipe, 0.018);
    }
  }
  const mesh = p.finish(root, material, false, false);
  mesh.name = 'Service gantry';
}
