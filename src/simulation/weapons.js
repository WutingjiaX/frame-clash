import { rifle } from '../zeta/combat.js';
import { beginRx } from '../unicorn.js';
import { RAPTOR, SIEGE, RANGER } from '../content/roster.js';
import { MARK42, TAU, clamp, impulseReach, XFRAME, wrap } from '../common.js';
import { shine, dragonMoves, invoke } from '../dragon.js';
import { centerOf, right, forward, active, dist, bearing } from './rules.js';
import { torqueAt } from '../dynamics.js';
import { photon, wheel, startGravity } from '../gravity.js';
import { canPilot } from '../awakening.js';
import { chaseBonus } from '../links.js';
import { bladeReach, slashTiming, impulseCuts } from '../melee.js';
import { linkedTiming, poleThrust } from '../impulseForm.js';
import * as freedom from '../freedom.js';
import { proposals } from '../office.js';
import { broken as failed, MOUNT } from '../wear.js';
import { raiseLauncher } from '../shoulderLauncher.js';
import { fireRay } from '../beamClash.js';

// Begin an attack. Each weapon owns its ammo, timing and emission events.
export function shoot(sim, a, b, d, st) {
  if (st.zeta) return rifle(sim,a,b);
  if (st.unicorn) return beginRx(sim,a,b,0);
  if (a.nodes) a.charge = 0.001;
  if (st.sf && a.mag >= 4) a.join = 0.001;
  const charged = a.riposte > 0,
    damage = st.shot * (charged ? 1.4 : 1) * (a.desk ? 1 + 0.12 * (a.desk.version - 1) : 1);
  a.riposte = 0;
  if (!a.overdrive) a.mag--;
  a.cd = st.rate * (a.overdrive ? 0.62 : st.sf && a.awake ? 0.7 : 1);
  a.gunSide = a.id === RAPTOR || a.id === MARK42 || st.sf ? -a.gunSide : -1;
  a.recoilTime = 0.165;
  a.shots++;
  a.fired = 0.18;
  if (!a.mag) a.reload = st.reload;
  if (st.dragon) return shine(sim, a, b, damage);
  let from = sim.muzzle(a);
  if (d < 10 || sim.coverHit(centerOf(a, 5), from).cover)
    from = centerOf(a, 5.1).addScaledVector(right(a.yaw), -a.gunSide * 0.85);
  torqueAt(a, from, forward(a.yaw), a.id === SIEGE ? -525 : a.id === RAPTOR ? -91 : -64);
  if (a.st.pt30) return photon(sim, a, b, from, damage);
  const dir = sim.aimAt(a, b, from, st.vel, 0.992);
  if (a.id === SIEGE) {
    const time = Math.min(st.range, d) / st.vel;
    const velocity = dir.multiplyScalar(st.vel);
    if (!sim.fleet) velocity.y += 0.5 * 36 * time;
    sim.shots.push({
      key: ++sim.lastID,
      a,
      b,
      p: from,
      v: velocity,
      type: 'shell',
      dmg: damage,
      radius: 0.49,
      age: 0,
      life: st.range / st.vel,
      gravity: sim.fleet ? 0 : 36
    });
    a.kick.addScaledVector(forward(a.yaw), -8);
  } else if (a.id === RAPTOR) {
    const volley = { hit: false },
      side = right(a.yaw);
    for (let i = 0; i < 7; i++) {
      const theta = (i * TAU) / 6 + a.gunSide * 0.21;
      const v = dir.clone(),
        cone = a.st.aptitude?.scatter ?? 1;
      if (i) {
        v.addScaledVector(side, 0.145 * Math.cos(theta) * cone);
        v.y += 0.126 * Math.sin(theta) * cone;
      }
      sim.shots.push({
        key: ++sim.lastID,
        a,
        b,
        p: from.clone(),
        v: v.normalize().multiplyScalar(st.vel),
        type: 'pellet',
        volley,
        dmg: damage,
        radius: 0.16,
        age: 0,
        life: st.range / st.vel
      });
    }
  } else
    sim.shots.push({
      key: ++sim.lastID,
      a,
      b,
      p: from,
      v: dir.multiplyScalar(st.vel),
      type: 'bolt',
      dmg: damage,
      radius: 0.41,
      age: 0,
      life: st.range / st.vel
    });
  sim.emit('shoot', { a, pos: from.clone(), charged });
}

