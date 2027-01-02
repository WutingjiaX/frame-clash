import { zetaInput } from '../zeta/combat.js';
import { emission } from '../rxMounts.js';
import { beginRx } from '../unicorn.js';
import { RAPTOR, SIEGE, RANGER } from '../content/roster.js';
import { impulseReach, cutRange, MARK42 } from '../common.js';
import { facing, rushBlock, striking, centerOf, right, bearing } from './rules.js';
import { canPilot } from '../awakening.js';
import { canRecover, clearLinks } from '../links.js';
import { contactPhase, repeatMelee, bladeReach, impulseCuts, meleeFacing } from '../melee.js';
import { beginFinisher, rushStep } from '../gravity.js';
import * as freedom from '../freedom.js';
import { commandArray, auxiliaries } from '../axiom.js';
import { invoke } from '../dragon.js';
import { stamp } from '../office.js';
import { assembleLegion } from '../legion.js';
import { startProtection } from './ultimate.js';
import { supportLen } from '../support.js';
import { poleSpin } from '../impulseForm.js';

// Weapon selection and cancels. A consumed finisher skips movement this tick.
export function dispatchWeapons(frame) {
  const { sim, a, aligned, link, st, d, b, hasTarget, locked, defendCut, dt, x } = frame;
  let { c } = frame;
  // Consume both halves even on cooldown. A failed volley cannot fire J.
  const ice = st.dragon && !a.awake && c.assist && (c.fire || c.fireTap);
  if (ice) {
    c = { ...c, fire: false, fireTap: false };
    a.fireBuf = 0;
  }
  // A buffered weapon switch takes priority over holding the old button.
  // Keep startup, ammo, boost and the actual projectile path authoritative.
  const gun = (c.fire || a.fireBuf) && aligned && !a.reload && a.mag && !c.assist && !(a.nodes && a.charge);
  const switchGun = link && link.slot !== 'J' && gun && !a.cd;
  const switchKnife = st.sword && c.assist && c.fire && !a.gatling && d <= impulseReach.knife;
  // A glancing first K can overshoot the rifle cone during braking.
  // Allow the wrist to turn into this same marked target, never a new lock.
  const knifeAim = aligned || (switchKnife && b?.impulseHold && b.meleeSource === a && facing(a, b) < 0.82);
  const switchSkill =
    hasTarget &&
    ((switchKnife && knifeAim) ||
      (aligned &&
        (((st.zeta || st.sf || st.sword || st.unicorn || st.dragon) && c.rail && !a.rail) ||
          (c.sub && !a.sub && !a.nodes) ||
          (c.ex && !a.ex && !a.hot && a.energy >= st.cost && (a.id !== RAPTOR || d <= 48)))));
  const cut = st.pt30 && c.rail;
  const ultRequested =
    (cut ? a.cutGauge >= 99.99 && d <= cutRange : c.ult && a.gauge >= 99.99) && !a.overdrive && hasTarget;
  const blockedRush = ultRequested && st.sword && rushBlock(sim, a, b);
  const superReady =
    ultRequested &&
    !blockedRush &&
    (st.zeta || st.sword || st.dragon || aligned || a.id === RAPTOR || a.id === MARK42 || a.nodes);
  const finishCancel = superReady && !st.sword && a.act?.heavy && a.act.target === b && b.down;
  const change =
    canPilot(a) &&
    (link || finishCancel) &&
    !locked &&
    !c.block &&
    !c.dash &&
    (switchGun || switchSkill || superReady);
  if (canRecover(a.act, link) && canPilot(a) && !locked && !c.block && (change || a.meleeBuf || c.melee)) {
    if (a.act.kind === 'cannon') a.brace = 0;
    a.act = null;
  }
  if (
    change &&
    striking(a) &&
    !(a.act.assault && !a.act.step) &&
    a.act.target === b &&
    a.act.connected &&
    !a.act.blocked &&
    !a.act.over &&
    a.act.t / a.act.len > (st.sword ? contactPhase(a.act) + 0.036 : 0.44) &&
    (!a.act.heavy || superReady)
  ) {
    if (st.sword) {
      if (switchGun && !switchSkill && !superReady) c = { ...c, fire: true };
      a.fireBuf = 0;
      if (c.sub || c.ex || c.rail || c.ult || switchKnife) a.chain = a.comboWait = 0;
    }
    a.act = null;
    a.meleeBuf = 0;
  }
  const repeat = repeatMelee(a, c) && !change;
  // End the coast early on an attack, keeping the initial dodge commitment.
  if (
    !a.tech &&
    !a.retreat &&
    a.dash > 0 &&
    (a.dash <= st.dashTime - st.cancel || (a.riposte && a.meleeBuf)) &&
    (a.meleeBuf || repeat || c.fire || a.fireBuf || c.block || c.sub || c.rail || c.ex || c.ult)
  )
    a.dash = 0;
  if ((a.act?.kind === 'slash' || a.act?.assault) && canPilot(a) && (c.block || c.dash)) a.act.queued = 0;
  // Confirmed hits can flow straight into a shot, guard or boost. Preserve whiff recovery.
  if (
    striking(a) &&
    !a.act.over &&
    a.act.connected &&
    !a.act.blocked &&
    !a.act.heavy &&
    a.act.t / a.act.len > 0.6 &&
    !repeat &&
    !a.meleeBuf &&
    !a.act.queued &&
    (c.block || c.up || (!st.sword && ((c.fire && !(a.act.knife && c.assist)) || a.fireBuf || c.sub || c.ex)))
  )
    a.act = null;
  // A shot during withdrawal must not cut propulsion or pull the pilot back in.
  if (a.retreat) {
    a.meleeBuf = 0;
    if (
      a.retreat <= 0.11 &&
      aligned &&
      !(a.nodes && (c.assist || c.block)) &&
      (c.fire || a.fireBuf) &&
      !a.cd &&
      a.mag &&
      !a.reload
    ) {
      sim.shoot(a, b, d, st);
      a.fireBuf = 0;
      a.aim = 0.52;
    }
  }
  const free = !locked && !a.dash && !a.act && !a.recovery;
  if (free && st.pt30 && hasTarget && aligned && (cut || c.ult)) {
    a.request = '';
    if (superReady) {
      if (cut) a.cutGauge = 0;
      else a.gauge = 0;
      beginFinisher(sim, a, b, !!cut);
      return true;
    }
    if (cut && a.cutGauge >= 99.99 && d > cutRange)
      sim.emit('arrayInfo', { a, name: '超限轰击 · ' + cutRange + ' 米内启动' });
  }
  const guarding = !a.wr &&
    (free || (defendCut && !a.dash) || (a.bindTime && !locked && !a.act && !a.dash)) &&
    (c.block || a.guardBuffer) &&
    !a.hot &&
    !a.guardLock &&
    a.energy > 1;
  if (guarding && !a.guard) {
    clearLinks(a);
    a.guardTime = defendCut || (a.guardBuffer && !c.block) ? 0.184 : 0;
    a.stun = 0;
    sim.emit('shield', { a });
  }
  a.guard = !!guarding;
  if (guarding && a.bindTime) a.recovery = 0;
  if (a.dash) a.guardBuffer = 0;
  if (a.guard) {
    a.guardTime += dt;
    a.energy -= dt * 9;
    a.regenWait = 0.21;
  }
  if (
    (st.sword || st.unicorn || (st.zeta&&!a.wr)) &&
    free &&
    aligned &&
    hasTarget &&
    !a.guard &&
    c.vulcan &&
    !a.headGun &&
    !a.hot &&
    a.energy >= 2 &&
    d < 70
  ) {
    a.headGun = 0.083;
    a.energy -= 2;
    const socket=st.unicorn||st.zeta?(a.chestSide?'headR':'headL'):undefined;
    const from=st.zeta?centerOf(a,6.9).addScaledVector(right(a.yaw),a.chestSide?.33:-.33):socket?emission(a,socket,b):centerOf(a, 6.46).addScaledVector(right(a.yaw), a.chestSide ? 0.64 : -0.64);
    a.chestSide = !a.chestSide;
    sim.cast(a, from, sim.aimPoint(a, b, from, 379), 15, 'vulcan', 0.105, 0.07, false, socket);
  }
  if(st.zeta){
    if(free&&!a.guard)zetaInput(frame,c,repeat,superReady);
    if(a.act||a.guard)a.escapeWindow=0;
    frame.c=c;
    return false;
  }
  if (st.sf) freedom.auxiliary(sim, a, b, c, dt, free, aligned);
  if (a.nodes) {
    if (!locked) commandArray(sim, a, c, dt);
    // Unavailable shield (overheat/guard lock) cannot fire a normal gun.
    if (c.block && !a.guard && (c.fire || c.ex)) c = { ...c, fire: false, ex: false };
    auxiliaries(sim, a, c, dt, free, aligned);
  }
  if (free && !a.guard && !hasTarget && st.dragon && c.rail && !a.rail) {
    invoke(sim, a, a, 5);
  } else if (free && !a.guard && !hasTarget && a.isPlayer && (a.meleeBuf || repeat)) {
    // In training the next target can spawn mid-string.
    sim.slash(a, null, Infinity, c);
  }
  if (free && !a.guard && hasTarget) {
    if (blockedRush) {
      a.request = '';
      sim.emit('arrayInfo', { a, name: '对舰刀全力突贯 · ' + blockedRush });
    } else if (!st.pt30 && superReady) {
      a.request = '';
      a.gauge = 0;
      if (st.unicorn) beginRx(sim,a,b,4);
      else if (st.dragon) invoke(sim, a, b, 4);
      else if (st.sword) {
        rushStep(a, b, 0);
        startProtection(a);
        a.chain = a.comboWait = a.meleeBuf = 0;
        if (d > 10) sim.emit('rush', { a, pos: centerOf(a) });
      } else if (st.sf) freedom.burst(sim, a, b);
      else if (a.desk) stamp(sim, a, b);
      else if (a.id === RAPTOR) {
        a.overdrive = 5;
        a.mag = st.mag;
        a.reload = a.dashCD = 0;
      } else if (a.id === MARK42) {
        a.act = { kind: 'assemble', t: 0, len: 0.52, target: b };
        assembleLegion(sim, a, b);
      } else {
        a.act = {
          kind: 'ult',
          t: 0,
          len: a.id === SIEGE ? 0.84 : a.nodes ? supportLen : 1.64,
          support: !!a.nodes,
          target: b,
          tick: 0,
          lock: centerOf(b)
        };
        if (a.nodes) a.charge = 0;
        startProtection(a);
        a.brace = a.act.len;
        a.aim = a.act.len;
      }
      sim.emit('ult', { a, pos: centerOf(a), name: (st.unicorn && a.awake ? st.ascended : st.moves)[4] });
    } else if (st.unicorn && c.rail && aligned && !a.rail) {
      beginRx(sim,a,b,5);
    } else if (st.dragon && c.rail && !a.rail) {
      invoke(sim, a, b, 5);
    } else if (ice && !a.gatling && aligned) {
      invoke(sim, a, b, 7);
    } else if (st.dragon && c.vulcan && !a.headGun && (a.awake || aligned)) {
      invoke(sim, a, b, 6);
    } else if (st.sword && c.rail && !a.rail) {
      a.request = '';
      a.rail = st.railCD;
      a.aim = a.chain = a.comboWait = a.meleeBuf = 0;
      // Step only into a clear forward opening. A close crowd should
      // stay within both edges, even when the lock is behind the pilot.
      const approach =
        d > bladeReach(a) &&
        d <= impulseReach.spin &&
        facing(a, b) < 0.68 &&
        !b.down &&
        !b.retreat &&
        !b.tech &&
        !b.dash &&
        sim.line(a, b);
      a.act = {
        kind: 'slash',
        heading: approach ? bearing(a, b) : a.yaw,
        spin: true,
        step: 4,
        heavy: true,
        t: 0,
        dock: !a.awake,
        catch: approach,
        len: 0.74,
        contact: 0.49,
        target: b,
        style: 'normal'
      };
      if (a.awake) Object.assign(a.act, poleSpin, { step: 0, heavy: false });
      a.attackNum++;
      sim.emit('ex', { a, pos: centerOf(a), name: st.moves[5], rail: true });
    } else if (st.sword && c.assist && c.fire) {
      if (knifeAim && !a.gatling) {
        a.request = '';
        a.gatling = 1.45;
        a.aim = a.chain = a.comboWait = a.meleeBuf = 0;
        a.act = {
          ...impulseCuts.knife[0],
          heading: bearing(a, b),
          t: 0,
          catch: d <= impulseReach.knife && !b.retreat && !b.down,
          target: b
        };
        if (a.act.catch && d > 10) sim.emit('rush', { a, pos: centerOf(a) });
        a.inv = Math.max(0.102, a.inv);
        a.attackNum++;
      }
    } else if (st.sf && c.rail && !a.rail && aligned) {
      freedom.rail(a, b);
      sim.emit('ex', { a, pos: centerOf(a), name: st.moves[5], rail: true });
    } else if (c.ex && !a.ex && aligned && (a.id !== RAPTOR || d <= 48) && !a.hot && a.energy >= st.cost) {
      // Straight flight can leave a ±1e-17 lateral projection. Treat it as
      // neutral so a replay never flanks on the other side of the target.
      a.orbitSide = Math.sign(x) || (a.strafe < -1e-6 ? -1 : 1);
      a.request = '';
      sim.useEx(a, b, d);
    } else if (!change && (a.meleeBuf || repeat) && facing(a, b) < (a.riposte ? 0.22 : meleeFacing(a, a.chain))) {
      sim.slash(a, b, d, c);
    } else if (!a.nodes && c.sub && !a.sub && (aligned || a.id === RANGER)) {
      a.request = '';
      sim.useSub(a, b);
    } else if (
      aligned &&
      !a.join &&
      !(a.nodes && (a.charge || c.assist)) &&
      (c.fire || a.fireBuf) &&
      !a.cd &&
      a.mag > 0 &&
      !a.reload
    ) {
      a.fireBuf = 0;
      sim.shoot(a, b, d, st);
      a.aim = 0.52;
    } else if (c.reload && a.mag < st.mag && !a.reload) {
      a.reload = st.reload;
    }
  }
  if (a.act || a.guard) a.escapeWindow = 0;
  frame.c = c;
  return false;
}
