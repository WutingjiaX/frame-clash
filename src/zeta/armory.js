import { T, group } from '../common.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const iron = 0x242c41,
  rim = 0x52607a,
  black = 0x0a1020,
  red = 0xcb1825,
  blue = 0x1848ce,
  gold = 0xffbf24;
const enamel = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.37, roughness: 0.34 });
const inventory = new Map();
// Tool outlines are drawn in the bore plane. Batch the bevels, vents and
// cylindrical parts into one indexed-by-colour draw per moving assembly.
function tool(parent, key, build) {
  if (!inventory.has(key)) {
    const pieces = [];
    function add(g, tint) {
      const c = new T.Color(tint),
        rgb = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
      g.setAttribute('color', new T.BufferAttribute(rgb, 3));
      pieces.push(g);
    }
    function plate(color, w, points, x = 0) {
      const shape = new T.Shape(points.map(([z, y]) => new T.Vector2(-z, y)));
      const g = new T.ExtrudeGeometry(shape, { depth: w, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 2 });
      add(
        g
          .translate(0, 0, -w / 2)
          .rotateY(Math.PI / 2)
          .translate(x, 0, 0),
        color
      );
    }
    function tube(color, r, z0, z1, y = 0.41, x = 0) {
      add(
        new T.CylinderGeometry(r, r, z1 - z0, 16)
          .toNonIndexed()
          .rotateX(Math.PI / 2)
          .translate(x, y, (z0 + z1) / 2),
        color
      );
    }
    build(plate, tube);
    const geometry = mergeGeometries(pieces);
    geometry.userData.shared = true;
    inventory.set(key, geometry);
    for (const g of pieces) g.dispose();
  }
  const mesh = new T.Mesh(inventory.get(key), enamel);
  mesh.name = 'Zeta / ' + key;
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export function rifle(parent) {
  return tool(parent, 'rifle', (p, t) => {
    p(black, 0.2, [
      [-0.24, -0.41],
      [0.01, -0.41],
      [0.18, 0.35],
      [-0.12, 0.37]
    ]);
    p(iron, 0.43, [
      [-1.67, 0.68],
      [-1.43, 0.22],
      [-0.92, 0.16],
      [-0.52, 0.28],
      [0.75, 0.11],
      [1.28, 0.26],
      [1.25, 0.58],
      [0.7, 0.71],
      [-0.9, 0.61]
    ]);
    p(rim, 0.49, [
      [-1.72, 0.7],
      [-1.32, 0.26],
      [-0.92, 0.24],
      [-0.78, 0.69],
      [-1.41, 0.87]
    ]);
    p(black, 0.21, [
      [0.21, 0.64],
      [0.38, 1.05],
      [0.59, 1.05],
      [0.5, 0.7]
    ]);
    t(iron, 0.145, 1.13, 3.58);
    t(black, 0.18, 2.55, 3.45);
    t(rim, 0.085, 3.51, 4.83);
    t(black, 0.051, 4.81, 4.85);
    for (const s of [-1, 1]) {
      p(
        gold,
        0.02,
        [
          [0.24, 0.45],
          [0.32, 0.54],
          [0.94, 0.44],
          [0.9, 0.37]
        ],
        s * 0.22
      );
      for (const z of [2.63, 3.04])
        p(
          gold,
          0.01,
          [
            [z, 0.41],
            [z + 0.29, 0.41],
            [z + 0.29, 0.45],
            [z, 0.45]
          ],
          s * 0.178
        );
    }
  });
}
export function shield(parent) {
  const shell = tool(parent, 'shield', (p) => {
    p(black, 0.32, [
      [-2.1, 0],
      [-1.29, -0.69],
      [0.48, -0.62],
      [3.6, -0.13],
      [3.6, 0.13],
      [0.48, 0.62],
      [-1.29, 0.69]
    ]);
    p(red, 0.36, [
      [-0.14, -0.6],
      [0.57, -0.62],
      [3.75, -0.13],
      [3.75, 0.13],
      [0.57, 0.62],
      [-0.14, 0.6]
    ]);
    p(0xed3736, 0.47, [
      [-0.91, -0.12],
      [0.22, -0.12],
      [2.86, -0.04],
      [3.39, 0],
      [0.29, 0.12],
      [-0.91, 0.12]
    ]);
    p(gold, 0.39, [
      [0.49, -0.46],
      [1.88, -0.21],
      [1.2, -0.39]
    ]);
    p(iron, 0.415, [
      [-1.96, 0],
      [-1.24, -0.59],
      [-0.27, -0.53],
      [-0.3, -0.25],
      [-1, -0.25],
      [-1, 0.25],
      [-0.3, 0.25],
      [-0.27, 0.53],
      [-1.24, 0.59]
    ]);
  });
  shell.position.set(0.59, -0.02, 0);
  shell.rotation.x = 1.57;
  return shell;
}
export function launcher(parent) {
  return tool(parent, 'mega', (p, t) => {
    p(blue, 0.73, [
      [-3, 0.69],
      [-2.28, -0.39],
      [1.98, -0.28],
      [2.68, 0.05],
      [5.26, 0.03],
      [5.88, 0.36],
      [5.1, 0.84],
      [-2.65, 0.96]
    ]);
    p(0x2354de, 0.88, [
      [-2.83, 0.85],
      [-2.16, 0.12],
      [-1.12, -0.13],
      [0.9, -0.1],
      [1.47, 0.24],
      [0.8, 0.8]
    ]);
    p(iron, 0.76, [
      [-2.8, 0.15],
      [-2.49, -0.3],
      [-1.44, -0.32],
      [-1.44, 0.12]
    ]);
    p(blue, 0.56, [
      [3.4, 0.53],
      [3.65, 0.98],
      [6.04, 0.82],
      [6.22, 0.42]
    ]);
    t(black, 0.235, 5.33, 7.76, 0.39);
    t(rim, 0.192, 6.28, 7.77, 0.39);
    t(blue, 0.28, 5.6, 6.44, 0.39);
    t(black, 0.16, 7.75, 7.8, 0.39);
    // The lower guide projects beyond the steel bore.
    p(blue, 0.143, [
      [5.32, 0.01],
      [8.38, 0.06],
      [8.51, 0.2],
      [5.32, 0.2]
    ]);
    p(0x3867ef, 0.235, [
      [4.12, 0.02],
      [6.08, 0.02],
      [6.32, 0.14],
      [4.6, 0.18]
    ]);
    for (const s of [-1, 1]) {
      p(
        iron,
        0.16,
        [
          [-0.46, 0.46],
          [-0.19, -0.41],
          [0.07, -0.38],
          [0.06, 0.6]
        ],
        0.94 * s
      );
      for (let i = 0; i < 6; i++) t(rim, 0.044, 1.55 + i * 0.24, 1.7 + i * 0.24, 0.55, 0.382 * s);
      p(
        gold,
        0.04,
        [
          [-1.97, 0.31],
          [-1.32, 0.31],
          [-1.37, 0.4],
          [-2.06, 0.42]
        ],
        0.45 * s
      );
    }
  });
}
export function vanes(parent) {
  return [-1, 1].map((s) => {
    const hinge = group(parent, s * 0.48, 0.49, 0.1);
    tool(hinge, 'vane', (p, t) => {
      p(blue, 0.14, [
        [0, 0.24],
        [1.48, 0.24],
        [2.07, -0.07],
        [2.1, -0.3],
        [0.19, -0.3],
        [0, -0.21]
      ]);
      p(0x3765db, 0.18, [
        [0.61, -0.18],
        [1.96, -0.18],
        [1.91, -0.12],
        [0.66, -0.12]
      ]);
      t(iron, 0.08, 0.11, 0.54, 0.21);
    });
    return { hinge, s };
  });
}
const bladeGeo = new T.CylinderGeometry(0.024, 0.12, 1, 14).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const beamCore = new T.MeshBasicMaterial({ color: 0xfff3fc, toneMapped: false });
const halo = new T.MeshBasicMaterial({
  color: 0xff3188,
  toneMapped: false,
  transparent: true,
  opacity: 0.52,
  depthWrite: false,
  blending: T.AdditiveBlending
});
export function edge(parent, length, hilt = false) {
  const node = group(parent);
  if (hilt)
    tool(node, 'saber', (_, t) => {
      t(rim, 0.105, -0.54, 0.49, 0);
      t(black, 0.13, 0.34, 0.51, 0);
      t(gold, 0.118, -0.32, -0.26, 0);
    });
  const base = group(node, 0, 0, hilt ? 0.51 : 0);
  for (const k of [1, 2.2, 3.6]) {
    const m = new T.Mesh(bladeGeo, k === 1 ? beamCore : halo);
    m.scale.set(k, k, length);
    base.add(m);
  }
  return { node, base, tip: group(base, 0, 0, length), s: -1, edgeColor: 0xff398f };
}
