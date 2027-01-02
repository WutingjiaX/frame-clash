import { cpuDamage } from '../pilotLevels.js';
import { RAPTOR, SIEGE } from '../content/roster.js';
import { fleetRespawn } from '../content/modes.js';
import { V, wrap, gainBurst, clamp } from '../common.js';
import { active, centerOf, right, forward, facing, dist, stopPair, stopActor } from './rules.js';
import { charging, supporting } from '../support.js';
import { psiBlock, absorb } from '../axiom.js';
import { reflect, recycle, shellActive, afterHit } from '../auxiliary.js';
import { earn, redArmor, amplify, redArmorScale, canPilot } from '../awakening.js';
import { broken as failed, SHIELD, impactWear } from '../wear.js';
import { registerHit, opening, clearLinks, rifleFlinch } from '../links.js';
import { attackPower } from '../career.js';
import { feedback } from '../office.js';
import { moveSlot, weaponName } from './match.js';
import { assistHit } from '../modules.js';
import { gravityStun } from '../gravity.js';
import { impulseHold, bladeFlinch, impactPause } from '../melee.js';
import { torqueAt, massProperties } from '../dynamics.js';
import { knockDown } from '../knockdown.js';

// Resolve defenses, damage, hit reactions and knockdowns in that order.
export function damageCover(sim, c, dmg, pos, a) {
  if (!c.alive || !c.breakable) return;
  c.hp -= dmg;
  if (c.hp <= 0) {
    c.alive = false;
    sim.emit('collapse', { c, pos: V(c.x, c.h * 0.43, c.z), a });
  }
}

