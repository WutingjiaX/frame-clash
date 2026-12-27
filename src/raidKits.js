import { raidBosses } from './raidData.js';
import { nodeRaidSource } from './physics/raidSource.js';

export const raidKits = raidBosses.map(({ model }) => model);
const resident = new Map();

// One collision source for the offline build, streamed build and replay host.
// Rendering LODs can change only the visible index, never this source.
export function collisionLinks(nodes) {
  const links = new Map();
  for (const { name, parent, position, geometry } of nodes.values()) {
    const surface = geometry ? {
      positions: geometry.attributes.position.array,
      indices: geometry.index.array
    } : null;
    links.set(name, { name, parent, offset: position.toArray(), surface });
  }
  return links;
}

export function bindRaidKit(key, nodes) {
  resident.set(key, collisionLinks(nodes));
}

export function raidKit(boss) {
  const key = raidKits[boss];
  if (!resident.has(key) && typeof __STREAM__ === 'undefined') resident.set(key, nodeRaidSource(key, new URL('../', import.meta.url)));
  if (!resident.has(key)) throw Error('Missing collision kit ' + key);
  return resident.get(key);
}
