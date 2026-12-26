import { gunzipSync } from 'fflate';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { readRigid } from '../rigid.js';
import { platePool } from './plates.js';
import { exportRig } from './geometry.js';

const types = { Float32Array, Uint16Array, Uint32Array, Int8Array, Uint8Array, Int16Array };
// Compiled assets and source GLBs use the same structured-clone contract.
// No URL, external path or executable code is taken from the asset header.
export async function decodePacket(bytes) {
  if (bytes[0] !== 70 || bytes[1] !== 67 || bytes[2] !== 82 || bytes[3] !== 49)
    return exportRig(await readRigid(bytes));
  await MeshoptDecoder.ready;
  const body = gunzipSync(bytes.subarray(4));
  const size = new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(0, true);
  const start = 4 + Math.ceil(size / 4) * 4;
  if (start > body.length) throw Error('Truncated model table');
  const buffers = new Set();
  const data = JSON.parse(new TextDecoder().decode(body.subarray(4, 4 + size)), (_, v) => {
    if (!v?.arrayType) return v;
    const { arrayType, count, offset, encoded, mode, stride } = v;
    if (
      !Object.hasOwn(types, arrayType) ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      count > 16777216 ||
      !Number.isSafeInteger(offset) ||
      offset < 0
    )
      throw Error('Invalid geometry range');
    const Type = types[arrayType];
    let out;
    if (encoded) {
      const source = body.subarray(start + offset, start + offset + encoded);
      out = new Type(count);
      if (source.length !== encoded || !(stride > 0) || out.byteLength % stride) throw Error('Truncated geometry');
      MeshoptDecoder.decodeGltfBuffer(new Uint8Array(out.buffer), out.byteLength / stride, stride, source, mode);
    } else {
      // Don't keep the entire inflated packet alive through a tiny unencoded
      // track or index table. Encoded streams already own their output.
      out = new Type(body.buffer, body.byteOffset + start + offset, count).slice();
    }
    return out;
  });
  if (data.shaped) data.pool = platePool(data.meshes.filter((m) => !m.separate));
  for (const m of data.meshes) {
    for (const [, [a]] of m.attributes) buffers.add(a.buffer);
    for (const index of [m.index[0], ...m.lods]) if (index) buffers.add(index.buffer);
  }
  if (data.pool) {
    for (const [, [a]] of data.pool.attributes) buffers.add(a.buffer);
    for (const a of data.pool.tiers) buffers.add(a.buffer);
  }
  for (const [, , tracks] of data.clips)
    for (const [, , times, values] of tracks) {
      buffers.add(times.buffer);
      buffers.add(values.buffer);
    }
  return { data, buffers: Array.from(buffers) };
}
