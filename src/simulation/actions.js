import { zetaAction } from '../zeta/combat.js';
import { rxAction } from '../unicorn.js';
import { SIEGE } from '../content/roster.js';
import { sat, clamp, wrap, impulseReach, V } from '../common.js';
import { active, hori, right, forward, dist, facing, centerOf, bearing, canAim, actorHit } from './rules.js';
import { CEILING } from '../layout.js';
import { dragonAction } from '../dragon.js';
import * as freedom from '../freedom.js';
import { gravityStep, rushStep } from '../gravity.js';
import { contactPhase, bladeReach, impulseCuts, repeatMelee, hitLink, meleeFacing } from '../melee.js';
import { spinWindow, poleThrust } from '../impulseForm.js';
import { prepareStrike, raidStrike, stationRadius, strikeContact } from '../strike.js';
import { redArmor } from '../awakening.js';
import { ignition, fireRay } from '../beamClash.js';
import { fieldHit, psiBlock, absorb } from '../axiom.js';
import { torqueAt } from '../dynamics.js';
import { landAt, gunPose, supporting, fireAt, interval } from '../support.js';

// Advance timed actions and resolve contact on their authored timelines.
export function orbitStep(sim, a, dt) {
  const h = a.act,
    prev = a.p.clone(),
    u = sat((h.t += dt) / h.len);
  const t = u * u * (3 - 2 * u);
  const goal = h.start
    .clone()
    .multiplyScalar((1 - t) ** 2)
    .addScaledVector(h.via, 2 * t * (1 - t))
    .addScaledVector(h.end, t * t);
  a.p.copy(goal);
  sim.constrain(a, prev, dt);
  // A fixed path must yield to a body that steps into it, not carry it along.
  const intercepted = sim.actors.some(
    (q) =>
      q !== a &&
      active(q) &&
      Math.abs(q.p.y - a.p.y) < 6 &&
      hori(a, q) < 4.22 &&
      hori(a, q) < Math.hypot(prev.x - q.p.x, prev.z - q.p.z)
  );
  if (intercepted) {
    a.p.copy(prev);
    sim.constrain(a, prev);
  }
  const blocked = intercepted || goal.distanceToSquared(a.p) > 0.0001;
  a.p.y = clamp(a.p.y, a.ground, CEILING);
  a.yaw = wrap(h.initial + h.turn * t);
  a.spin = blocked ? 0 : (h.turn * (6 * u * (1 - u))) / h.len;
  const previous = a.v.clone();
  a.v
    .copy(a.p)
    .sub(prev)
    .multiplyScalar(1 / dt);
  a.motion.thrust.subVectors(a.v, previous).divideScalar(dt);
  a.motion.braking = a.motion.thrust.dot(previous) < 0 ? sat(a.motion.thrust.length() / 700) : 0;
  a.speed = Math.hypot(a.v.x, a.v.z);
  a.alt = a.p.y - a.ground;
  a.airborne = !!sim.fleet || a.alt > 0.01;
  a.strafe = clamp(a.v.dot(right(a.yaw)) / a.st.speed, -1, 1);
  a.forward = clamp(a.v.dot(forward(a.yaw)) / a.st.speed, -1, 1);
  if (blocked || u >= 1) {
    a.act = null;
    a.v.clampLength(0, 8);
    if (blocked) {
      a.inv = 0;
      a.recovery = 0.15;
    }
  }
}

