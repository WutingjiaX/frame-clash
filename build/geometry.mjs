import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder as encoder, MeshoptSimplifier as reducer } from 'meshoptimizer';
import { BufferAttribute } from 'three';
import { storeField } from './streams.mjs';
import { readRigid } from '../src/rigid.js';
import { chassis } from '../src/content/roster.js';
import { masterKits } from '../src/resources/masters.js';
import { exportRig } from '../src/resources/geometry.js';

// Keep production masters, transforms, bind poses, clips and every moving
// joint intact. Distances below are relative to each separate rigid link.
export const fieldKits = [...new Set(chassis.map((art) => art.deck || (art.field && art.model)).filter(Boolean))];
const weights = [0.001, 0.001, 0.001, 0.012, 0.012, 0.012, 0.012, 0.02];
function features(g) {
  const { normal: n, color: c, finish: f } = g.attributes;
  const v = new Float32Array(c.count * weights.length);
  for (let i = 0, j = 0; i < c.count; i++) {
    v[j++] = n.getX(i);
    v[j++] = n.getY(i);
    v[j++] = n.getZ(i);
    v[j++] = c.getX(i);
    v[j++] = c.getY(i);
    v[j++] = c.getZ(i);
    v[j++] = f.getY(i);
    v[j++] = f.getZ(i);
  }
  return v;
}
function simplify(g, indices, attrs, error) {
  if (indices.length <= 360) return indices;
  const [out] = reducer.simplifyWithAttributes(
    indices,
    g.attributes.position.array,
    3,
    attrs,
    weights.length,
    weights,
    null,
    Math.max(180, Math.floor(indices.length / 60) * 3),
    error,
    ['Prune', 'Permissive', 'PreserveFolds']
  );
  return out.length >= 180 && out.length < indices.length * 0.98 ? out : indices;
}
function compact(g, reduce, skins) {
  if (!reduce && !skins) {
    // Standard meshes retain every original triangle and the studio vertex order.
    const src = new Uint32Array(g.index.array),
      attrs = features(g);
    const candidate = simplify(g, src, attrs, 0.0022);
    const mid = candidate.length < src.length * 0.8 ? candidate : src,
      far = simplify(g, mid, attrs, 0.007);
    const narrow = (a) => (g.attributes.position.count <= 65535 ? new Uint16Array(a) : a);
    return [mid === src ? null : narrow(mid), far === mid ? null : narrow(far)];
  }
  // Alternate skins retain the entire close-up mesh, but reordering the
  // vertex streams once gives the GPU and the triangle codec better locality.
  const input = new Uint32Array(g.index.array);
  const hi = reduce ? simplify(g, input, features(g), 0.0004) : input;
  const [remap, count] = encoder.reorderMesh(hi, true, false);
  const narrow = (indices) => (count <= 65535 ? new Uint16Array(indices) : indices);
  for (const [key, a] of Object.entries(g.attributes)) {
    const n = a.itemSize,
      values = new a.array.constructor(count * n);
    for (let i = 0; i < remap.length; i++) {
      const j = remap[i];
      if (j !== 0xffffffff) for (let k = 0; k < n; k++) values[n * j + k] = a.array[n * i + k];
    }
    g.setAttribute(key, new BufferAttribute(values, n, a.normalized));
  }
  g.setIndex(new BufferAttribute(narrow(hi), 1));
  const values = features(g);
  const mid = simplify(g, hi, values, reduce ? 0.0018 : 0.0022),
    far = simplify(g, mid, values, reduce ? 0.006 : 0.007);
  return [mid === hi ? null : narrow(mid), far === mid ? null : narrow(far)];
}

