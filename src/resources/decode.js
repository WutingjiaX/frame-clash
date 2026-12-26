import { streaming } from './bytes.js';
import { decodeAsset } from './jobs.js';
import { importRig } from './geometry.js';

const field = typeof __FIELD_RIGS__ === 'undefined' ? null : __FIELD_RIGS__;
// A missing optional optimisation shouldn't prevent a pilot from entering.
export async function loadFieldRig(name, source) {
  if (field?.[name]) {
    try {
      return await loadRig(field[name]);
    } catch (error) {
      console.warn('读取战斗模型失败，改用原始场景', error);
    }
  }
  return loadRig(source);
}

export async function loadRig(source) {
  if (!streaming) {
    const { readRigid } = await import('../rigid.js');
    return readRigid(source);
  }
  const rig = await decodeAsset('rig', source, async (packed) => {
    const { decodePacket } = await import('./packet.js');
    return (await decodePacket(packed)).data;
  });
  return importRig(rig);
}