export function updateAction(sim, a, b, h, dt, c = {}) {
  const target = h.target;
  // Later hits follow small displacements only. A real escape breaks the string.
  if (a.st.sword && h.over && h.step && (!active(target) || dist(a, target) > 15)) h.catch = false;
  if (h.chaseLeft) {
    const gap = active(target) ? dist(a, target) : Infinity;
    h.chaseLeft -= dt;
    if (gap < h.bestGap - 0.5) {
      h.stalled = 0;
      h.bestGap = gap;
    } else h.stalled += dt;
    if (!active(target) || target.down || !h.catch || h.chaseLeft <= 0 || h.stalled > 0.58) {
      a.act = null;
      a.brace = 0;
      a.recovery = 0.16;
      return;
    }
    // Do not advance animation, hit tests or follow-up timers in transit.
    a.brace = h.len * 0.79;
    if (
      gap > 10 ||
      Math.abs(a.p.y - target.p.y) > 3 ||
      facing(a, target) > 0.32 ||
      target.retreat ||
      target.tech ||
      !sim.line(a, target)
    )
      return;
    h.chaseLeft = 0;
    h.heading = a.yaw;
  }
  if (a.beamBind && !(a.st.sf && h.kind === 'ult')) return;
  h.t += dt;
  const u = h.t / h.len;
  if (h.kind === 'zeta') return zetaAction(sim,a,h,dt);
  if (h.rx != null) return rxAction(sim,a,h);
  if (h.dragon != null) return dragonAction(sim, a, h);
  if (a.st.sf && ['xiphias', 'calidus', 'ult'].includes(h.kind)) return freedom.action(sim, a, h, c);
  if (h.kind === 'bazooka') return;
  if (h.kind === 'gravity' || h.kind === 'collapse' || h.kind === 'overdriveCut') return gravityStep(sim, a, h);
  if (h.kind === 'slash' || h.kind === 'thrust') {
    const thrust = h.kind === 'thrust',
      start = contactPhase(h),
      paired = h.knife || h.assault;
    if (u >= start + (h.spin ? spinWindow.start : -0.21) && !h.played) {
      sim.emit('swing', {
        a,
        step: h.step,
        form: h.form,
        pos: centerOf(a),
        thrust,
        knife: !!h.knife,
        over: !!h.over,
        finish: !!h.heavy,
        style: h.style
      });
      h.played = true;
    }
    if (sim.fleet && !h.spin && u >= start && !h.swept) {
      const at = centerOf(a);
      sim.fleet.sweep(sim, a, at, at.clone().addScaledVector(forward(a.yaw), 8), 4.5);
      h.swept = true;
    }
    const targets = sim.armada || sim.raid ? sim.opponents(a) : sim.actors;
    const path = prepareStrike(a, h, targets);
    if (path && (h.spin || u >= start)) {
      // Both blades share a single breakable-surface hit per swing.
      for (const { base, tip } of path.now.back ? [path.now, path.now.back] : [path.now]) {
        if (h.spin && sim.fleet) sim.fleet.sweep(sim, a, base, tip, 0.42);
        if (h.wall || sim.mission) continue;
        const { cover, t } = sim.coverHit(base, tip, 0.19);
        if (!cover?.breakable) continue;
        h.wall = true;
        const pos = base.clone().lerp(tip, t);
        const power = thrust ? 360 : h.heavy ? 560 : Math.max(210, (h.series || a.st.melee)[h.step] * 1.45);
        sim.emit('slice', {
          a,
          pos,
          thrust,
          over: !!h.over,
          id: cover.id,
          lethal: power >= cover.hp,
          tilt: h.style === 'lift' ? 0.43 : h.style === 'dive' ? -0.49 : h.step % 2 ? 0.23 : -0.24
        });
        sim.damageCover(cover, power, pos, a);
      }
    }
    if (path && (h.spin || u > start) && !(sim.raid && h.connected)) {
      // A raid boss is a single enemy. Its first touched surface owns
      // the swing even if the player is tracking a different hardpoint.
      const surface = sim.raid ? raidStrike(sim, a, path) : null;
      const candidates = sim.raid ? (surface ? [surface.target] : []) : targets;
      for (const q of candidates) {
        if (!active(q) || q.team === a.team || h.sweptKeys?.includes(q.key)) continue;
        // Broad phase only. Keep both tips and the outer hull in range;
        // the actual swept blade must touch before damage is dealt.
        const reach =
          (h.spin ? impulseReach.spin : h.knife ? 6.7 : thrust ? 9.7 : bladeReach(a)) +
          Math.max(0, (q.meleeRadius || 0) - stationRadius);
        const inside = (v) =>
          dist(v, a) <= reach &&
          (h.spin || facing(a, v) <= (thrust ? 0.48 : a.id === SIEGE ? 0.59 : 1.08)) &&
          sim.line(a, v);
        if (q.inv > 0) {
          if (
            q.evadeWindow &&
            ((inside(q) && strikeContact(a, q, path)) ||
              (q.dodgeOrigin && inside(q.dodgeOrigin) && strikeContact(a, q.dodgeOrigin, path)))
          )
            sim.evade(q, a);
          continue;
        }
        if (!surface && !inside(q)) continue;
        const contact = surface?.point ?? strikeContact(a, q, path);
        if (!contact) continue;
        const last = !!h.heavy;
        const boost = h.style === 'counter' ? 1.75 : h.style === 'stab' ? 1.18 : h.style === 'lift' ? 1.11 : 1;
        const guarded = q.guard && facing(q, a) < 1.36;
        const power = h.spin
          ? 319
          : h.knife || h.assault
            ? h.power
            : thrust
              ? 235
              : h.over
                ? (a.st.sword ? [230, 277, 723] : [234, 269, 754])[h.step]
                : (h.series || a.st.melee)[h.step] * boost;
        // The hit may start grace itself. Only pre-existing grace prevents the lift.
        const canLaunch = !q.strainGrace;
        const hit = sim.damage(a, q, power, thrust ? 'thrust' : 'slash', contact, last, null, false, true);
        if (hit && !guarded && !q.port && !q.down && canLaunch && !q.brace && !redArmor(q) && active(q)) {
          if (h.style === 'lift') {
            q.v.y = 27;
            q.airborne = true;
            q.launch = 0.4;
            q.techDelay = 0.18;
            if (!q.impulseHold) q.escapeWindow = 0.4;
            a.v.y = 9.48;
            a.airborne = true;
            q.stun = Math.max(0.24, q.stun);
            if (q === b) a.pursueTime = 0.4;
          } else if (h.style === 'dive') {
            q.kick.y = Math.min(q.kick.y, -38);
            a.v.y = -14;
            sim.emit('plunge', { a, b: q, pos: contact });
          }
        }
        if (hit && !guarded && !q.port && !h.assault && h.style === 'stab' && active(q))
          q.kick.addScaledVector(forward(a.yaw), 18);
        if (a.act !== h) return;
        if (hit) {
          if (h.spin) {
            (h.sweptKeys ??= []).push(q.key);
            if (q !== target && !sim.raid) continue;
          }
          h.connected = true;
          h.blocked = guarded;
          if (!last && !guarded) {
            a.chain = thrust || paired || h.spin ? 0 : h.step + 1;
            a.comboWait = 0.72;
            a.comboEnemy = sim.raid && active(target) ? target : q;
            if (
              (h.form || (h.over && a.st.sword)) &&
              q === target &&
              !q.port &&
              !q.down &&
              !q.retreat &&
              !redArmor(q) &&
              !q.brace
            )
              q.kick.multiplyScalar(h.over ? 0.2 : 0.55);
            if (
              paired &&
              q === target &&
              !q.port &&
              !q.down &&
              !q.retreat &&
              !redArmor(q) &&
              !q.brace &&
              q.dash <= 0
            ) {
              // Keep a clean opener within the return stroke. Do not
              // reel in a retreating target or override an armoured action.
              if (h.knife) q.kick.multiplyScalar(h.step === 3 ? 0.52 : 0.34);
              else if (!h.step) q.kick.multiplyScalar(0.24);
            }
          }
        }
      }
    }
    // A miss links later than a hit. Keep the next swing even if the
    // target dodged, but each strike must close the gap and connect itself.
    if (h.over && !h.heavy && u >= 0.77 && !h.blocked && active(target)) {
      a.chain = a.meleeBuf = a.comboWait = 0;
      rushStep(a, target, h.step + 1);
      return;
    }
    // A clean hit on the locked enemy opens the automatic return.
    // A parry, side hit, loss of range or a dodge cannot grant damage.
    const next = paired && (h.knife ? impulseCuts.knife : impulseCuts.thrust)[h.step + 1];
    if (
      next &&
      u >= start + (h.knife ? 0.2 : 0.135) &&
      h.connected &&
      !h.blocked &&
      target === a.comboEnemy &&
      active(target) &&
      !target.down &&
      !target.retreat &&
      !target.tech &&
      sim.line(a, target) &&
      dist(a, target) < (h.knife ? 10 : 12)
    ) {
      a.act = {
        ...next,
        ...(h.form ? poleThrust[1] : null),
        t: 0,
        heading: bearing(a, target),
        target,
        catch: true,
        queued: h.queued
      };
      a.attackNum++;
      a.comboWait = 0;
      return;
    }
    const whiffLink =
      a.isPlayer &&
      !paired &&
      !thrust &&
      !h.spin &&
      !h.heavy &&
      !h.blocked &&
      !h.connected &&
      target === b &&
      (active(b) || !b);
    if (whiffLink && u >= 0.74 && !a.comboWait) {
      a.chain = h.step + 1;
      a.comboWait = 0.58;
      a.comboEnemy = b;
    }
    const held = repeatMelee(a, c);
    const wantNext = h.queued || held || a.meleeBuf;
    // When K is buffered, fold the knife on the way out of the
    // return stroke. Only accelerate the recovery after real contact.
    if (h.knife && !next && h.connected && !h.blocked && wantNext && u >= 0.38 && u < 0.57 && !h.sheathe)
      h.sheathe = u;
    const restart = h.heavy && (held || h.queued);
    const linkAt =
      h.spin && !h.heavy
        ? 0.565
        : h.sheathe
          ? Math.min(0.95, h.sheathe + 0.19)
          : paired
            ? 0.57
            : thrust
              ? 0.6
              : h.heavy
                ? 0.9
                : h.connected
                  ? hitLink
                  : 0.86;
    const linked =
      h.spin && !h.heavy
        ? h.connected
        : paired
          ? !next && h.connected
          : thrust
            ? h.connected
            : restart || (a.chain && a.comboEnemy === b);
    const onTarget = target === b && (!b || (active(b) && facing(a, b) < meleeFacing(a, restart ? 0 : a.chain)));
    const retarget = held && !active(target) && target !== b && (!b || facing(a, b) < meleeFacing(a, 0));
    if (
      !h.over &&
      !h.blocked &&
      wantNext &&
      u >= linkAt &&
      ((linked && onTarget) || retarget) &&
      !a.stun &&
      !a.fall &&
      !c.block &&
      !c.dash
    ) {
      // Hand directly to the next swing. Even one idle pose tick here
      // would stow the blade and snap the shoulders to neutral.
      if (restart || thrust || paired || h.spin || retarget) a.chain = 0;
      sim.slash(a, b, b ? dist(a, b) : Infinity, c, retarget ? 0 : Math.max(0, (h.queued || 0) - 1));
      return;
    }
    if (u >= 1) {
      if ((!h.connected && !whiffLink) || h.heavy || h.blocked) {
        a.chain = a.comboWait = a.meleeBuf = 0;
      }
      // The tail of a swing includes its recovery. Only a deflection
      // or a committed special keeps the actor locked afterwards.
      if (a.st.pt30 && h.over && h.heavy && !h.blocked && target === b) a.cutTurnUntil = sim.t + 0.85;
      if (h.blocked) a.recovery = 0.33;
      else if (h.over || thrust) a.recovery = h.connected ? (h.heavy ? 0.128 : 0.009) : 0.19;
    }
  } else if (h.kind === 'unibeam') {
    if (h.t < 0.36 && active(target)) h.lock.copy(centerOf(target, 4.2));
    if (h.tick < 5 && h.t >= ignition.unibeam + h.tick * 0.105) {
      const from = centerOf(a, 5.82).addScaledVector(forward(a.yaw), 0.74);
      if (!h.tick) sim.emit('beamStart', { a, pos: from });
      sim.cast(a, from, h.lock, 105, 'unibeam', 0.83 + 0.11 * h.tick, 0.14);
      a.recoilTime = 0.09;
      h.tick++;
    }
    if (u >= 1) a.recovery = 0.17;
  } else if (h.kind === 'cannon' || h.kind === 'ult') {
    const tar = active(target) ? target : null;
    if (h.kind === 'cannon') {
      // Lock the predicted line early. A dodge after the tell defeats the rail shot.
      if (h.t < 0.405 && tar && canAim(a, tar)) h.lock.copy(centerOf(tar, 4.3)).addScaledVector(tar.v, 0.22);
      if (!h.tick && h.t >= 0.735) {
        const from = sim.muzzle(a),
          dir = h.lock.clone().sub(from).normalize();
        const end = from.clone().addScaledVector(dir, 218);
        const wall = sim.coverHit(from, end, 0.55);
        let screen = wall.t,
          defender;
        for (const q of sim.opponents(a)) {
          const t = fieldHit(q, from, end);
          if (t < screen) {
            screen = t;
            defender = q;
          }
        }
        if (defender) {
          end.lerpVectors(from, end, screen);
          if (defender.awake) psiBlock(sim, defender, a, end, dir, 'rail');
          else absorb(sim, defender, end, 518);
        } else if (wall.cover) {
          end.lerpVectors(from, end, wall.t);
          sim.damageCover(wall.cover, 640, end, a);
        }
        if (sim.raid) {
          const hit = sim.hull.trace(sim, from, end, 1.1);
          if (hit) sim.damage(a, hit.target, 518, 'rail', hit.point, false, dir);
        } else
          for (const q of sim.opponents(a)) {
            if (q === defender) continue;
            const contact = actorHit(from, end, q, 1.1) <= 1;
            if (q.evadeWindow && (contact || actorHit(from, end, q.dodgeOrigin, 1.1) <= 1)) sim.evade(q, a);
            if (contact) sim.damage(a, q, 518, 'rail', centerOf(q), false, dir);
          }
        sim.emit('beamStart', { a, pos: from });
        sim.emit('beam', { a, from, to: end, width: 1.23, duration: 0.245, kind: 'rail' });
        torqueAt(a, from, dir, -1150);
        a.kick.addScaledVector(forward(a.yaw), -27);
        a.recoilTime = 0.2;
        h.tick = 1;
      }
    } else if (a.id === SIEGE) {
      if (!h.tick) {
        for (let i = 0; i < 9; i++) {
          const theta = i * 2.4,
            r = i % 3 === 0 ? 0 : 9 + i * 0.91;
          const p = h.lock.clone().add(V(Math.cos(theta) * r, 0, Math.sin(theta) * r));
          if (!sim.fleet) p.y = 1.6;
          sim.zones.push({ a, p, r: 12.5, left: 0.71 + i * 0.219 });
        }
        h.tick = 1;
      }
    } else if (h.support) {
      sim.supportStep(a, h);
    } else if (h.t >= ignition.ult + 0.115 * h.tick && h.tick < 8) {
      if (!h.tick) sim.emit('beamStart', { a, pos: centerOf(a), big: true });
      if (tar && canAim(a, tar)) h.lock.lerp(centerOf(tar, 4.23).addScaledVector(tar.v, 0.045), 0.51);
      const from = sim.muzzle(a);
      if (h.lock.clone().sub(from).dot(forward(a.yaw)) <= 0) h.lock.copy(from).addScaledVector(forward(a.yaw), 150);
      sim.cast(a, from, h.lock, 104, 'ult', 1.83, 0.151);
      a.recoilTime = 0.146;
      a.gunSide = -1;
      h.tick++;
    }
    if (u >= 1) {
      a.recovery = 0.266;
      a.aim = 0.248;
    }
  }
  if (u >= 1 && a.act === h) a.act = null;
}

