import { RANGER, RAPTOR, HINU, MARK42, PT30, SF, SIEGE, XFRAME } from '../content/roster.js';
import { smoothstep } from '../common.js';

// Each pass has a cutting plane in chassis space. The active shoulder and
// tip share that plane; the core turns a fraction earlier than the blade.
// A thrust loads the elbow instead of faking a narrow sideways slash.
const slash = (span, rise, bank, drop, reach, fold, turn) => ({ span, rise, bank, drop, reach, fold, turn });
const lines = {
  [RANGER]: [
    slash(1.55, -0.14, 0.09, 0.15, 0.14, 0.41, 0.12),
    slash(-1.18, 1.36, -0.16, 0.32, 0.23, 0.64, -0.18),
    slash(0.23, -2.48, 0.08, 0.28, 0.42, 0.53, 0.09)
  ],
  [HINU]: [
    slash(1.2, -1.48, 0.29, 0.28, 0.17, 0.47, 0.21),
    slash(-1.77, 0.12, -0.23, 0.38, 0.22, 0.45, -0.23),
    slash(0.07, 0.14, -0.12, 0.41, 0.68, 1.08, 0.35)
  ],
  [RAPTOR]: [
    slash(1.24, 0.69, 0.26, 0.32, 0.39, 0.31, 0.24),
    slash(-1.24, 0.69, -0.26, 0.32, 0.39, 0.31, -0.24),
    slash(1.96, -0.3, 0.18, 0.26, 0.23, 0.58, 0.39),
    slash(-0.88, -1.89, -0.24, 0.32, 0.33, 0.61, -0.31)
  ],
  [SF]: [
    slash(1.04, -1.5, 0.26, 0.23, 0.18, 0.62, 0.12),
    slash(-1.04, -1.5, -0.26, 0.23, 0.18, 0.62, -0.12),
    slash(0.64, 1.85, -0.25, 0.39, 0.21, 0.45, 0.16),
    slash(-1.87, 0.23, 0.32, 0.27, 0.41, 0.52, -0.48)
  ],
  [PT30]: [
    slash(-1.56, 0.23, -0.21, 0.24, 0.18, 0.67, -0.21),
    slash(0.53, 1.76, 0.14, 0.44, 0.21, 0.68, 0.24),
    slash(-0.21, -2.61, -0.08, 0.38, 0.42, 0.62, -0.13)
  ],
  [SIEGE]: [slash(0, 0, -0.13, 0.31, 0.35, 1, 0.08), slash(0, 0, 0.17, 0.54, 0.54, 1.16, 0.14)],
  [MARK42]: [
    slash(0, 0.08, 0.16, 0.14, 0.21, 0.66, 0.25),
    slash(0, 0.75, -0.2, 0.38, 0.25, 0.81, -0.21),
    slash(0, 0, 0.23, 0.32, 0.38, 1, 0.22)
  ],
  [XFRAME]: [
    slash(0.08, 0.05, 0.1, 0.17, 0.5, 0.83, 0.13),
    slash(-1.73, -0.06, -0.27, 0.29, 0.25, 0.53, -0.31),
    slash(0.36, 1.98, 0.14, 0.42, 0.27, 0.74, 0.23)
  ]
};
export function cutPlane(rig, h) {
  if (rig.custom || !h || h.over || h.kind !== 'slash' || (h.style && h.style !== 'normal')) return null;
  return lines[rig.id]?.[h.step] ?? null;
}

export function loadCut(rig, swing) {
  const { plane: p, phase, u, drive, swing: amount } = swing;
  if (!p) return;
  const load = amount * smoothstep(u, 0, 0.15) * (1 - smoothstep(phase, -0.14, 0.04));
  const pass = amount * smoothstep(phase, -0.14, 0.19) * (1 - smoothstep(u, 0.66, 1));
  // The hips lead on the backswing and brake first. The shoulders
  // cross the centre later and continue to carry the edge past the hit.
  const pivot = amount * smoothstep(u, 0, 0.16) * (1 - smoothstep(u, 0.71, 1));
  const hips = (2 * smoothstep(phase, -0.22, 0.105) - 1) * pivot * p.turn;
  const turn = (pass - load) * p.turn;
  rig.hip.position.y -= p.drop * (1.37 * load + 0.78 * pass);
  rig.hip.position.z += p.reach * (drive - 1.17 * load + 0.79 * pass);
  rig.hip.rotation.y += 0.69 * hips;
  rig.body.rotation.y += 0.78 * turn;
  rig.body.rotation.z += p.bank * (1.26 * load - 1.31 * pass);
  rig.body.rotation.x += 0.13 * drive + 0.09 * p.rise * (load - pass);
  rig.head.rotation.y -= 0.81 * turn + 0.48 * hips;
  rig.head.rotation.x -= 0.08 * p.rise * (load - pass);
}
