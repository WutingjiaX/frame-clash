import { fitHelmet } from '../nuHelmet.js';
import { fitThirty } from '../thirtyFit.js';
import { contourFreedom } from '../freedomContour.js';
import { shapeImpulse } from '../impulseShell.js';

// These edits may replace vertex buffers or change the topology. Run the same
// code for source meshes, the inspection viewer and the build-time compiler.
// A compiled rig already contains these edits at every viewing distance.
export const masterKits = ['pilot_30th', 'freedom', 'impulse'];
export function prepareShape(name, rig) {
  if (rig.shaped) return rig;
  if (name === 'hi-nu') {
    const head = rig.nodes.get('head');
    if (!head?.geometry) throw Error('Missing helmet');
    head.geometry = fitHelmet(head.geometry);
  }
  if (name === 'pilot_30th') fitThirty(rig.nodes);
  if (name === 'freedom') contourFreedom(rig.nodes);
  if (name === 'impulse') shapeImpulse(rig.nodes);
  rig.shaped = true;
  return rig;
}
