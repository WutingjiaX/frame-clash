import { rxDuration, rushSpeed, gatlingAt, podAt, cutAt, cutEnd, magnumAt, magnumDelay } from './rxTiming.js';
import { startupWindow } from './simulation/ultimate.js';
import { emission, safeEmission, rushReach } from './rxMounts.js';
import { clamp } from './common.js';
import { active, centerOf, forward, dist, bearing } from './simulation/rules.js';
import { torqueAt } from './dynamics.js';
import { fireRay } from './beamClash.js';

export function beginRx(sim, a, b, i) {
  const nt = !!a.awake;
  const len = (nt
    ? [0.22, 0, 0.68, 0.68, rxDuration(nt), 0.78]
    : [0.32, 0, 1.28, 0.76, rxDuration(nt), 0.72])[i];
  a.act = { kind: i === 4 ? 'ult' : 'rx', rx: i, nt, t: 0, len, tick: 0, target: b };
  a.attackNum++;
  a.aim = a.chain = a.comboWait = a.meleeBuf = 0;
  if (i === 4) {
    a.brace = len;
    a.inv = a.ultInv = startupWindow(a);
  } else if (i === 5) {
    a.rail = a.st.railCD;
    a.request = '';
    sim.emit('ex', { a, pos: centerOf(a), name: (nt ? a.st.ascended : a.st.moves)[5], rail: true });
  }
  if (i === 0) a.act.ignite = magnumDelay(nt, dist(a, b));
  if (i === 0) sim.emit('rxCharge', { a, pos: centerOf(a) });
  if (i === 3 || (i === 5 && nt)) sim.emit('rush', { a, pos: centerOf(a) });
}

export function controller(sim, a) {
  if (!(sim.t < a.jackUntil)) return null;
  return sim.actors.find((q) => q.key === a.jackKey && active(q) && q.team !== a.team);
}
function hijack(sim, a, b) {
  let count = 0;
  for (const q of sim.actors) {
    if (q.team === a.team || !active(q) || dist(a, q) > 118) continue;
    const n = q.nodes?.filter((n) => n.state === 'hunt').length || q.pods?.length;
    if (!n || q.act?.kind === 'ult') continue;
    q.jackUntil = sim.t + 3.6;
    q.jackKey = a.key;
    count += n;
    for (const node of q.nodes || []) node.aim = null;
  }
  if (!count && active(b) && !b.port && dist(a, b) <= 118) b.jammed = sim.t + 1.45;
  sim.emit('arrayInfo', {
    a,
    name: count ? '精神感应劫持 × ' + count : b.jammed > sim.t ? '火控干扰' : '无可劫持目标'
  });
}

function magnum(sim, a, b, final) {
  a.gunSide = -1;
  a.recoilTime = 0.39;
  a.fired = 0.38;
  a.aim = 0.52;
  if (!final) {
    a.shots++;
    a.mag--;
    a.cd = a.awake ? 0.41 : 0.72;
    if (!a.mag) a.reload = a.st.reload;
  }
  const f = forward(a.yaw),
    from = safeEmission(sim, a, 'magnum', b);
  const dir = sim.aimAt(a, b, from, 9000, 0);
  const to = from.clone().addScaledVector(dir, a.st.range);
  let hit = sim.collide(from, to, a.team, final ? 0.99 : 0.46);
  let graze = false;
  if (!hit.target && !final) {
    const edge = sim.collide(from, hit.point, a.team, 1.95);
    if (edge.target && sim.line(a, edge.target)) {
      hit = edge;
      graze = true;
    }
  }
  a.kick.addScaledVector(f, final ? -32 : -19);
  torqueAt(a, from, f, final ? -1120 : -740);
  sim.emit('shoot', { a, pos: from, socket: 'magnum', dir, magnum: true, final, charged: true });
  fireRay(
    sim,
    {
      a,
      from,
      to: hit.point,
      kind: 'charged',
      socket: 'magnum',
      magnum: true,
      width: final ? 1.5 : 0.83,
      duration: final ? 0.39 : 0.205,
      contact: hit.t < 1
    },
    hit,
    final ? 556 : a.st.shot * (graze ? 0.32 : 1),
    dir,
    final,
    final ? 'ult' : 'charged'
  );
}

