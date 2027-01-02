import {resetZeta} from '../zeta/combat.js';
import { SQUAD } from '../content/modes.js';
import { HINU } from '../content/roster.js';
import { newBrain } from '../cpu.js';
import { resetSprint, timers, forward, centerOf, active } from './rules.js';
import { resetAwakening } from '../awakening.js';
import { restore } from '../wear.js';
import { resetRack } from '../auxiliary.js';
import { resetArray } from '../axiom.js';
import * as freedom from '../freedom.js';
import { clamp } from '../common.js';
import { initMotion } from '../dynamics.js';
import { sizes, arenaPad } from '../formation.js';
import { weaponResults } from './match.js';

// Reinforcements, tie breaks and victory conditions.
export function respawn(sim, a) {
  if (!a.isPlayer && !sim.mission) a.bot = newBrain(sim.rand);
  resetSprint(a);
  resetAwakening(a, sim.training);
  restore(a);
  resetRack(a);
  a.down = a.techDown = null;
  if (a.desk) {
    a.desk.version = 1;
    a.desk.samples = 0;
  }
  a.respawn = 0;
  a.dead = false;
  a.spin = 0;
  a.meleeHeld = false;
  a.hp = a.max;
  a.request = '';
  a.gauge = sim.training ? 100 : Math.max(36, a.gauge);
  if (a.st.pt30) a.cutGauge = sim.training ? 100 : Math.max(36, a.cutGauge);
  a.energy = a.st.boost;
  a.mag = a.st.mag;
  a.heat = 0;
  a.guard = false;
  a.act = null;
  a.chain = 0;
  const id = a.id;
  for (const k of timers) a[k] = 0;
  if (id === HINU) resetArray(a);
  if (a.st.sf) freedom.resetFreedom(a);
  a.jammed = a.jackUntil = 0;
  if (a.st.zeta) resetZeta(a);
  if (a.st.sword || a.st.unicorn || a.st.dragon) a.rail = a.headGun = a.gatling = 0;
  if (sim.training) {
    const at = sim.watching ? sim.actors[0] : sim.player;
    if (sim.cfg.drill != null) {
      const d = [7, 24, 72, 24][sim.cfg.drill] || 24;
      const extra = sim.actors.indexOf(a) - 1;
      a.p.set(
        extra > 0 ? (extra === 1 ? -12 : 12) : 0,
        sim.fleet ? 32 : 0,
        extra > 0 ? 19 : a === at ? -d / 2 : d / 2
      );
      sim.constrain(a, a.p.clone());
    } else if (sim.actors.length > 2) {
      const [x,z] = arenaPad(a.flightIndex), sign = a.team ? -1 : 1;
      a.p.set(sign*x, 0, sign*z);
    } else if (a === at) {
      a.p.set(0, 0, -21);
    } else {
      a.p.copy(at.p).addScaledVector(forward(at.yaw), 33);
      a.p.x = clamp(a.p.x, -84, 84);
      a.p.z = clamp(a.p.z, -84, 84);
      a.p.y = 0;
      sim.constrain(a, a.p.clone());
    }
  } else {
    const z = a.team === 0 ? -1 : 1;
    const index = sim.actors.filter(b => b.team === a.team).indexOf(a);
    // Extend the second half to the left instead of spawning beyond the map.
    a.p.set(index < 4 ? 2 + 16 * index : -14 - 16 * (index - 4), 16, 76 * z);
  }
  a.inv = sim.training ? 0.41 : 1.64;
  a.v.setScalar(0);
  a.kick.setScalar(0);
  if (sim.fleet) a.p.y = a.alt = 32;
  a.airborne = a.p.y > 1;
  sim.findTarget(a);
  if (a.target) a.yaw = Math.atan2(a.target.p.x - a.p.x, a.target.p.z - a.p.z);
  initMotion(a);
  sim.emit('respawn', { a, pos: centerOf(a) });
}

export function teamScore(sim, team) {
  let value = sim.reserves[team];
  for (const a of sim.actors)
    if (a.team === team) value += a.respawn > 0 ? 1 : a.dead ? 0 : Math.max(0, a.hp / a.max);
  if (sim.mode !== SQUAD) return value;
  const { blue, red } = sizes(sim.cfg);
  return value / ((team ? red : blue) + (sim.initialReserves?.[team] ?? 2));
}

export function checkWatchResult(sim) {
  const live = sim.actors.filter(active);
  for (const a of live) if (!active(a.target)) sim.findTarget(a);
  if (!active(sim.player) && live.length) sim.player = live.find((a) => a.team === sim.player.team) || live[0];
  const timeout = sim.timeLeft <= 0;
  if (
    !timeout &&
    sim.reserves.filter((_, team) => sim.actors.some((a) => a.team === team && (active(a) || a.respawn > 0))).length >
      1
  )
    return;
  const scores = sim.reserves.map((_, team) => sim.teamScore(team));
  const high = Math.max(...scores),
    leaders = scores.flatMap((n, i) => (Math.abs(high - n) < 1e-9 ? [i] : []));
  const winner = leaders.length === 1 ? leaders[0] : null;
  sim.result = { winner, draw: winner === null, timeout, t: sim.t };
  sim.emit('end', { result: sim.result });
}

export function checkResult(sim) {
  if (sim.training || sim.result) return;
  if (sim.watching) return sim.checkWatchResult();
  const any = (team) => sim.actors.some((a) => a.team === team && (active(a) || a.respawn > 0));
  const alive = any(0),
    enemies = any(1);
  if (!sim.cfg.online && sim.mode === SQUAD && alive && sim.player.dead && sim.player.respawn <= 0) {
    const mate = sim.living(0)[0];
    if (mate) {
      sim.transferTo(mate);
    }
  }
  if (!alive || !enemies || sim.timeLeft <= 0) {
    const delta = sim.teamScore(0) - sim.teamScore(1),
      tie = Math.abs(delta) < 1e-9;
    const win = alive && (!enemies || (!tie && delta > 0));
    sim.result = sim.resultStats(win);
    if (tie) sim.result.draw = true;
    if (sim.cfg.online) sim.result.winner = tie ? null : win ? 0 : 1;
    sim.emit('end', { result: sim.result });
  }
}

export function resultStats(sim, win) {
  const friends = sim.actors.filter((a) => a.team === 0),
    sum = (k) => friends.reduce((acc, a) => acc + a[k], 0);
  return {
    win,
    timeout: sim.timeLeft <= 0,
    t: sim.t,
    score: sim.score,
    kills: sum('kills'),
    damage: sum('dealt'),
    weapons: weaponResults(friends),
    taken: sum('received'),
    accuracy: sum('shots') ? Math.round((sum('hit') / sum('shots')) * 100) : 0,
    combo: Math.max(...friends.map((a) => a.highCombo)),
    wave: sim.wave,
    parries: sum('deflects')
  };
}
