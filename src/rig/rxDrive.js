// Secondary weight transfer in chassis space, before wrist and foot IK.
// The action owns contact. Only the chassis keeps moving after a short
// input releases, and a new weapon always takes priority over that tail.
import { T, V, clamp, damp, smoothstep as ease } from '../common.js';

export function rxDrive(rig, a, dt, park, m) {
  const h = a.act;
  const drive = (rig.drive ??= {});
  const reset = park || drive.actor !== a || dt > 0.2 || a.down || a.dead;
  drive.actor = a;
  const free = !h && !a.stun && !a.down && !a.dead && !park;
  function track(key, goal, rise, fall) {
    const v = drive[key] || 0;
    return (drive[key] = reset ? goal : damp(v, goal, Math.abs(goal) > Math.abs(v) ? rise : fall, dt));
  }

  // A parry may be a single simulation tick. Finish catching the blow
  // even when that tick fell between two presentation frames.
  const catching = free && a.counter > 0.74;
  const guard = track('guard', free && (a.guard || catching) ? 1 : 0, 45, 17);
  const yaw = a.yaw || 0;
  const side = Math.cos(yaw),
    fore = Math.sin(yaw);
  const evade = free && a.dash && a.ddir;
  const bank = track('bank', evade ? evade.x * side - evade.z * fore : 0, 30, 14);
  const thrust = track(
    'thrust',
    evade ? evade.x * fore + evade.z * side : free && a.sprinting ? 0.52 : 0,
    31,
    12
  );
  const hit = !h && !a.down && a.reaction > 0 && a.impact;
  const phase = hit ? 1 - a.reaction / hit.duration : 1;
  const recoil = hit
    ? clamp(hit.power, 0, 1.4) * (0.4 + 0.6 * ease(phase, 0, 0.19)) * (1 - ease(phase, 0.22, 1))
    : 0;
  const back = hit ? -recoil * (hit.dir.x * fore + hit.dir.z * side) : 0;
  const torque = hit ? recoil * hit.side : 0;
  const shock = track('shock', back, 48, 18);
  const twist = track('twist', torque, 44, 16);
  const rush = h?.rx === 3 || (h?.rx === 5 && h.nt);
  const brace =
    rush && h.connected && Number.isFinite(h.contactTime) ? 1 - ease(h.t - h.contactTime, 0.04, 0.24) : 0;
  const arrest = track('arrest', brace, 36, 10);
  const end = m.ult ? m.drop : m.heavy ? m.follow : 0;
  const recover = track('recover', end, 24, 9);
  const tail = !h && free ? recover : 0;
  const body = rig.body,
    hip = rig.hip;
  const mobile = free && !a.aim ? 1 : 0;
  const lean = mobile * (0.53 * thrust + 0.21 * Math.abs(bank));
  const roll = -0.52 * bank * mobile - 0.23 * twist;
  const tuck = Math.abs(bank) * mobile + Math.abs(thrust) * 0.56 * mobile;
  const pitch = lean - 0.42 * shock + 0.17 * guard + 0.28 * tail + 0.16 * arrest;
  const turn = 0.46 * twist - 0.31 * guard + 0.29 * bank * mobile;
  hip.position.x += 0.52 * bank * mobile + 0.23 * twist;
  hip.position.z += 0.55 * lean - 0.51 * shock - 0.29 * guard + 0.34 * tail - 0.28 * arrest;
  hip.position.y -= 0.41 * guard + 0.32 * tuck + 0.25 * Math.abs(shock) + 0.49 * tail + 0.36 * arrest;
  hip.rotateY(turn * 0.29);
  body.rotateY(turn * 0.71);
  body.rotateX(pitch);
  body.rotateZ(roll);
  rig.head.rotateX(-0.65 * pitch);
  rig.head.rotateZ(-0.6 * roll);
  rig.head.rotateY(-0.7 * turn);
  drive.tuck = tuck;
  drive.plant = Math.max(guard, tail, arrest, Math.abs(shock));
  return drive;
}

const point = V(),
  origin = V(),
  projected = V();
const local = new T.Quaternion(),
  inverse = new T.Quaternion(),
  correction = new T.Quaternion();

// Redirect the follow-through along the deck with the shoulder. Keep the
// weapon length, grip and elbow rigid, even through a low finishing cut.
export function clearDeck(rig, actor) {
  if (actor.airborne || actor.down) return;
  for (const [i, blade] of rig.blades.entries()) {
    if (!blade.node.visible) continue;
    const arm = rig.arms[i].arm;
    const tip = rig.root.worldToLocal(blade.tip.getWorldPosition(point));
    if (tip.y >= 0.6) continue;
    const pivot = rig.root.worldToLocal(arm.getWorldPosition(origin));
    const height = tip.y <= 0 ? 0.3 : 0.3 + (tip.y * tip.y) / 1.2;
    const depth = height - tip.y;
    tip.sub(pivot);
    const radius = Math.sqrt(Math.max(0, tip.lengthSq() - (pivot.y - height) ** 2));
    // A straight-down cut has no azimuth. Roll the edge toward the
    // exit side before the arm passes vertical so it never flips over.
    const exit = actor.act?.heavy ? rig.arms[i].s : -rig.arms[i].s;
    projected.set(tip.x + exit * depth, 0, tip.z);
    if (projected.lengthSq() < 1e-6) projected.z = 1;
    projected.setLength(radius).y = height - pivot.y;
    local.copy(rig.body.quaternion).invert().multiply(inverse.copy(rig.hip.quaternion).invert());
    tip.applyQuaternion(local).normalize();
    projected.applyQuaternion(local).normalize();
    arm.quaternion.premultiply(correction.setFromUnitVectors(tip, projected));
  }
}