// A short JSON table + aligned binary ranges, one vertex stream per link,
// cheaper tiers need only indices. Poses and track values are always lossless.
export function encodeGeometry(data, skins = false) {
  const shared = new Map();
  const parts = [],
    formats = new Map();
  for (const mesh of data.meshes) {
    for (const array of [mesh.index[0], ...(mesh.lods || [])]) {
      if (array) formats.set(array, { mode: skins ? 'TRIANGLES' : 'INDICES', data: array, stride: array.BYTES_PER_ELEMENT });
    }
    for (const [name, [array, size]] of mesh.attributes)
      formats.set(array, { mode: 'ATTRIBUTES', ...storeField(name, array, size) });
  }
  let offset = 0;
  const table = Buffer.from(
    JSON.stringify(data, (key, value) => {
      if (!ArrayBuffer.isView(value)) return value;
      const { data: stream = value, mode, stride, grid, palette } = formats.get(value) || {};
      let buffer = Buffer.from(stream.buffer, stream.byteOffset, stream.byteLength);
      const record = { arrayType: stream.constructor.name, offset, count: stream.length, grid, palette };
      if (mode && buffer.length > 128 && buffer.length % stride === 0 && (mode !== 'ATTRIBUTES' || stride % 4 === 0)) {
        const encoded = encoder.encodeGltfBuffer(buffer, buffer.length / stride, stride, mode);
        if (encoded.length < buffer.length) {
          buffer = encoded;
          Object.assign(record, { mode, stride, encoded: buffer.length });
        }
      }
      // Several skins can share a silhouette with different materials.
      // Reuse matching byte ranges in the packet, never mutable GPU buffers.
      if (skins && buffer.length >= 256) {
        const key = createHash('sha256').update(buffer).digest('hex');
        const saved = shared.get(key);
        if (saved && Buffer.compare(saved.bytes, buffer) === 0) return { ...record, offset: saved.offset };
        shared.set(key, { offset, bytes: buffer });
      }
      const padding = -buffer.length & 3;
      parts.push(buffer, Buffer.alloc(padding));
      offset += buffer.length + padding;
      return record;
    })
  );
  const header = Buffer.alloc(4);
  header.writeUInt32LE(table.length);
  const body = gzipSync(Buffer.concat([header, table, Buffer.alloc(-table.length & 3), ...parts]), { level: 6 });
  body[9] = 255;
  return Buffer.concat([Buffer.from('FCR1'), body]);
}
export async function compileRig(name) {
  await Promise.all([encoder.ready, reducer.ready]);
  const input = readFileSync('assets/' + (name === 'hi-nu' ? '' : 'foundry/') + name + '.glb.gz');
  const rig = await readRigid(input);
  // Only stable, shader-compatible rigid shells can share a palette draw.
  const skins = chassis.some((art) => art.model === name && art.skins);
  rig.batchable = !skins;
  const stats = [0, 0, 0, 0],
    levels = [];
  const meshes = new Set([...rig.nodes.values()].map((n) => n.geometry).filter(Boolean));
  for (const g of meshes) {
    stats[0] += g.index.count / 3;
    const [mid, far] = compact(g, masterKits.includes(name), skins);
    const vertexCount = g.attributes.position.count;
    for (const v of Object.values(g.attributes)) {
      if (v.count !== vertexCount) throw Error(name + '/' + g.name + ' has mismatched vertex attributes');
    }
    for (const index of [g.index.array, mid, far]) {
      if (index && (index.length % 3 || index.some((i) => i >= vertexCount)))
        throw Error(name + '/' + g.name + ' has invalid triangle indices');
    }
    // Snap only render attributes to a common grid. The deviation per axis is
    // at most 1/131072 world units. Keep normals within .007 degrees of source.
    for (const [key, q] of [
      ['position', 65536],
      ['normal', 8192]
    ]) {
      const a = g.attributes[key].array;
      if (a instanceof Float32Array) for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * q) / q;
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    levels.push([mid, far]);
    stats[1] += g.index.count / 3;
    stats[2] += (mid || g.index.array).length / 3;
    stats[3] += (far || mid || g.index.array).length / 3;
  }
  const { data } = exportRig(rig);
  data.meshes.forEach((m, i) => (m.lods = levels[i]));
  // The Hi-ν fin groups already use instancing. The independent fighter
  // docks on a moving socket and doesn't share the chest material.
  for (const [link, , , , , id] of data.links) {
    if (id >= 0 && ((name === 'hi-nu' && /^(fin|leaf[AB])\d$/.test(link)) || link === 'Outrider'))
      data.meshes[id].separate = true;
  }
  const packet = encodeGeometry(data, skins);
  console.log(name, 'triangles', stats.join(' / '), 'bytes', input.length, '→', packet.length);
  return packet;
}

// Stock loadouts need only four solid props from the full workshop pack.
// They are attached independently by the client, never by animation tracks.
export async function compileHardware() {
  await encoder.ready;
  const source = await readRigid(readFileSync('assets/foundry/modules.glb.gz'));
  const nodes = new Map();
  for (const name of ['MXESlide', 'MXJSlide', 'Clevis', 'Damper']) {
    const node = source.nodes.get(name);
    if (!node?.geometry) throw Error('Missing shared prop ' + name);
    nodes.set(name, { ...node, parent: '' });
  }
  const { data } = exportRig({ nodes, animations: [] });
  return encodeGeometry(data);
}