export function slash(sim, a, b, d, c, queued = 0, follow = '') {
  if (a.st.dragon) a.fired = 0;
  const pursuit = follow === 'pursuit',
    rebound = follow === 'rebound';
  const series = a.st.unicorn && a.awake ? a.st.tonfa : a.st.melee;
  const step = a.chain % series.length;
  let style = 'normal';
  if (step === 0 && canPilot(a)) {
    const above = a.airborne && b && a.p.y - b.p.y > 3;
    style =
      rebound || a.counter > 0 || a.riposte
        ? 'counter'
        : a.airborne && c.down
          ? 'dive'
          : c.z < -0.56
            ? 'lift'
            : Math.abs(c.x) > 0.56
              ? 'flank'
              : c.z > 0.56
                ? 'stab'
                : above
                  ? 'dive'
                  : 'normal';
  }
  const bonus = b && canPilot(a) && !a.pursuitLock ? chaseBonus(a, b, sim.t) : 0;
  const reach = a.st.reach * (a.st.sword && a.awake ? 1.35 : a.st.zeta && a.awake ? 1.25 : 1) + Math.max(bonus, style === 'counter' ? 10 : 0);
  // The weapon works at zero boost. Only an actual powered approach costs
  // energy. Do not home on a retreating pilot or a protected knockdown.
  const cost = !pursuit && !rebound && d > bladeReach(a) ? a.st.cost * (step ? 0.6 : 1) : 0;
  const chase =
    !!b && d <= reach + 0.45 && !a.pursuitLock && !b.down && !b.retreat && (!cost || (!a.hot && a.energy >= cost));
  const velocity = pursuit
    ? 139
    : bonus
      ? 148
      : style === 'counter'
        ? 148
        : style === 'dive'
          ? 136
          : style === 'stab'
            ? 124
            : a.id === SIEGE
              ? 78
              : a.id === RAPTOR
                ? 121
                : 108;
  const wind = chase ? clamp((d - 7) / velocity - 0.074, 0, 0.319) : 0;
  const timing =
    a.st.sword && a.awake ? linkedTiming(step, style === 'counter') : slashTiming(a.id, step, style === 'counter');
  // Don't let a fast second swing beat a buffered defensive air tech.
  const delay = pursuit ? Math.max(wind, 0.175 - timing.len * timing.contact) : wind;
  if (cost && chase) {
    a.energy -= cost;
    a.regenWait = 0.37;
  }
  a.act = {
    kind: 'slash',
    heading: a.yaw,
    step,
    queued,
    heavy: step === series.length - 1,
    ...(a.st.unicorn ? {series,tonfa:!!a.awake} : {}),
    t: -delay,
    ...timing,
    catch: chase,
    target: b,
    connected: false,
    pursuit: pursuit || !!(bonus && chase && b.launch),
    style,
    velocity,
    side: Math.sign(c.x) || 1
  };
  if (style === 'counter') {
    a.counter = a.riposte = 0;
    if (!rebound && chase) a.inv = Math.max(a.inv, 0.239);
  }

  a.meleeBuf = 0;
  a.aim = 0;
  a.comboWait = 0;
  a.attackNum++;
  a.recovery = 0;
  if (a.act.catch && d > 11) sim.emit('rush', { a, pos: centerOf(a) });
  if (style !== 'normal' && chase) sim.emit('style', { a, style });
}

export function useSub(sim, a, b) {
  a.sub = a.st.subCD;
  if (!a.st.sf && !a.st.sword) a.aim = 0.54;
  sim.emit('sub', { a, pos: centerOf(a), name: (a.st.dragon ? dragonMoves(a) : a.st.unicorn && a.awake ? a.st.ascended : a.st.moves)[2] });
  if (a.st.unicorn) return beginRx(sim,a,b,2);
  if (a.st.dragon) return invoke(sim, a, b, 2);
  if (a.st.sf) return freedom.launch(sim, a, b);
  if (a.st.sword) return wheel(sim, a, b);
  if (a.st.pt30) return wheel(sim, a, b);
  if (a.desk) return proposals(sim, a, b);
  if (a.id === MARK42) {
    a.act = { kind: 'unibeam', t: 0, len: 1.15, target: b, tick: 0, lock: centerOf(b, 4.2) };
    a.aim = a.act.len;
  } else if (a.id === RAPTOR) {
    const targets = [b, ...sim.opponents(a).filter((c) => c !== b)];
    for (let i = 0; i < 8; i++)
      sim.schedule(i * 0.055, () => {
        if (!active(a)) return;
        const t = active(targets[i % targets.length]) ? targets[i % targets.length] : a.target;
        if (!active(t)) return;
        const s = i % 2 === 0 ? 1 : -1,
          dir = forward(a.yaw),
          r = right(a.yaw);
        const p = centerOf(a, 5.5).addScaledVector(r, s * 1.59);
        const v = dir.multiplyScalar(21).addScaledVector(r, s * (17 + sim.rand() * 19));
        v.y = 11 + sim.rand() * 23;
        sim.shots.push({
          key: ++sim.lastID,
          a,
          b: t,
          p,
          v,
          type: 'missile',
          dmg: 51,
          radius: 0.42,
          age: 0,
          life: 3.1,
          track: true
        });
      });
  } else if (a.id === SIEGE) {
    const side = right(a.yaw),
      from = centerOf(a, 6.6);
    const time = 0.81 + Math.min(1, dist(a, b) / 135) * 0.55;
    const goal = centerOf(b, 1).addScaledVector(b.v, time * 0.48);
    for (let i = -2; i <= 2; i++) {
      const v = goal
        .clone()
        .addScaledVector(side, i * 8)
        .sub(from)
        .multiplyScalar(1 / time);
      if (!sim.fleet) v.y += 0.5 * 95 * time;
      sim.shots.push({
        key: ++sim.lastID,
        a,
        b,
        p: from.clone(),
        v,
        type: 'mortar',
        dmg: 149,
        radius: 0.39,
        age: 0,
        life: time + 0.025,
        gravity: sim.fleet ? 0 : 95
      });
    }
  } else sim.launchDrones(a, b, false);
}

