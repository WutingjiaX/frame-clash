// Directional visibility for rigid links exported without vertex AO. Render
// small orthographic depth tiles in object space, then integrate the visible
// hemisphere of each vertex. No cameras, simulation transforms or WebGL state.
// Only build-time code. Neither the offline game nor the browser has to bake.
import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { basename } from 'node:path';
import { readRigid } from '../src/rigid.js';
import { raidKits } from '../src/raidKits.js';
const size = 128;
const directions = 24;
const clamp = (x) => Math.max(0, Math.min(1, x));

function depthTile(depth, xy, z, index) {
  depth.fill(-Infinity);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2];
    const x = xy[a * 2],
      y = xy[a * 2 + 1];
    const bx = xy[b * 2],
      by = xy[b * 2 + 1],
      cx = xy[c * 2],
      cy = xy[c * 2 + 1];
    const dx = bx - x,
      dy = by - y,
      ex = cx - x,
      ey = cy - y;
    const det = dx * ey - ex * dy;
    if (Math.abs(det) < 1e-6) continue;
    const left = Math.ceil(Math.min(x, bx, cx)),
      right = Math.floor(Math.max(x, bx, cx));
    const bottom = Math.ceil(Math.min(y, by, cy)),
      top = Math.floor(Math.max(y, by, cy));
    const db = z[b] - z[a],
      dc = z[c] - z[a];
    for (let v = bottom; v <= top; v++) {
      for (let u = left; u <= right; u++) {
        const s = ((u - x) * ey - (v - y) * ex) / det;
        const t = ((v - y) * dx - (u - x) * dy) / det;
        if (s < 0 || t < 0 || s + t > 1) continue;
        const k = v * size + u;
        depth[k] = Math.max(depth[k], z[a] + s * db + t * dc);
      }
    }
  }
}

export function bakeOcclusion(g) {
  const { position, normal, finish } = g.attributes;
  if (!position || !normal || !finish || finish.itemSize < 4 || !g.index) return false;
  const n = position.count;
  // Keep artist-painted AO, and never shadow luminous inserts.
  for (let i = 0; i < n; i++) if (finish.getW(i) < 0.999) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const { center, radius } = g.boundingSphere;
  if (!(radius > 0)) return false;
  const xy = new Float32Array(n * 2),
    z = new Float32Array(n);
  const depth = new Float32Array(size * size),
    total = new Float32Array(n),
    blocked = new Float32Array(n);
  const scale = (size / 2 - 2) / radius;
  for (let j = 0; j < directions; j++) {
    const y = ((j + 0.5) * 2) / directions - 1,
      r = Math.sqrt(1 - y * y);
    const c = Math.cos(2.39996323 * j),
      s = Math.sin(2.39996323 * j);
    for (let i = 0; i < n; i++) {
      const px = (position.getX(i) - center.x) * scale;
      const py = (position.getY(i) - center.y) * scale;
      const pz = (position.getZ(i) - center.z) * scale;
      const side = px * c + pz * s;
      xy[i * 2] = size / 2 + pz * c - px * s;
      xy[i * 2 + 1] = size / 2 + py * r - side * y;
      z[i] = r * side + py * y;
    }
    depthTile(depth, xy, z, g.index.array);
    for (let i = 0; i < n; i++) {
      const w = (normal.getX(i) * c + normal.getZ(i) * s) * r + normal.getY(i) * y;
      if (w <= 0.08) continue;
      const at = Math.round(xy[i * 2 + 1]) * size + Math.round(xy[i * 2]);
      const gap = depth[at] - z[i] - 0.72 / w;
      total[i] += w;
      blocked[i] += w * clamp(gap * 0.7);
    }
  }
  for (let i = 0; i < n; i++) {
    if (finish.getZ(i) >= 0.55) continue;
    const visibility = 1 - (0.91 * blocked[i]) / (total[i] || 1);
    finish.setW(i, Math.round(visibility * 31) / 31);
  }
  return true;
}

// Attach a normalized scalar without modifying any position, index, normal,
// authored colour or meshopt stream. The raw GLB stays valid for the host's
// collision reader. GLTFLoader exposes custom semantics in lower case.
export async function bakeKit(input) {
  const raw = gunzipSync(input);
  const headerEnd = 20 + raw.readUInt32LE(12);
  const table = JSON.parse(raw.subarray(20, headerEnd));
  const bin = raw.subarray(headerEnd + 8);
  if (
    raw.readUInt32LE(0) !== 0x46546c67 ||
    raw.readUInt32LE(headerEnd) !== bin.length ||
    table.buffers[0].byteLength !== bin.length
  )
    throw Error('Expected a single GLB binary chunk');
  const { nodes } = await readRigid(input);
  const extra = [],
    seen = new Set();
  let cursor = bin.length;
  for (const { mesh, name } of table.nodes) {
    if (mesh === undefined || seen.has(mesh)) continue;
    seen.add(mesh);
    const geo = nodes.get(name)?.geometry;
    if (!geo || name.endsWith('_lights') || !bakeOcclusion(geo)) continue;
    const f = geo.attributes.finish;
    let j = 0;
    for (const { attributes } of table.meshes[mesh].primitives) {
      const count = table.accessors[attributes.POSITION].count;
      // glTF vertex attributes start on four-byte boundaries. Padding is
      // zero, compresses well and is not copied into the runtime buffer.
      const bytes = Buffer.alloc(count * 4);
      for (let k = 0; k < count; k++) bytes[4 * k] = Math.round(255 * f.getW(j++));
      const bufferView =
        table.bufferViews.push({
          buffer: 0,
          byteOffset: cursor,
          byteLength: bytes.length,
          byteStride: 4,
          target: 34962
        }) - 1;
      attributes._FC_AO =
        table.accessors.push({
          bufferView,
          componentType: 5121,
          count,
          type: 'SCALAR',
          normalized: true
        }) - 1;
      extra.push(bytes);
      cursor += bytes.length;
    }
    if (j !== f.count) throw Error('Bake/primitive mismatch at ' + name);
  }
  if (!extra.length) return input;
  table.buffers[0].byteLength = cursor;
  const json = Buffer.from(JSON.stringify(table)),
    padding = Buffer.alloc(-json.length & 3, 0x20);
  const head = Buffer.from(raw.subarray(0, 20)),
    chunk = Buffer.from(raw.subarray(headerEnd, headerEnd + 8));
  head.writeUInt32LE(28 + json.length + padding.length + cursor, 8);
  head.writeUInt32LE(json.length + padding.length, 12);
  chunk.writeUInt32LE(cursor, 0);
  return gzipSync(Buffer.concat([head, json, padding, chunk, bin, ...extra]), { level: 6 });
}

const unpainted = new Set(['viewfinder', 'dragon', ...raidKits]);
const cache = new Map();
export function modelBytes(key) {
  const url = new URL('../assets/' + (key === 'hi-nu' ? '' : 'foundry/') + key + '.glb.gz', import.meta.url);
  if (!unpainted.has(key)) return readFileSync(url);
  if (!cache.has(key)) cache.set(key, bakeKit(readFileSync(url)));
  return cache.get(key);
}
export const contactBake = {
  name: 'baked-link-occlusion',
  setup(b) {
    b.onLoad({ filter: /\.glb\.gz$/ }, async ({ path }) => {
      const key = basename(path, '.glb.gz');
      if (!unpainted.has(key)) return;
      return { contents: await modelBytes(key), loader: b.initialOptions.loader['.gz'] };
    });
  }
};
