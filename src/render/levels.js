import { plateBatch } from './plates.js';
import { BufferAttribute, BufferGeometry } from 'three';

// Variants keep the original bounds and attributes. Poses, weapon sockets,
// contact points and collision stay independent of the presentation tier.
const levels = new WeakMap();
export const supportsLevels = (geo) => levels.has(geo);
export function addLevels(base, lods) {
  if (!lods?.some(Boolean)) return;
  const variants = [base];
  for (const indices of lods) {
    if (!indices) {
      variants.push(variants.at(-1));
      continue;
    }
    const g = new BufferGeometry();
    g.name = base.name;
    g.userData = base.userData;
    g.boundingBox = base.boundingBox;
    g.boundingSphere = base.boundingSphere;
    for (const [key, attr] of Object.entries(base.attributes)) g.setAttribute(key, attr);
    g.setIndex(new BufferAttribute(indices, 1));
    variants.push(g);
  }
  for (const g of variants) levels.set(g, variants);
}

// Repeated parts share their vertex and index buffers, including the LOD
// variants. Only per-socket attributes differ. Do not opt a second draw
// into the first draw's transform palette.
export function jointView(base, name, overrides) {
  const source = levels.get(base) || [base];
  const views = source.map((original) => {
    const g = new BufferGeometry();
    g.name = name;
    g.userData.shared = true;
    g.boundingBox = original.boundingBox;
    g.boundingSphere = original.boundingSphere;
    Object.assign(g.attributes, original.attributes, overrides);
    g.setIndex(original.index);
    return g;
  });
  if (views.length > 1) for (const g of views) levels.set(g, views);
  base.addEventListener('dispose', () => {
    for (const g of views) g.dispose();
  });
  return views[0];
}

// Thresholds are in physical screen pixels. A dead band keeps a chasing
// camera near a boundary from swapping a high-contrast contour every frame.
export function distanceTier(height, previous, quality) {
  const near = [680, 390, 270][quality],
    far = [170, 104, 72][quality];
  if (height > near * (previous === 0 ? 0.87 : 1.08)) return 0;
  if (height > far * (previous === 2 ? 1.12 : 0.87)) return 1;
  return 2;
}
function bind(rig) {
  const list = [];
  rig.root.traverse((o) => {
    const variants = levels.get(o.geometry);
    if (!variants && !o.userData.switchable) return;
    list.push({ mesh: o, variants: o.userData.switchable ? null : variants });
    if (o.castShadow) {
      // WebGLShadowMap draws synchronously between these two public hooks.
      // Only the index range changes. The renderer uploads each buffer once.
      // Transforming suits can replace a complete mesh between two draws.
      let saved;
      o.onBeforeShadow = (_r, _o, _c, _s, g) => {
        saved = g.index;
        g.index = levels.get(g)?.[2].index ?? saved;
      };
      o.onAfterShadow = (_r, _o, _c, _s, g) => {
        g.index = saved;
      };
    }
  });
  return list;
}
function select(rec, level) {
  if (rec.batch?.shell.visible) {
    rec.batch.select(level);
    return;
  }
  for (const { mesh, variants } of rec.partsLOD) {
    const tiers = variants ?? levels.get(mesh.geometry);
    if (tiers) mesh.geometry = tiers[level];
  }
}
export function preparePilots(rigs, camera, pixels, quality, mirror, scene, cabin) {
  const focal = pixels * Math.abs(camera.projectionMatrix.elements[5]) * 0.5;
  for (const rec of rigs.values()) {
    const root = rec.rig.root;
    if (!root.visible) continue;
    rec.partsLOD ??= bind(rec.rig);
    if (!rec.partsLOD.length) continue;
    const distance = camera.position.distanceTo(root.position);
    rec.level = distanceTier((5.9 * focal) / Math.max(1, distance), rec.level, quality);
    const level = mirror ? 2 : rec.level;
    // Cockpit rendering needs individual hand and weapon layer masks.
    if (scene && rec !== cabin) {
      if (rec.batch === undefined) rec.batch = plateBatch(rec.rig, scene);
      if (rec.batch) {
        rec.batch.begin(level);
        continue;
      }
    }
    select(rec, level);
  }
}
export function restorePilots(rigs) {
  for (const rec of rigs.values()) if (rec.partsLOD?.length) select(rec, rec.level);
}
