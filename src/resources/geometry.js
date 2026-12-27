// Plain data across the worker boundary. Shared links are encoded once, not
// once per attachment. Transfer the underlying arrays without cloning them.
import { addLevels } from '../render/levels.js';
import {
  AnimationClip,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Quaternion,
  Sphere,
  Vector3,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack,
  NumberKeyframeTrack
} from 'three';
const trackTypes = { vector: VectorKeyframeTrack, quaternion: QuaternionKeyframeTrack, number: NumberKeyframeTrack };
export function exportRig({ nodes, animations, batchable = false }) {
  const buffers = new Set(),
    ids = new Map(),
    meshes = [];
  const transfer = (a) => {
    buffers.add(a.buffer);
    return a;
  };
  const attr = (a) => [transfer(a.array), a.itemSize, a.normalized];
  function mesh(g) {
    if (!g) return -1;
    if (ids.has(g)) return ids.get(g);
    const id = meshes.length;
    ids.set(g, id);
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingSphere) g.computeBoundingSphere();
    meshes.push({
      name: g.name,
      index: attr(g.index),
      attributes: Object.entries(g.attributes).map(([k, v]) => [k, attr(v)]),
      min: g.boundingBox.min.toArray(),
      max: g.boundingBox.max.toArray(),
      center: g.boundingSphere.center.toArray(),
      radius: g.boundingSphere.radius
    });
    return id;
  }
  const links = Array.from(nodes.values(), (n) => [
    n.name,
    n.parent,
    n.position.toArray(),
    n.quaternion.toArray(),
    n.scale.toArray(),
    mesh(n.geometry)
  ]);
  const clips = animations.map((c) => [
    c.name,
    c.duration,
    c.tracks.map((t) => [t.ValueTypeName, t.name, transfer(t.times), transfer(t.values), t.getInterpolation()])
  ]);
  return { data: { links, meshes, clips, batchable }, buffers: Array.from(buffers) };
}
export function importRig({ links, meshes, clips, batchable = false, pool = null }) {
  const vec = (v) => new Vector3().fromArray(v);
  let plates = null;
  if (pool) {
    const shared = pool.attributes.map(([name, attr]) => [name, new BufferAttribute(...attr)]);
    const geometry = pool.tiers.map((index) => {
      const g = new BufferGeometry();
      g.name = 'Rigid plates';
      g.userData.shared = true;
      for (const [name, a] of shared) g.setAttribute(name, a);
      g.setIndex(new BufferAttribute(index, 1));
      return g;
    });
    plates = { geometry, count: pool.count };
  }
  let plate = 0;
  const geometries = meshes.map((m) => {
    const geo = new BufferGeometry();
    geo.name = m.name;
    geo.userData.shared = true;
    if (plates && !m.separate) {
      geo.userData.plate = plate++;
      geo.userData.pool = plates;
    }
    geo.setIndex(new BufferAttribute(...m.index));
    for (const [name, attr] of m.attributes) geo.setAttribute(name, new BufferAttribute(...attr));
    geo.boundingBox = new Box3(vec(m.min), vec(m.max));
    geo.boundingSphere = new Sphere(vec(m.center), m.radius);
    addLevels(geo, m.lods);
    return geo;
  });
  const nodes = new Map(
    links.map(([name, parent, p, q, s, i]) => [
      name,
      {
        name,
        parent,
        position: vec(p),
        quaternion: new Quaternion().fromArray(q),
        scale: vec(s),
        geometry: geometries[i]
      }
    ])
  );
  const animations = clips.map(
    ([name, duration, tracks]) =>
      new AnimationClip(
        name,
        duration,
        tracks.map(([type, ...args]) => new trackTypes[type](...args))
      )
  );
  return { nodes, animations, batchable };
}
