// Shared rigid mesh storage. Runtime load jobs and headless art checks both
// install decoded scenes here. A pose owns its transforms, never these buffers.
const kits = new Map();
const resolveKit = (key) => key === 'hardware' && kits.has('modules') ? 'modules' : key;
export const foundryReady = (key) => kits.has(resolveKit(key));
export function installRig(name, rig) {
  for (const { geometry } of rig.nodes.values()) {
    if (!geometry) continue;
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
