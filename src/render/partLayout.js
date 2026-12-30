// Coordinates are in the unposed link, including in the GPU plate palette.
// W packs a damage channel, a surface family and a maintenance stencil variant.
// The same bytes are used by the master mesh and both index-only LODs.
import { BufferAttribute } from 'three';
import { jointView } from './levels.js';

export const BODY = 6;
export const PANEL = 0,
  ENGINE = 1,
  OPTICS = 2,
  FABRIC = 3,
  RUBBER = 4,
  FACE = 5,
  TOOL = 6;

export function linkCode(name = '') {
  const key = name.replace(/^(blue|red)_/, '').replace(/_(skin|plates)$/, '');
  let zone = BODY;
  if (/head|neck|sensor|optic|cheek|jaw|brow|antenna|faceGuard|crest|halo/i.test(key)) zone = 0;
  else if (
    /arm|hand|finger|cuff|buckler|shoulder|bracer|wrist|aftPort|sleeve|elbow|pauldron|shield|petal[LR][LR]$|coffee/i.test(
      key
    )
  )
    zone = /shield|buckler|coffee|^petal[LR][LR]$|L\d*$/i.test(key) ? 1 : 2;
  else if (/thigh|hip|shin|foot|ankle|greave|calf|knee|caster|sneaker|belt/i.test(key)) zone = 3;
  else if (/wing|rack|binder|dragoon|vanes|petal|fin\d|leaf[AB]/i.test(key)) zone = 5;
  else if (/pack|jet|drive|tank|thruster|nozzle|exhaust|seat|reheat|disc|hoist|guns/i.test(key)) zone = 4;
  else if (/rifle|barrel|magnum|sword|cannon|keyboard|blade|^slide[LR]$/i.test(key)) zone = 2;

  let family = PANEL;
  if (/hoodie|^sleeve|^seat$/i.test(key)) family = FABRIC;
  else if (/sneaker|caster|hose|tire/i.test(key)) family = RUBBER;
  else if (/^Head$|^Sweat$/.test(key)) family = FACE;
  else if (zone === 0) family = OPTICS;
  else if (/jet|driveCore|thruster|nozzle|exhaust|reheat/i.test(key)) family = ENGINE;
  else if (/rifle|barrel|magnum|cannon|saber|sword|hand|keyboard|blade/i.test(key)) family = TOOL;
  const variant = /wing|binder|dragoon|shield|shoulder|pauldron/i.test(key)
    ? 1
    : /leg|shin|knee|forearm|elbow|sleeve/i.test(key)
      ? 2
      : /backpack|pack|skirt|jet|thigh/i.test(key)
        ? 3
        : 0;
  return zone + family * 8 + variant * 64;
}

export function packLink(position, min, max, code) {
  const bytes = new Uint8Array((position.length / 3) * 4);
  const scale = min.map((v, axis) => 255 / Math.max(0.00001, max[axis] - v));
  for (let p = 0, t = 0; p < position.length; p += 3, t += 4) {
    for (let j = 0; j < 3; j++) {
      bytes[t + j] = Math.min(255, Math.max(0, Math.round((position[p + j] - min[j]) * scale[j])));
    }
    bytes[t + 3] = code;
  }
  return bytes;
}

// For worker-decoded packets, pack before platePool() takes its shared views.
export function decorateLinks(meshes, batchable) {
  let i = batchable ? meshes.filter((m) => !m.separate).length : 0;
  for (const m of meshes) {
    const pos = m.attributes.find(([name]) => name === 'position')?.[1];
    if (!pos || pos[1] !== 3 || !m.attributes.some(([name]) => name === 'finish')) continue;
    const link = packLink(pos[0], m.min, m.max, linkCode(m.name));
    m.attributes.push(['hullLink', [link, 4, true]]);
    if (!batchable || m.separate) {
      m.attributes.push(['plateId', [new Uint8Array(link.length / 4).fill(i++), 1, false]]);
    }
  }
}

// Unpacked GLBs, including inspection masters, never need a second copy of
// the streams. Shared geometry is described once, never once per pilot.
export function describePlate(g, serial = 0) {
  if (!g || g.attributes.hullLink || !g.attributes.finish) return;
  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const bytes = packLink(g.attributes.position.array, min.toArray(), max.toArray(), linkCode(g.name));
  g.setAttribute('hullLink', new BufferAttribute(bytes, 4, true));
  if (!g.attributes.plateId) {
    g.setAttribute('plateId', new BufferAttribute(new Uint8Array(bytes.length / 4).fill(serial), 1));
  }
}

// Some source files mirror a single mesh across both sides, or reuse it
// on several detachable shields. A hole belongs to just one of those links.
// Values above 255 live outside the GPU transform palette's index range.
const socketViews = new WeakMap();
export function socketSurface(base, name, index) {
  describePlate(base);
  const id = 256 + index;
  let map = socketViews.get(base);
  if (!map) socketViews.set(base, (map = new Map()));
  const code = linkCode(name),
    key = id * 256 + code;
  if (map.has(key)) return map.get(key);
  const link = base.attributes.hullLink;
  const overrides = { plateId: new BufferAttribute(new Uint16Array(link.count).fill(id), 1) };
  if (link.array[3] !== code) {
    const bytes = link.array.slice();
    for (let i = 3; i < bytes.length; i += 4) bytes[i] = code;
    overrides.hullLink = new BufferAttribute(bytes, 4, true);
  }
  const view = jointView(base, name, overrides);
  map.set(key, view);
  return view;
}
