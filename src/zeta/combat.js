import { active, bearing, centerOf, dist, forward, right } from '../simulation/rules.js';
import { startProtection } from '../simulation/ultimate.js';
import { redArmor } from '../awakening.js';
import { clamp } from '../common.js';

export const extras = {
  vulcan: '60mm 头部火神炮',
  bayonet: '光束步枪·长刃突刺',
  confuse: '光束扰乱幕',
  wire: '钢索发射器'
};
export function zetaName(a, kind) {
  const slot = { bolt: 0, charged: 0, shell: 2, longRifle: 2, calidus: 3, ult: 4, slash: 1 }[kind];
  if (kind === 'thrust') return a.act?.z === 'dive' ? a.st.flight[1] : extras.bayonet;
  if (extras[kind]) return extras[kind];
  if (kind === 'shieldBeam') return extras.confuse;
  if (kind === 'shell') return a.st.moves[2];
  if (kind === 'longRifle') return a.st.flight[2];
  if (slot != null) return ((a.act?.wr ?? a.wr) ? a.st.flight : a.st.moves)[slot];
}
export function resetZeta(a) {
  a.wr = false;
  a.sensorCD = a.volleyCount = a.volleyTime = a.wire = a.confuse = a.gatling = a.rail = a.headGun = 0;
  a.zPull = null;
}
function start(a, b, z, len) {
  a.request = '';
  a.fireBuf = a.meleeBuf = a.chain = a.comboWait = 0;
  a.attackNum++;
  return (a.act = { kind: 'zeta', z, t: 0, tick: 0, len, target: b, wr: !!a.wr });
}
function transform(sim, a) {
  const h = start(a, a.target, 'fold', a.awake ? 0.31 : 0.57);
  h.velocity = a.v.clone();
  a.rail = a.st.railCD;
  sim.emit('ex', { a, pos: centerOf(a), name: (a.wr ? a.st.flight : a.st.moves)[5], rail: true });
}
export function zetaStep(sim, a, dt) {
  for (const k of ['sensorCD', 'volleyTime', 'wire', 'confuse']) a[k] = Math.max(0, a[k] - dt);
  if (!a.volleyTime) a.volleyCount = 0;
  if (a.wr) {
    a.energy = Math.max(0, a.energy - dt * (a.awake ? 5 : 8));
    a.regenWait = 0.26;
    a.guardBuffer = 0;
    if (a.down) a.wr = false;
    else if (!a.act && (a.hot || a.energy < 1)) transform(sim, a);
  }
  const pull = a.zPull;
  if (!pull) return;
  const b = pull.target;
  if (
    (pull.left -= dt) <= 0 ||
    !active(b) ||
    b.down ||
    b.guard ||
    redArmor(b) ||
    !sim.line(a, b) ||
    dist(a, b) < 7 ||
    a.down ||
    a.stun
  ) {
    a.zPull = null;
    return;
  }
  b.kick
    .copy(a.p)
    .sub(b.p)
    .normalize()
    .multiplyScalar(Math.min(116, (dist(a, b) - 5) * 24));
}
// Never use a graphical bone for authoritative collision tests.
function mount(sim, a, b, x, y, z) {
  const p = centerOf(a, y).addScaledVector(right(a.yaw), x);
  const q = p.clone().addScaledVector(forward(a.yaw), Math.min(z, dist(a, b) * 0.62));
  q.y += Math.sin(a.pitch) * p.distanceTo(q);
  return sim.coverHit(centerOf(a), q).cover ? centerOf(a) : q;
}
export function rifle(sim, a, b) {
  a.fireBuf = 0;
  a.mag--;
  a.shots++;
  a.volleyCount = (a.volleyCount + 1) % 3;
  a.volleyTime = 0.57;
  a.cd = a.volleyCount ? a.st.rate : 0.44;
  if (!a.mag) a.reload = a.st.reload;
  a.aim = 0.54;
  a.fired = 0.2;
  a.recoilTime = 0.16;
  for (const s of a.wr ? [-1, 1] : [1]) {
    const from = mount(sim, a, b, s * (a.wr ? 2.16 : 1.4), a.wr ? 3.8 : 5.95, a.wr ? 2 : 5.6);
    const kind = a.volleyCount ? 'bolt' : 'charged';
    sim.cast(
      a,
      from,
      sim.aimPoint(a, b, from, 1500),
      a.st.shot * (a.wr ? 0.52 : 1) * (a.volleyCount ? 1 : 1.35),
      kind,
      a.wr ? 0.19 : 0.28,
      0.114,
      false,
      a.wr ? (s > 0 ? 'wingR' : 'wingL') : 'rifle'
    );
    if (s > 0) sim.emit('shoot', { a, pos: from, charged: !a.volleyCount, socket: a.wr ? 'wingR' : 'rifle' });
  }
}
export function zetaInput(frame, c, repeat, ready) {
  const { sim, a, b, aligned, hasTarget, d, st } = frame;
  const name = a.wr ? st.flight : st.moves;
  if (ready) {
    const h = start(a, b, a.wr ? 'ram' : 'breaker', a.wr ? 2.3 : 1.94);
    a.gauge = 0;
    startProtection(a);
    a.brace = h.len;
    sim.emit('ult', { a, pos: centerOf(a), name: name[4] });
  } else if (c.rail && !a.rail && ((!a.hot && a.energy > 6) || a.wr)) transform(sim, a);
  else if (c.assist) {
    a.request = '';
    a.fireBuf = a.meleeBuf = 0;
    if (a.wr || !hasTarget || !aligned) return;
    const key = c.sub ? 'wire' : c.melee || c.meleeTap ? 'confuse' : c.fire || c.fireTap ? 'bayonet' : '';
    if (!key) return;
    const timer = key === 'bayonet' ? 'gatling' : key;
    if (a[timer]) return;
    a[timer] = { wire: 6, confuse: 7, bayonet: 3.4 }[key];
    start(a, b, key, { wire: 0.54, confuse: 1.06, bayonet: 0.77 }[key]);
    sim.emit(key === 'bayonet' ? 'rush' : 'sub', { a, pos: centerOf(a), name: extras[key] });
  } else if (c.reload && a.mag < st.mag && !a.reload) a.reload = st.reload;
  else if (!hasTarget) {
    if (!a.wr && (a.meleeBuf || repeat)) sim.slash(a, null, Infinity, c);
  } else if (!aligned) return;
  else if (c.ex && !a.ex && !a.hot && a.energy >= st.cost) {
    a.ex = st.exCD;
    a.energy -= st.cost;
    start(a, b, 'mega', 1.97);
    sim.emit('ex', { a, pos: centerOf(a), name: name[3] });
  } else if (a.meleeBuf || repeat) {
    if (!a.wr) sim.slash(a, b, d, c);
    else {
      start(a, b, 'dive', 0.95);
      sim.emit('rush', { a, pos: centerOf(a) });
    }
  } else if (c.sub && !a.sub) {
    a.sub = st.subCD;
    start(a, b, a.wr ? 'dorsal' : 'grenades', a.wr ? 0.49 : 0.69);
    sim.emit('sub', { a, pos: centerOf(a), name: name[2] });
  } else if ((c.fire || a.fireBuf) && !a.cd && !a.reload && a.mag) rifle(sim, a, b);
}
function approach(sim, a, h, speed, range) {
  const b = h.target,
    gap = dist(a, b) - (b.meleeRadius || 0);
  a.yaw = bearing(a, b);
  h.velocity = b.p
    .clone()
    .sub(a.p)
    .normalize()
    .multiplyScalar(clamp((gap - 5) * 19, 0, speed));
  return gap < range && sim.line(a, b);
}
function hit(sim, a, h, power, last = false) {
  const b = h.target;
  sim.emit('swing', { a, pos: centerOf(a), heavy: last, step: 0 });
  return sim.damage(
    a,
    b,
    power,
    ['breaker', 'ram'].includes(h.z) ? 'ult' : 'thrust',
    centerOf(b),
    last,
    null,
    false,
    true
  );
}
export function prism(a, h) {
  return centerOf(a, 5).addScaledVector(forward(a.yaw), h.distance);
}
function scatter(sim, a, h) {
  const from = prism(a, h),
    b = h.target;
  const p = mount(sim, a, b, 1.4, 5.95, 5.6);
  sim.emit('beam', { a, from: p, to: from, kind: 'bolt', width: 0.29, duration: 0.17, socket: 'rifle' });
  const dir = centerOf(b).sub(from).normalize(),
    side = right(a.yaw);
  for (let i = -5; i <= 5; i++) {
    const ray = dir.clone().addScaledVector(side, i * 0.113);
    if (i) ray.y += Math.sin(i * 3.8) * 0.084;
    sim.cast(a, from, from.clone().add(ray), 76, 'shieldBeam', 0.24, 0.19);
  }
  for (let i = sim.shots.length - 1; i >= 0; i--) {
    const s = sim.shots[i];
    if (s.a.team === a.team || !['shell', 'missile', 'mortar'].includes(s.type) || s.p.distanceTo(from) > 26)
      continue;
    sim.emit('blast', { a, pos: s.p.clone(), radius: 3, kind: s.type });
    sim.shots.splice(i, 1);
  }
}
function wire(sim, a, b, h) {
  const from = mount(sim, a, b, -1.55, 5.2, 2.3);
  const contact = sim.collide(from, centerOf(b), a.team, 0.38);
  if (contact.target !== b || dist(a, b) > 62) return;
  if (b.port || b.meleeRadius || b.boss) {
    h.anchor = true;
    sim.damage(a, b, 95, 'wire', contact.point);
  } else if (sim.damage(a, b, 81, 'wire', contact.point) && !b.guard && !b.down && !redArmor(b) && active(b)) {
    a.zPull = { target: b, left: 0.48 };
    b.stun = Math.max(b.stun, 0.62);
  }
}