function lunge(sim, a, h, reach, speed) {
  const b = h.target,
    d = dist(a, b);
  if (!active(b)) {
    h.velocity = null;
    return false;
  }
  a.yaw = bearing(a, b);
  const gap = d - (b.meleeRadius || 0);
  h.velocity = b.p
    .clone()
    .sub(a.p)
    .normalize()
    .multiplyScalar(clamp((gap - 5) * 18, 0, speed));
  return gap < reach && sim.line(a, b);
}
function strike(sim, a, h, power, last, side) {
  const b = h.target;
  sim.emit('swing', { a, pos: centerOf(a), heavy: last, step: side });
  sim.damage(a, b, power, h.rx === 4 ? 'ult' : 'thrust', centerOf(b), last, null, false, true);
}
function finisher(sim, a, h) {
  const { nt, t, target: b } = h;
  const start = cutAt(nt, 0);
  if (nt && t > podAt(h.tick)) {
    const i = h.tick++;
    const socket = 'pod' + (i % 3) + (i < 3 ? 'R' : 'L');
    const from = emission(a, socket, b);
    sim.cast(a, from, centerOf(b), 39, 'gatling', 0.32, 0.14, false, socket);
  }
  if (t > start - 0.29 && t < cutEnd(nt)) {
    const contact = lunge(sim, a, h, 9.25, 169);
    const i = h.cuts || 0;
    if (contact && t > cutAt(nt, i)) {
      h.cuts = i + 1;
      strike(sim, a, h, nt ? 123 : i === 4 ? 396 : 172, !nt && i === 4, i);
    }
  } else if (nt && t >= cutEnd(nt) && t < magnumAt && active(b)) {
    a.yaw = bearing(a, b);
    h.velocity = forward(a.yaw).multiplyScalar(-clamp((16 - dist(a, b)) * 15, 0, 48));
  } else h.velocity = null;
  if (nt && t >= magnumAt && !h.final) {
    h.final = true;
    magnum(sim, a, b, true);
  }
}

export function rxAction(sim, a, h) {
  const { t, nt, rx, target: b } = h;
  if (rx === 4) finisher(sim, a, h);
  else if (rx === 0 && t > h.ignite && !h.tick) {
    h.tick++;
    magnum(sim, a, b, false);
    h.len = t + 0.054;
  } else if (rx === 5 && !nt && t > 0.31 && !h.tick) {
    h.tick++;
    const from = safeEmission(sim, a, 'launcher', b);
    const v = sim.aimAt(a, b, from, 146).multiplyScalar(146);
    sim.shots.push({
      key: ++sim.lastID,
      a,
      b,
      p: from,
      v,
      type: 'shell',
      dmg: 293,
      radius: 0.56,
      age: 0,
      life: 1.34,
      gravity: 0
    });
    a.kick.addScaledVector(forward(a.yaw), -12);
    sim.emit('shoot', { a, pos: from.clone(), socket: 'launcher', dir: v.clone().normalize(), heavy: true });
  } else if (rx === 2) {
    if (nt) {
      if (t > 0.21 && !h.tick) {
        h.tick++;
        hijack(sim, a, b);
      }
    } else if (t > gatlingAt(h.tick)) {
      const socket = h.tick++ % 2 ? 'shieldR' : 'shieldL';
      const from = safeEmission(sim, a, socket, b);
      sim.cast(a, from, sim.aimPoint(a, b, from, 2200), 24, 'gatling', 0.145, 0.078, false, socket);
    }
  } else if ((rx === 3 || (rx === 5 && nt)) && !h.connected && t > 0.09 && t < h.len - 0.13) {
    const close = lunge(sim, a, h, rushReach(nt), rushSpeed(nt));
    if (close) {
      h.connected = true;
      h.contactTime = t;
      // Do not carry the last dash velocity through hitstop and recovery.
      h.velocity.setScalar(0);
      strike(sim, a, h, rx === 5 ? 361 : nt ? 318 : 224, false, 0);
      h.len = t + 0.19;
    }
  }
  if ((rx === 3 || (rx === 5 && nt)) && t >= h.len - 0.13 && !h.connected) h.velocity = null;
  if (t >= h.len) a.act = null;
}
