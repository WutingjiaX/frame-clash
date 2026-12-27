import { readFileSync } from 'node:fs';
import { readRigid } from '../src/rigid.js';
import { installRig } from '../src/resources/library.js';

export async function installSource(name) {
  const rig = await readRigid(readFileSync(new URL('../assets/foundry/' + name + '.glb.gz', import.meta.url)));
  installRig(name, rig);
  return rig;
}