export function zetaAction(sim, a, h, dt) {
  const { t, z, target: b } = h;
  if (z === 'fold') {
    if (t >= h.len * 0.54) a.wr = !h.wr;
    h.velocity.multiplyScalar(Math.exp(-dt * 1.9));
  } else if (!active(b)) {
    a.act = null;
    a.brace = 0;
    return;
  } else if (z === 'mega' && t >= 0.55 + h.tick * 0.1 && h.tick < 12) {
    const from = mount(sim, a, b, h.wr ? 0 : 0.52, h.wr ? 2.95 : 5.3, 7.7);
    sim.cast(a, from, sim.aimPoint(a, b, from, 4600), 63, 'calidus', 1.07, 0.147, h.tick === 11, 'mega');
    if (!h.tick) sim.emit('shoot', { a, pos: from, charged: true, heavy: true, socket: 'mega' });
    a.kick.addScaledVector(forward(a.yaw), h.tick ? -1.4 : -14);
    a.recoilTime = 0.155;
    h.tick++;
  } else if (z === 'grenades' && t >= 0.18 + h.tick * 0.106 && h.tick < 4) {
    const s = h.tick++ % 2 ? 1 : -1;
    const from = mount(sim, a, b, s * 1.6, 5.4, 2.5);
    const v = sim.aimAt(a, b, from, 164).multiplyScalar(164);
    v.y += dist(a, b) * 0.045;
    sim.shots.push({
      key: ++sim.lastID,
      a,
      b,
      p: from,
      v,
      type: 'shell',
      dmg: 91,
      radius: 0.36,
      gravity: 15,
      age: 0,
      life: 1.24
    });
    sim.emit('shoot', { a, pos: from.clone(), heavy: true, socket: s > 0 ? 'armR' : 'armL' });
  } else if (z === 'dorsal' && t >= 0.13 + h.tick * 0.17 && h.tick < 2) {
    const from = mount(sim, a, b, 0, 4.75, 4);
    sim.cast(a, from, sim.aimPoint(a, b, from, 1400), 157, 'longRifle', 0.42, 0.16, false, 'dorsal');
    sim.emit('shoot', { a, pos: from, charged: true, socket: 'dorsal' });
    h.tick++;
  } else if (z === 'confuse') {
    if (!h.distance) h.distance = clamp(dist(a, b) * 0.4, 2, 14);
    if (t >= 0.58 && !h.tick) {
      h.tick++;
      scatter(sim, a, h);
      a.recoilTime = 0.15;
    }
  } else if (z === 'wire') {
    if (t >= 0.16 && !h.tick) {
      h.tick++;
      wire(sim, a, b, h);
    }
    if (h.anchor) approach(sim, a, h, 137, 6);
  } else if (z === 'breaker') {
    if (t > 0.27 && t < 1.17) approach(sim, a, h, 131, 11);
    if (t >= 1.17 && !h.tick) {
      h.tick++;
      h.velocity = null;
      const front = forward(a.yaw),
        origin = centerOf(a);
      sim.emit('swing', { a, pos: origin, heavy: true, step: 3 });
      for (const { target, point } of sim.areaTargets(a, origin, 40)) {
        const v = point.clone().sub(origin),
          along = v.dot(front);
        if (v.length() > 40 || along < 0 || Math.abs(v.dot(right(a.yaw))) > 6 || sim.coverHit(origin, point).cover)
          continue;
        sim.damage(a, target, along < 23 ? 1300 : 878, 'ult', point, true, null, false, true);
      }
      const end = origin.clone().addScaledVector(front, 40);
      const cover = sim.coverHit(origin, end);
      if (cover.cover) end.lerp(origin, 1 - cover.t);
      sim.emit('beam', { a, from: origin, to: end, kind: 'ult', width: 2.5, duration: 0.33 });
    }
  } else if (z === 'bayonet' || z === 'dive' || z === 'ram') {
    const ram = z === 'ram',
      dive = z === 'dive';
    if (h.connected) {
      const elapsed = t - h.contactTime;
      if (ram && elapsed > 0.44 && !h.tick) {
        h.tick++;
        h.velocity = null;
        if (dist(a, b) < 14 + (b.meleeRadius || 0) && sim.line(a, b)) hit(sim, a, h, 1010, true);
        sim.emit('blast', { a, pos: centerOf(b), radius: 10, kind: 'ult' });
      } else if (h.carry && elapsed < 0.44 && !b.down && sim.line(a, b) && dist(a, b) < 13) {
        b.kick.copy(h.velocity);
        b.stun = Math.max(b.stun, 0.11);
      }
    } else if (t > (ram ? 0.38 : 0.1) && t < h.len - 0.08) {
      const close = approach(sim, a, h, ram ? 189 : dive ? 151 : 113, dive ? 9 : ram ? 8 : 12);
      if (dive && (close || t > 0.64)) a.wr = false;
      if (close) {
        h.connected = true;
        h.contactTime = t;
        h.len = t + (ram ? 0.82 : 0.24);
        const ok = hit(sim, a, h, ram ? 300 : dive ? 187 : 223);
        h.carry = ram && ok && !b.port && !b.meleeRadius && !b.boss && !b.guard && !redArmor(b) && !b.down;
        h.velocity = forward(a.yaw).multiplyScalar(h.carry ? 49 : 0);
        if (ok && !ram && !b.port && !b.guard && !b.down && !redArmor(b)) b.stun = Math.max(b.stun, 0.49);
      }
    } else h.velocity = null;
    if (dive && t >= h.len) a.wr = false;
  }
  if (t >= h.len) {
    a.act = null;
    if (z === 'ram' || z === 'breaker') a.brace = 0;
  }
}