export function damage(
  sim,
  a,
  b,
  value,
  kind,
  pos,
  finish = false,
  incoming = null,
  guaranteed = false,
  skinContact = false,
  emitter = a.act
) {
  if (!active(b) || b.down) return false;
  if (guaranteed && kind === 'ult' && b.ultInv > 0 && b.inv > 0) {
    if (emitter && !emitter.countered) {
      emitter.countered = true;
      sim.emit('arrayInfo', {a:b, name:'大招无敌 · 抵消命中'});
    }
    return false;
  }
  if (a?.p && b.act?.rx === 3 && !b.act.nt && facing(b,a)<1.22 && !guaranteed &&
      ['bolt','charged','photon','gravity','unibeam','node','shieldBeam','dragoon','calidus','longRifle'].includes(kind)) {
    b.defense.blocks++;
    sim.emit('shield',{a:b,pos});
    return false;
  }
  if (charging(b)) return false;
  if (b.nodes && b.awake && kind !== 'slash' && kind !== 'thrust' && !skinContact) {
    psiBlock(sim, b, a, pos, incoming, kind);
    return false;
  }
  if (!guaranteed && b.field && kind !== 'slash' && kind !== 'thrust') {
    absorb(sim, b, pos, value);
    return false;
  }
  if (!guaranteed && (b.inv > 0 || b.fall > 0.06)) return false;
  if (b.st?.zeta && b.awake && !b.sensorCD && !guaranteed &&
      ['bolt','charged','photon','unibeam','gravity','node','shieldBeam','dragoon','calidus','longRifle'].includes(kind)) {
    b.sensorCD=3;
    b.defense.blocks++;
    sim.emit('shield',{a:b,pos});
    sim.emit('arrayInfo',{a:b,name:'生化感应器 · 偏转'});
    return false;
  }
  const melee = kind === 'slash' || kind === 'thrust',
    ult =
      (a.st?.sword && kind === 'slash' && a.act?.over) ||
      kind === 'collapseRifle' ||
      kind === 'singularity' ||
      kind === 'salvo30' ||
      kind === 'overShot' ||
      kind === 'ult' ||
      kind === 'stamp' ||
      kind === 'salvo' ||
      kind === 'legion';
  const dir = (incoming?.clone() || b.p.clone().sub(a.p)).normalize();
  // An overhead strike can arrive almost vertically. Brace toward the
  // attacker, not the horizontal projection of the descending blade.
  // Scripted campaign troops keep their authored escort timings. The
  // player and campaign pilots with the full control set can still brace.
  const braceHit = guaranteed && kind === 'ult' && b.guard && !b.dash &&
    (!sim.mission || canPilot(b)) && facing(b, a) < 1.36;
  const guard = braceHit || (!guaranteed && b.guard && Math.abs(wrap(Math.atan2(-dir.x, -dir.z) - b.yaw)) < 1.36);
  if (b.rack && !guaranteed && !ult && !guard && reflect(sim, b, a, kind, value)) {
    b.defense.blocks++;
    return false;
  }
  const sweep = melee ? (a.act?.step % 2 ? -1 : 1) : 0;
  const push = V(dir.x, 0, dir.z).normalize();
  if (melee) {
    if (guard) pos = centerOf(b, 4.28).addScaledVector(dir, -3.6);
    else if (!skinContact) pos = pos.clone().addScaledVector(dir, -1.26);
    if (kind === 'slash' && !finish && a.act?.style !== 'stab')
      push.addScaledVector(right(a.yaw), -0.63 * sweep).normalize();
  }
  if (kind === 'facts' && a.desk?.sampleKey === b.key) value += 70 * a.desk.samples;
  // Keep the combat multiplier order intact. Track only defender-side reductions
  // so difficulty, chain scaling and the attacker's bonuses stay in the baseline.
  let protection = 1;
  const reduce = factor => {
    protection *= factor;
    value *= factor;
  };
  const parry = !guaranteed && guard && b.guardTime < 0.184;
  if (guard) {
    if (parry) {
      b.inv = 0.211;
      b.counter = 0.89;
      b.energy = Math.min(b.st.boost, b.energy + 16);
      gainBurst(b, 9);
      b.deflects++;
      b.defense.parries++;
      earn(b, 12);
      if (melee && !redArmor(a)) {
        a.stun = 0.539;
        a.act = null;
        a.meleeBuf = a.chain = a.comboWait = 0;
        a.kick.addScaledVector(forward(a.yaw), -35);
      }
      if (b.rack) recycle(sim, b);
      sim.emit('parry', { a, b, pos, dir, melee, voice: kind, over: !!a.act?.over });
      return false;
    }
    // The short blade catches the shield latch; a perfect guard above still wins.
    // Charge each pulse separately. A nearly empty shield only absorbs
    // the fraction it can pay for, including on a single heavy strike.
    const cost = braceHit ? value * 0.03 : melee && a.act?.knife ? 42 : value * 0.098;
    const mitigation = failed(b, SHIELD) ? 0.25 : 0.5;
    const fraction = braceHit ? clamp(b.energy / Math.max(cost, 0.001), 0, 1) : 0;
    b.energy -= cost;
    if (b.energy <= 0) {
      b.energy = 0;
      b.guardLock = 1.423;
      b.guard = false;
      if (!redArmor(b)) b.stun = 0.54;
      sim.emit('break', { a, b, pos, voice: kind, over: !!a.act?.over });
    }
    reduce(braceHit ? 1 - mitigation * fraction : failed(b, SHIELD) ? 0.38 : 0.178);
  }
  const armored = redArmor(b);
  const solid = !guard && !b.brace && b.dash <= 0;
  const link = registerHit(a, b, kind, sim.t, solid && !guaranteed && !armored);
  const limit = link?.limit && !finish;
  if (limit) finish = true;
  value *= link?.scale ?? 1;
  const punish = !guard && b.broken > 0;
  if (b.exposed) value *= 1.15;
  if (punish) value *= 1.3;
  const rear = melee && facing(b, a) > 1.88;
  if (rear) value *= a.id === RAPTOR ? 1.35 : 1.14;
  value *= melee ? 0.95 : ult ? 0.86 : 0.71;
  if (!sim.watching && !a.isPlayer && a.team === 1)
    value *= a.aiLevel == null || sim.cfg.online ? sim.enemyDamage : cpuDamage(a.aiLevel);
  if (b.brace > 0) reduce(0.61);
  if (b.st.sword && !melee && (b.sprinting || b.dash || (b.act?.catch && b.act.t / b.act.len < 0.5))) reduce(0.88);
  const ordinary = !guaranteed && !ult && !(melee && a.act?.over);
  const stockShot = ordinary && !melee && !kind.startsWith('aux');
  if (ordinary && !melee && b.rack?.code.includes('S')) reduce(0.9);
  if (ordinary && melee && !guard && a.rack?.code.includes('R')) value *= 1.1;
  if (stockShot && a.rack?.code.includes('T') && dist(a, b) >= 40) value *= 1.14;
  if (b.rack && !guaranteed && shellActive(b)) reduce(0.55);
  const armor = b.st?.zeta && b.awake ? .75 : redArmorScale(b);
  const siege = b.id === SIEGE && b.awake ? 0.7 : 1;
  protection *= siege * armor;
  value *= amplify(a, kind) * siege * armor;
  if (b.moonWard > 0) reduce(0.75);
  const pilot = b.st.aptitude?.armor ?? 1;
  protection *= pilot;
  value *= attackPower(a, kind) * pilot;
  // Some campaign encounters have a physical second layer. Clamp after all
  // pilot and armour multipliers, including splash and simultaneous hits.
  const amount = Math.min(b.hp - (b.stopAt || 0), Math.max(1, Math.round(value)));
  if (amount <= 0) return false;
  if (guard) b.defense.guards++;
  if (protection < 1) {
    const raw = Math.min(b.hp - (b.stopAt || 0), Math.round(value / protection));
    b.defense.saved += Math.max(0, raw - amount);
  }
  earn(a, amount * 0.024);
  earn(b, amount * 0.034);
  b.hp -= amount;
  b.received += amount;
  a.dealt += amount;
  if (a.desk && !kind.startsWith('aux')) feedback(sim, a, b, kind, moveSlot[kind]);
  const weapon = weaponName(a, kind);
  a.weaponDamage[weapon] = (a.weaponDamage[weapon] || 0) + amount;
  b.flashTime = 0.096;
  b.flash = 0.85;
  if (!ult) gainBurst(a, amount * 0.025, kind);
  gainBurst(b, amount * 0.022);
  if (sim.cfg.online) {
    if (a.comboEnemyKey !== b.key || !(a.comboUntil > sim.t)) {
      a.comboHits = 0;
      a.comboDamage = 0;
    }
    a.comboEnemyKey = b.key;
    a.comboUntil = sim.t + 1.51;
    a.comboHits++;
    a.comboDamage += amount;
    a.highCombo = Math.max(a.highCombo, a.comboHits);
  } else if (a.isPlayer) {
    sim.hitCount++;
    if (sim.comboTarget !== b) {
      sim.combo = 0;
      sim.comboDmg = 0;
      sim.comboTarget = b;
    }
    sim.comboTimer = 1.51;
    sim.combo++;
    sim.comboDmg += amount;
    a.highCombo = Math.max(a.highCombo, sim.combo);
    sim.score += Math.round(amount * (1 + Math.min(0.5, 0.037 * (sim.combo - 1))));
  }
  if (kind === 'bolt') a.hit++;
  if (guaranteed && finish && !armored && !supporting(b)) {
    b.tech = b.techDelay = b.launch = 0;
    b.dash = b.evadeWindow = b.retreat = b.brace = 0;
    b.guard = false;
  }
  // Patrol fire chips HP and can be guarded, but a screen of respawning
  // fighters must not shred a subsystem or reset a pilot's action.
  const patrol = kind === 'escort';
  if (solid && b.hp && !patrol) impactWear(sim, a, b, amount, pos, dir, melee, sweep);
  const shell = kind === 'shell' && amount >= 100;
  const blast =
    shell ||
    kind === 'xiphias' ||
    kind === 'rail' ||
    kind === 'thrust' ||
    kind === 'artillery' ||
    (kind === 'mortar' && amount >= 90);
  const light =
    patrol ||
    kind === 'dragoon' ||
    kind.startsWith('aux') ||
    !!a.procNames?.[kind] ||
    kind === 'node' ||
    kind === 'drone' ||
    kind === 'vulcan' ||
    kind === 'gatling' ||
    kind === 'iceShard' ||
    kind === 'pellet';
  // Consecutive impacts can deal damage without renewing control loss indefinitely.
  // A clean last cut cashes out the string even if a prior cut broke poise.
  // Guard, dash, armor, active knockdown and invulnerability still win.
  const impulse = melee && a.st.sword && a.act?.target === b && !b.port && !b.breed;
  // Grace stops crossfire and new openers, not the next real contact
  // of an uninterrupted, finite blade string on the same opponent.
  const returning = kind === 'slash' && a.act?.step > 0 && a.act.target === b && !a.act.over && b.escapeWindow > 0;
  const continuing = b.stun > 0 && b.meleeSource === a && ((impulse && b.impulseHold > 0) || returning);
  // The missile prelude can break poise just before the core or the
  // collapse. Neither stage may be suppressed by that recovery grace.
  const bird = a.st?.pt30 && !b.port && !b.breed;
  const core = bird && kind === 'singularity';
  const overCut = bird && melee && a.act?.over && a.act.target === b;
  const stagger =
    solid &&
    !armored &&
    (!b.strainGrace || core || overCut || continuing || limit || (melee && finish && !b.breed)) &&
    !patrol &&
    !assistHit(kind);
  if (stagger && !b.armorBreak) {
    const factor = melee ? 0.67 : light ? 0.82 : blast ? 1.18 : 1.14;
    const pry = a.st?.zeta && kind==='charged' ? b.st.stability*.44 :
      melee && a.act?.knife && a.act.step === 1 ? b.st.stability * 0.5 : 0;
    b.heat = Math.min(b.st.stability, b.heat + amount * factor + pry);
    b.strainHold = 0.39;
  }
  const broken = !!(stagger && !finish && !b.armorBreak && b.heat >= b.st.stability && b.hp);
  const openingTime = stagger && !finish && !broken && !blast ? opening(b, link, dist(a, b), amount) : 0;
  if (
    link?.slot &&
    a.target === b &&
    canPilot(a) &&
    !a.reload &&
    (link.slot === 'K' ||
      link.slot === 'E' ||
      link.slot === 'R' ||
      (a.st.sword && (link.slot === 'L' || link.slot === 'knife')))
  )
    a.cd = Math.min(a.cd, 0.064);
  const gravityTime = bird && stagger && !finish ? gravityStun(emitter, b, kind) : 0;
  const heavy = finish || broken || blast || core || (a.act?.style === 'counter' && melee);
  const stage = a.act?.step || 0;
  const bladePower = finish
    ? 1.63
    : broken
      ? 1.4
      : heavy
        ? 1.27
        : (a.id === SIEGE ? 1.2 : a.id === RAPTOR ? 0.94 : 1.06) + stage * 0.085;
  const power = guard
    ? 0.18
    : armored || b.brace
      ? 0.15
      : melee
        ? bladePower
        : finish
          ? 1.45
          : broken
            ? 1.22
            : heavy
              ? 1.08
              : openingTime
                ? 0.68
                : light
                  ? 0.16
                  : clamp(amount / 180, 0.19, 0.6);
  const hold = impulse && stagger && !finish ? impulseHold(a) : 0;
  const flinch = melee && !finish ? (overCut ? 0.34 : hold || bladeFlinch(a)) : 0;
  const duration =
    guard || b.brace
      ? 0.14
      : finish
        ? 0.44
        : core
          ? 0.46
          : broken
            ? 0.4
            : melee
              ? Math.max(flinch + 0.025, a.id === RAPTOR ? 0.263 : 0.338)
              : heavy
                ? 0.4
                : openingTime
                  ? Math.max(0.2, openingTime)
                  : light
                    ? 0.09
                    : 0.16;
  if (!armored && (!b.reaction || power >= b.impact.power || b.reaction < b.impact.duration * 0.6)) {
    b.impact = {
      power,
      dir: push,
      side: sweep || Math.sign(dir.dot(right(b.yaw))) || 1,
      broken,
      duration,
      cut: melee && solid,
      finish
    };
    b.reaction = duration;
  }
  if (!armored && (stagger || guard))
    torqueAt(b, pos, push, (guard ? 0.32 : 1) * (finish ? 1170 : melee ? 710 : heavy ? 490 : 210) * power);
  const pause = !armored && melee && (stagger || guard) ? impactPause(a, guard, finish, broken, heavy) : 0;
  sim.emit('damage', {
    a,
    b,
    pos,
    amount,
    kind,
    guard,
    finish,
    broken,
    heavy,
    power,
    dir,
    sweep,
    rear,
    punish,
    limit: !!limit,
    ...(melee
      ? {
          pause,
          form: a.act?.form,
          style: a.act?.style,
          stage,
          knife: !!a.act?.knife,
          assault: !!a.act?.assault,
          over: !!a.act?.over
        }
      : null)
  });
  if (pause) stopPair(a, b, pause);
  else if (stagger && heavy) stopActor(b, broken ? 0.042 : 0.025);
  if (!b.hp) {
    a.kills++;
    b.deaths++;
    b.dead = true;
    b.sprinting = false;
    b.act = null;
    b.guard = false;
    b.v.set(0, 0, 0);
    b.respawn = 0;
    if (sim.armada) b.respawn = fleetRespawn;
    else if (sim.training) b.respawn = 1.691;
    else if (sim.reserves[b.team] > 0) {
      sim.reserves[b.team]--;
      b.respawn = 2.62;
    }
    sim.emit('kill', {
      a,
      b,
      voice: kind,
      cleaved: !!(melee && a.act?.form === 'cleave' && !guard),
      over: !!a.act?.over,
      pos: centerOf(b),
      respawn: b.respawn
    });
    if (a.isPlayer) sim.score += 500;
    sim.fatalTarget = b;
    return true;
  }
  if (a.rack || b.rack) afterHit(sim, a, b, amount, melee, guard, pos, ordinary, stockShot);
  if (stagger || ((solid || braceHit) && !armored && finish && guaranteed)) {
    if (finish || melee || broken || blast || openingTime || gravityTime) {
      b.chain = b.meleeBuf = b.comboWait = 0;
      if (b.request !== 'dash') b.request = '';
    }
    if (melee) {
      b.meleeSource = a;
      b.impulseHold = hold;
      b.escapeWindow = hold ? 0 : 0.38;
      if (b.request === 'dash') b.inputGrace = 0.32;
    }
    const oldStun = b.stun;
    const force = clamp(Math.sqrt(((55 / massProperties(b).mass) * 250) / b.st.stability), 0.78, 1.24);
    if (finish) {
      clearLinks(b);
      knockDown(sim, b, push, force, melee);
      if (melee && b.down && a.act?.form === 'cleave') {
        b.kick.multiplyScalar(0.32);
        b.v.y = sim.fleet ? -19 : b.p.y > b.ground + 0.2 ? -36 : 5;
        sim.emit('plunge', { a, b, pos });
      } else if (melee && b.down && !sim.fleet && b.airborne && b.p.y > 2 && a.airborne) {
        b.v.y = -Math.max(24, b.p.y * 2.5);
        sim.emit('plunge', { a, b, pos });
      }
    } else if (broken || blast || melee || openingTime || gravityTime) {
      if (core) b.escapeWindow = b.launch = b.techDelay = 0;
      // A short ranged flinch still leaves the second clean J eligible.
      if (openingTime > rifleFlinch || (gravityTime && kind === 'salvo30')) b.linkRest = 1.48;
      if (broken) {
        b.broken = b.st.breakTime;
        b.armorBreak = 1.37;
        b.heat = 0;
      }
      const stun = broken
        ? b.st.breakTime
        : melee && a.act?.assault && !stage
          ? 0.24
          : blast
            ? 0.4
            : openingTime || flinch;
      b.stun = Math.max(b.stun, stun, gravityTime, hold);
      const kick = melee
        ? broken
          ? 21
          : heavy
            ? 19
            : (a.id === SIEGE ? 17 : a.id === RAPTOR ? 11 : 14) + stage * 1.8
        : 18;
      // Keep the twin pistol opener inside the 32 m rush envelope.
      const recoil = blast ? 30 : bird && kind === 'overShot' ? 2 : openingTime || gravityTime ? 5 : kick;
      b.kick.copy(push).multiplyScalar(force * recoil);
      b.act = null;
      if (shell || kind === 'rail') {
        b.launch = b.stun;
        b.techDelay = 0.18;
        b.v.y = Math.max(b.v.y, 14);
      }
      b.pressure += b.stun - oldStun;
      b.pressureWait = 0.55;
      if (b.pressure >= 0.49) {
        b.strainGrace = b.stun + 0.24;
        b.pressure = 0;
      }
    } else if (!b.hitCD) {
      b.kick.addScaledVector(push, force * 4.5 * power);
      b.hitCD = 0.095;
    }
    if (melee && !hold) b.escapeWindow = Math.max(b.escapeWindow, b.stun);
  }
  return true;
}
