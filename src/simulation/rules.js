import { SIEGE, RAPTOR } from '../content/roster.js';
import { focusPoint, tracking } from '../wear.js';
import { wrap, V, sat, clamp } from '../common.js';

// Shared spatial tests and timers. No dependency on Battle or rendering.
export const techCost = 16;
export const canTech = (a) => !a.impulseHold && a.launch > 0 && a.energy >= techCost && !a.hot && !a.dash && !a.act;
export const frozenTaps = [
  'awaken',
  'part',
  'order',
  'home',
  'salvo',
  'lock',
  'dash',
  'rail',
  'fireTap',
  'meleeTap',
  'sub',
  'ult',
  'ex',
  'reload',
  'block',
  'aux1',
  'aux2',
  'aux3'
];
// Only the participants stop. Keep one-shot commands and the direction at press.
export function bufferContact(a, c) {
  const pending = (a.contactInput ??= {});
  for (const key of frozenTaps) if (c[key]) pending[key] = true;
  if (a.st.sword && c.assist && (c.fire || c.fireTap)) pending.assist = pending.fire = true;
  if (c.dash) {
    pending.x = c.x || 0;
    pending.z = c.z || 0;
  }
}
export function stopActor(a, seconds) {
  // An overlapping volley shares a single pause. Never refresh a frozen timer.
  if (a.hitStop || a.stopGrace) return;
  a.hitStop = seconds;
  a.stopGrace = 0.075;
}
export function stopPair(a, b, seconds) {
  stopActor(a, seconds);
  stopActor(b, seconds);
}
export const escapeCooldown = 5,
  retreatRange = 24;
export const retreatTime = 0.24;
export const sprintDuration = 3.5,
  sprintRefill = 3,
  sprintThreshold = 0.16;
// Follow a live lock independently of chassis yaw. A side input selects
// a directional dodge instead. Leave the last few metres for melee.
export const forwardBoost = (x, z) => z > 0.28 && Math.abs(x) < z * 0.4;
export function pursue(a, b, goal, speed) {
  const point = focusPoint(a, b, 4.1);
  point.y -= 4.1;
  goal.subVectors(point, a.p);
  const d = goal.length();
  return goal.multiplyScalar(d > 4.6 ? Math.min(speed, (d - 4.6) * 12) / d : 0);
}
export function resetSprint(a) {
  a.dashYaw = a.crossHeading = a.crossTarget = 0;
  a.closing = a.sonic = false;
  a.beamBind = null;
  a.bladeBind = null;
  a.lastClashKey = 0;
  a.lastClashAt = 0;
  a.contactInput = null;
  a.hitStop = a.pressure = 0;
  a.sprint = 1;
  a.sprinting = a.lockRush = false;
  a.dashHold = 0;
  a.sprintX = 0;
  a.sprintZ = 1;
}
export function nearbyThreat(a, actors) {
  let best = null,
    range = retreatRange;
  for (const q of actors)
    if (q.team !== a.team && active(q)) {
      const d = dist(a, q);
      if (d <= range) {
        range = d;
        best = q;
      }
    }
  return best;
}
// Contact is shared by attack timing, the arm swing and the blade trail.
export const bearing = (a, b) => Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z);
export const facing = (a, b) => Math.abs(wrap(bearing(a, b) - a.yaw));
export const striking = (a) => a.act?.kind === 'slash' || a.act?.kind === 'thrust';
export const aimCone = (a) => (a.id === SIEGE ? 0.28 : a.id === RAPTOR ? 0.59 : 0.42);
export const canAim = (a, b) => facing(a, b) <= aimCone(a) && (!!b.port || dist(a, b) <= tracking(a));
export function rushBlock(sim, a, b) {
  if (b.down) return '待起身';
  if (!b.port && dist(a, b) > tracking(a)) return '超距';
  return sim.line(a, b) ? '' : '遮挡';
}
export const centerOf = (a, dy = 4.1) => a.p.clone().add(V(0, dy, 0));
export const forward = (yaw) => V(Math.sin(yaw), 0, Math.cos(yaw));
export const right = (yaw) => V(-Math.cos(yaw), 0, Math.sin(yaw));
export const dist = (a, b) => a.p.distanceTo(b.p),
  hori = (a, b) => Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z);
export const timers = [
  'moonWard',
  'impulseHold',
  'linkRest',
  'bindTime',
  'pursueTime',
  'crossTime',
  'crossCD',
  'crossCam',
  'stopGrace',
  'tech',
  'launch',
  'techDelay',
  'strainGrace',
  'pressureWait',
  'exposed',
  'cd',
  'reload',
  'sub',
  'ex',
  'dash',
  'dashCD',
  'aim',
  'inv',
  'stun',
  'fall',
  'flashTime',
  'landing',
  'lockDelay',
  'guardLock',
  'shimmer',
  'brace',
  'meleeBuf',
  'inputGrace',
  'armorBreak',
  'recovery',
  'respawnWait',
  'hitCD',
  'comboWait',
  'hot',
  'regenWait',
  'rocketTime',
  'recoilTime',
  'pursuitLock',
  'fired',
  'guardBuffer',
  'counter',
  'fireBuf',
  'strainHold',
  'broken',
  'reaction',
  'brake',
  'overdrive',
  'evadeWindow',
  'riposte',
  'escapeWindow',
  'escapeCD',
  'retreat'
];
export const axes = ['x', 'y', 'z'];
export function boxHit(a, b, c, r = 0) {
  let tmin = 0,
    tmax = 1;
  for (const k of axes) {
    const min = (k === 'x' ? c.left : k === 'z' ? c.near : -0.22) - r;
    const max = (k === 'x' ? c.right : k === 'z' ? c.far : c.h) + r;
    const v = b[k] - a[k];
    if (Math.abs(v) < 1e-7) {
      if (a[k] < min || a[k] > max) return Infinity;
      continue;
    }
    let t0 = (min - a[k]) / v,
      t1 = (max - a[k]) / v;
    if (t0 > t1) {
      const k = t1;
      t1 = t0;
      t0 = k;
    }
    tmin = Math.max(tmin, t0);
    tmax = Math.min(tmax, t1);
    if (tmax < tmin) return Infinity;
  }
  return tmin;
}
export function actorHit(from, to, a, r) {
  // Closest point against the standing capsule, plus the two small end caps.
  const vx = to.x - from.x,
    vy = to.y - from.y,
    vz = to.z - from.z,
    dx = from.x - a.p.x,
    dy = from.y - a.p.y,
    dz = from.z - a.p.z;
  const l = vx * vx + vz * vz,
    m = l + vy * vy,
    lo = a.fall > 0.08 ? 0.72 : 1.62,
    hi = a.fall > 0.08 ? 3.82 : 6.32;
  const t = sat(-(dx * vx + dz * vz) / (l || 1)),
    y = dy + vy * t;
  const u = y < lo || y > hi ? sat(-(dx * vx + dz * vz + (dy - (y < lo ? lo : hi)) * vy) / (m || 1)) : t;
  const h = dy + vy * u,
    dd = (dx + vx * u) ** 2 + (dz + vz * u) ** 2 + (h - clamp(h, lo, hi)) ** 2;
  return dd < (r + 1.78) ** 2 ? u : Infinity;
}
export function active(a) {
  return a && !a.dead && a.hp > 0;
}