export function launchDrones(sim, a, b, big) {
  const count = (big ? 8 : 6) - (failed(a, MOUNT) ? 2 : 0);
  for (let i = 0; i < count; i++) {
    const theta = (i * TAU) / count + 0.274;
    const p = centerOf(a, 5.7).addScaledVector(right(a.yaw), i % 2 ? 1.19 : -1.19);
    sim.drones.push({
      key: ++sim.lastID,
      a,
      b,
      p,
      theta,
      i,
      age: -Math.floor(i / 2) * 0.064,
      big,
      rounds: big ? 3 : a.id === SIEGE ? 2 : 1,
      n: 0,
      back: false,
      fireAt: Math.min(0.86 + 0.051 * i + dist(a, b) / 171, 2),
      time: 0
    });
  }
}

export function useEx(sim, a, b, d) {
  a.ex = a.st.exCD;
  a.energy -= a.st.cost;
  a.regenWait = 0.65;
  sim.emit('ex', { a, pos: centerOf(a), name: (a.st.dragon ? dragonMoves(a) : a.st.unicorn && a.awake ? a.st.ascended : a.st.moves)[3], launcher: !!a.nodes });
  if (a.st.unicorn) return beginRx(sim,a,b,3);
  if (a.st.dragon) return invoke(sim, a, b, 3);
  if (a.desk) {
    const samples = a.desk.sampleKey === b.key ? a.desk.samples : 0;
    const origin = centerOf(a, 5.1);
    sim.cast(a, origin, centerOf(b), 247, 'facts', 0.5 + 0.13 * samples, 0.23);
    a.aim = 0.46;
    a.recoilTime = 0.17;
    return;
  }
  if (a.st.sword) {
    a.act = {
      ...impulseCuts.thrust[0],
      ...(a.awake ? poleThrust[0] : null),
      heading: bearing(a, b),
      t: -clamp((d - 32) / 176, 0, 0.17),
      catch: d <= impulseReach.thrust && !b.retreat && !b.down,
      target: b
    };
    if (a.act.catch && d > 11) sim.emit('rush', { a, pos: centerOf(a) });
    a.inv = Math.max(0.16, a.inv);
    a.aim = a.chain = a.meleeBuf = a.comboWait = 0;
    a.attackNum++;
    return;
  }
  if (a.st.sf) return freedom.abdomen(a, b);
  if (a.st.pt30) return startGravity(a, b);
  if (a.nodes) {
    raiseLauncher(sim, a, b);
  } else if (a.id === RANGER || a.id === MARK42 || a.id === XFRAME) {
    a.act = { kind: 'thrust', heading: a.yaw, t: 0, len: 0.54, step: 0, catch: d <= 34, target: b };
    a.inv = Math.max(0.189, a.inv);
    a.aim = 0;
  } else if (a.id === SIEGE) {
    a.act = { kind: 'cannon', t: 0, len: 1.18, target: b, tick: 0, lock: centerOf(b, 4.4) };
    a.brace = 0.662;
    a.aim = 1.126;
  } else {
    const side = a.orbitSide || 1,
      axis = forward(bearing(a, b)),
      lat = right(bearing(a, b));
    const start = a.p.clone(),
      end = b.p
        .clone()
        .addScaledVector(axis, 6)
        .addScaledVector(lat, side * 0.55);
    const via = b.p
      .clone()
      .addScaledVector(axis, -0.32 * d)
      .addScaledVector(lat, side * Math.max(11 + d * 0.1, 7 + 0.28 * d));
    const len = 0.266 + d * 0.0051;
    a.act = {
      kind: 'orbit',
      start,
      end,
      via,
      t: 0,
      len,
      initial: a.yaw,
      turn: wrap(Math.atan2(b.p.x - end.x, b.p.z - end.z) - a.yaw)
    };
    a.inv = Math.max(a.inv, len * 0.48);
    a.guard = false;
    a.spin = 0;
    sim.emit('dash', { a, pos: centerOf(a), dir: via.clone().sub(start).normalize() });
  }
}

export function cast(sim, a, from, end, dmg, type, width, duration, finish = false, socket) {
  const dir = end.clone().sub(from).normalize(),
    to = from.clone().addScaledVector(dir, 226);
  const hit = sim.collide(from, to, a.team, width * 0.783);
  // Keep the same gravity beam FX. Record the source at fire time, since a
  // deferred clash can change the action before damage is applied.
  const source = type === 'gravity' && a.act?.kind === 'collapse' ? 'collapseRifle' : type;
  fireRay(sim, { a, from, to: hit.point, kind: type, width, duration, ...(socket ? {socket} : {}), contact: hit.t < 1 }, hit, dmg, dir, finish, source);
  return hit;
}
