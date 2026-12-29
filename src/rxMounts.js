// Chassis coordinates, +Z forward. Shared by the fixed tick and the arm IK.
// The mount is the grip (or shield hub). The bore is in weapon space.
import { T, V, UP, smoothstep } from './common.js';
import { focusPoint } from './wear.js';

export const rushReach = (nt) => nt ? 8.8 : 5.85;
export const magTip = V(0, 3.463, -0.37),
  tubeTip = V(0, 4, -0.94);
export const gatTip = (side) => V(side * 0.37, -1.84, -0.41);
export const browTip = (side) => V(side * 0.321, 0.123, 0.48);
const turn = (x, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'));

export function shieldOffset(t, i) {
  const theta = (i * Math.PI * 2) / 3 + t * 1.6;
  const r = smoothstep(t, 0.16, 0.46) * (1 - smoothstep(t, 3.16, 3.59));
  return V(2.18 * (1 - r) + 11 * r * Math.sin(theta), 6.32 + 3.62 * r * Math.cos(theta), 1.28 + 2.1 * r);
}

export function station(a, key, b = a.act?.target || a.target, time = a.act?.t || 0) {
  const pod = key.startsWith('pod'),
    head = key.startsWith('head'),
    shield = pod || key.startsWith('shield');
  const rack = pod ? Number(key[3]) : -1,
    side = key.endsWith('L') ? 1 : -1;
  const tube = key === 'launcher',
    high = !!(a.awake || a.act?.nt);
  const hub = pod
    ? shieldOffset(time, rack)
    : head
      ? V(0, high ? 8.735 : 8.256, 0.29)
      : shield
        ? V(2.23, 6.41, 1.79)
        : tube
          ? V(-2.12, high ? 7.94 : 7.53, 1.38)
          : V(-1.19, high ? 7.12 : 6.82, 1.64);
  const bore = head ? browTip(side) : shield ? gatTip(side) : tube ? tubeTip : magTip;
  const aim =
    b?.p && a.p
      ? focusPoint(a, b, b.port ? 4.1 : 4.45)
          .sub(a.p)
          .applyAxisAngle(UP, -a.yaw)
      : V(0, 5, 50);
  const axis = aim.clone().sub(hub);
  const yaw = Math.atan2(axis.x, Math.max(0.45, axis.z));
  const pitch = Math.atan2(axis.y, Math.max(1, Math.hypot(axis.x, axis.z)));
  const q = turn(-pitch, yaw);
  if (pod) q.multiply(turn(0, 0, -rack * 2.094 - time * 1.6));
  if (!head) q.multiply(turn(shield ? -Math.PI / 2 : Math.PI / 2));
  return { hub, q, bore, aim };
}

export function emission(a, key, b) {
  const { hub, bore, q } = station(a, key, b);
  return bore.clone().applyQuaternion(q).add(hub).applyAxisAngle(UP, a.yaw).add(a.p);
}

// Never let a protruding barrel skip a close victim or a thin wall.
export function safeEmission(sim, a, key, b) {
  const from = emission(a, key, b),
    origin = a.p.clone().add(V(0, 5.7, 0));
  const aim = focusPoint(a, b, b.port ? 4.1 : 4.45);
  if (sim.coverHit(origin, from).cover || aim.clone().sub(from).dot(aim.clone().sub(origin)) < 0.01)
    return origin;
  return from;
}
