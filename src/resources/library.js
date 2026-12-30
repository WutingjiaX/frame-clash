import { socketSurface } from '../render/partLayout.js';

// Shared rigid mesh storage. Runtime load jobs and headless art checks both
// install decoded scenes here. A pose owns its transforms, never these buffers.
const kits = new Map();
const resolveKit = (key) => key === 'hardware' && kits.has('modules') ? 'modules' : key;
export const foundryReady = (key) => kits.has(resolveKit(key));
export function installRig(name, rig) {
  // A skin swap fetches the library geometry by name. Bind stable logical
  // joints once at install time, even for mirrored limbs and alternate palms.
  const skins = name === 'dragon' ? new Map() : null;
  for (const [link, node] of rig.nodes) {
    if (!node.geometry) continue;
    const socket = skins && /^[^_]+_(.+)_(?:skin|open)$/.exec(link)?.[1];
    if (socket) {
      if (!skins.has(socket)) skins.set(socket, skins.size);
      node.geometry = socketSurface(node.geometry, socket, skins.get(socket));
    }
    const { geometry } = node;
    geometry.userData.foundry = name;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
  }
  kits.set(name, rig);
}
export function library(name) {
  const kit = kits.get(resolveKit(name));
  if (!kit) throw Error('Unloaded Blender scene ' + name);
  return kit;
}
export function asset(kit, key) {
  const geo = library(kit).nodes.get(key)?.geometry;
  if (!geo) throw Error('Missing Blender mesh ' + kit + '/' + key);
  return geo;
}