export function supportStep(sim, a, h) {
  // Keep the original lock unless the marked unit has been destroyed.
  if (sim.armada && !active(h.target) && !active(a.target)) sim.findTarget(a);
  if (!active(h.target)) h.target = active(a.target) ? a.target : sim.opponents(a)[0];
  const b = h.target;
  if (b) {
    a.target = b;
    h.lock.copy(centerOf(b, 4.23));
  }
  if (!h.landed && h.t >= landAt) {
    h.landed = true;
    const pos = gunPose(a).origin;
    pos.y = a.p.y + 0.15;
    sim.fleet?.sweep(sim, a, pos, pos, 22);
    sim.emit('supplyImpact', { a, pos });
    for (const q of sim.opponents(a)) {
      if (q.port || redArmor(q) || (q !== b && dist(a, q) > 32) || supporting(q) || q.down) continue;
      const dir = sim.retreatDirection(q, a, 0);
      q.guard = false;
      q.act = null;
      q.dash = q.retreat = q.evadeWindow = q.meleeBuf = q.chain = q.comboWait = q.escapeWindow = q.brace = 0;
      q.request = '';
      q.v.set(0, 13, 0);
      q.kick.copy(dir).multiplyScalar(hori(a, q) < 21 ? 155 : 76);
      q.launch = q.techDelay = 0;
      q.stun = Math.max(q.stun, 0.5);
      q.reaction = 0.38;
      q.impact = { power: 1.24, dir, side: 1, duration: 0.38 };
      sim.emit('repulse', { a, b: q, pos: centerOf(q), dir });
    }
  }
  if (h.tick >= 11 || h.t < fireAt + h.tick * interval) return;
  // Keep the guaranteed lock, holding the shot through knockdown protection.
  if (b?.down) {
    h.t = fireAt + h.tick * interval;
    a.brace = a.aim = h.len - h.t;
    return;
  }
  const { muzzle: from, axis: dir } = gunPose(a);
  if (!h.tick) sim.emit('beamStart', { a, pos: from, big: true, support: true });
  const final = h.tick === 10,
    point = h.lock.clone();
  if (b) {
    const wall = sim.coverHit(centerOf(a, 5), point, 1.4);
    if (wall.cover?.breakable) sim.damageCover(wall.cover, 600, centerOf(a, 5).lerp(point, wall.t), a);
  }
  fireRay(
    sim,
    { a, from, to: point, kind: 'ult', width: final ? 3.84 : 2.42, duration: final ? 0.26 : 0.105, contact: !!b },
    { target: b, point },
    final ? 440 : 129,
    dir,
    final,
    'ult',
    null,
    true
  );
  if (final) {
    sim.emit('nova', { a, pos: point, from, dir, contact: !!b });
    torqueAt(a, from, dir, -975);
  }
  a.recoilTime = 0.146;
  a.gunSide = -1;
  h.tick++;
}
