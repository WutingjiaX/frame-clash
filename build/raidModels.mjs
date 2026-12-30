import { readFileSync } from 'node:fs';
import { modelBytes } from './occlusion.mjs';
import { gunzipSync } from 'node:zlib';
import { rigidSurfaces } from '../src/physics/raidSource.js';
import { collisionLinks, raidKits } from '../src/raidKits.js';
import { readRigid } from '../src/rigid.js';

function same(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

// A GLB can be valid for Three without being a supported rigid collision
// mesh. Check both decoders against the actual shipped bytes before release.
export async function checkRaidModels() {
  for (const name of raidKits) {
    const bytes = await modelBytes(name);
    // Compare the decorated web payload directly to the server source.
    // An accidental change to an offset, index or vertex during baking
    // must not move a single hit surface relative to the displayed hull.
    const original = readFileSync(new URL('../assets/foundry/' + name + '.glb.gz', import.meta.url));
    const server = rigidSurfaces(gunzipSync(original));
    const browser = collisionLinks((await readRigid(bytes)).nodes);
    if (browser.size !== server.size) throw Error('Joint count mismatch in ' + name);
    for (const [joint, link] of server) {
      const visible = browser.get(joint);
      const a = link.surface, b = visible?.surface;
      if (!visible || link.parent !== visible.parent || !same(link.offset, visible.offset)
          || !!a !== !!b || (a && (!same(a.positions, b.positions) || !same(a.indices, b.indices))))
        throw Error('Raid render and hit surfaces differ at ' + name + '/' + joint);
    }
  }
}
