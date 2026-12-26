import { SQUAD } from '../content/modes.js';
import { SIEGE, RAPTOR, tacticsFor } from '../content/roster.js';
import { active, facing, dist, hori, right, striking } from './rules.js';
import { clamp } from '../common.js';
import { pilotCommand } from '../cpu.js';
import { EDGE } from '../layout.js';

// Map training, AI and mode-specific decisions to ordinary pilot commands.
export function brain(sim, a, dt) {
  const b = a.target,
    o = a.bot,
    t = sim.t;
  if (sim.training && sim.dummy !== 2) o.pilot = false;
  if (!active(b) || (sim.training && sim.dummy === 0)) return {};
  if (sim.training && sim.dummy === 3) {
    // A repeatable live string. No scripted damage, teleport or forced hit.
    if (a.act?.kind === 'slash') {
      if (a.act.heavy || a.act.blocked) o.nextCut = t + 2.58;
      return { meleeTap: a.act.connected && !a.act.heavy && !a.act.blocked };
    }
    if (t < (o.nextCut ?? 0.86) || b.down || b.inv || a.stun || a.hot || facing(a, b) > 0.58) return {};
    const high = b.p.y - a.p.y;
    if (dist(a, b) > a.st.reach - 0.5 || Math.abs(high) > 5)
      return { z: hori(a, b) > 7 ? 1 : 0, up: high > 3, down: high < -3 };
    return { meleeTap: true };
  }
  if (sim.training && sim.dummy === 1)
    return {
      x: Math.cos(t * 0.86) * 0.83,
      z: clamp((dist(a, b) - 43) / 12, -0.55, 0.55),
      up: Math.sin(t * 1.39) > 0.74
    };
  if (!sim.mission) return pilotCommand(sim, a);
  // Scripted campaign waves are timed against carrier attacks and flight
  // replays. Keep their original input cadence and seeded random sequence.
  const rand = sim.rand;
  const diff = sim.combatRank,
    hard = !sim.watching && a.team === 0 ? 1 : diff;
  if (facing(a, b) > 1.28) {
    o.think = t + 0.075;
    o.cmd = {};
    return { z: 0.16 };
  }
  if (t < o.think) {
    const c = { ...o.cmd };
    c.dash = c.meleeTap = c.ult = c.sub = c.ex = false;
    return c;
  }
  const d = dist(a, b),
    dxy = hori(a, b),
    clear = sim.line(a, b);
  const c = {};
  o.think = t + [0.219, 0.132, 0.086][hard] * (0.86 + rand() * 0.41);
  if (t > o.switchAt && (sim.mode === SQUAD || (sim.watching && sim.cfg.watch === 'ffa'))) {
    sim.findTarget(a);
    o.switchAt = t + 1.96 + rand() * 3.2;
  }
  if (t > o.strategy) {
    o.direction = rand() < 0.5 ? 1 : -1;
    o.strategy = t + 1.28 + rand() * 2.06;
    o.aggressive = rand() < tacticsFor(a.id).campaignRush || d > 128;
    o.dest = o.aggressive ? 8 : tacticsFor(a.id).campaignGap + (rand() - 0.5) * 21;
    if (rand() < 0.516 && a.energy > 42) o.flight = t + 0.51 + rand() * 0.86;
  }
  const edge = sim.edge || EDGE,
    offX = a.p.x / edge,
    offZ = a.p.z / edge;
  const r = right(a.yaw);
  if (Math.max(Math.abs(offX), Math.abs(offZ)) > 0.795) {
    const k = r.x * offX + r.z * offZ;
    if (Math.abs(k) > 0.16) o.direction = -Math.sign(k);
  }
  c.x = o.direction * (d < 22 ? 0.45 : clear ? 0.83 : 1);
  c.z = clamp((d - o.dest) / 18, -0.8, 1);
  if (!clear) {
    c.z = 1;
    c.x *= 0.56;
    if (a.energy > 21) o.flight = t + 0.55;
  }
  if (o.aggressive && d < 24) {
    c.x *= 0.22;
    c.z = 1;
  }
  if (a.energy > 22 && !a.hot && ((o.flight > t && a.alt < 28) || (b.p.y - a.p.y > 11 && dxy < 64))) c.up = true;
  if (sim.fleet) {
    const delta = b.p.y + Math.sin(t * 1.2 + a.key) * 7 - a.p.y;
    c.up = delta > 4 && a.energy > 18;
    c.down = delta < -4;
  } else if (a.alt > 29 || (a.energy < 18 && a.p.y > 5)) c.down = true;
  const threat = sim.shots.some(
    (s) => s.a.team !== a.team && s.p.distanceToSquared(a.p) < 32 ** 2 && s.v.dot(a.p.clone().sub(s.p)) > 0
  );
  const rushed = striking(b) && facing(b, a) < 0.95 && d < 23;
  const zone = sim.zones.some((z) => z.a.team !== a.team && z.left < 0.49 && z.p.distanceTo(a.p) < z.r);
  if (a.id === SIEGE && d < 25) {
    c.z = -1;
    c.x *= 0.5;
  }
  if (zone) c.z = 1;
  const danger =
    zone ||
    threat ||
    rushed ||
    b.act?.kind === 'collapse' ||
    b.act?.kind === 'gravity' ||
    b.act?.kind === 'ult' ||
    b.act?.kind === 'cannon';
  if (danger && t > o.sinceDash && rand() < (rushed ? [0.16, 0.48, 0.74] : [0.086, 0.32, 0.53])[hard]) {
    if (a.energy > 19 && !a.dashCD && rand() < 0.59) {
      c.dash = true;
      c.x = o.direction;
      c.z = rushed ? -0.58 : 0.042;
      o.sinceDash = t + 0.65 + rand() * 0.74;
    } else if (a.energy > 15) {
      o.guardTo = t + 0.25 + rand() * 0.346;
      o.sinceDash = t + 0.72;
    }
  }
  if (t < o.guardTo && a.energy > 6) c.block = true;
  if (!danger && a.energy > 54 && d > 46 && t > o.sinceDash && rand() < 0.089) {
    c.dash = true;
    o.sinceDash = t + 1.1;
    c.z = 0.81;
    c.x *= 0.75;
  }
  if (t > o.rest) {
    if (clear && d < a.st.range - 0.93 && t > [1.45, 1.09, 0.67][hard]) {
      if (t > o.volley) o.volley = t + [0.52, 0.85, 1.02][hard] + rand() * 0.41;
      c.fire = true;
      if (o.volley - t < 0.187) o.rest = t + [1.21, 0.88, 0.57][hard] + rand() * 0.66;
    } else if (!clear && d > 28) c.fire = rand() < 0.29;
  }
  const punish = a.counter || b.stun || b.recovery || facing(b, a) > 1.77;
  const follow = striking(a) && a.act.connected && a.act.t / a.act.len > 0.32;
  if (
    clear &&
    !c.dash &&
    !c.block &&
    !b.guard &&
    d < a.st.reach &&
    a.energy >= a.st.cost &&
    (follow || punish || (!a.act && !rushed && rand() < [0.11, 0.27, 0.48][hard]))
  ) {
    c.melee = true;
    c.meleeTap = true;
  }
  if (a.nodes && danger && a.bank > 45 && !a.field && a.nodes[0].state !== 'guard' && t > o.skill) {
    c.block = c.sub = true;
    o.skill = t + 1.5;
  }
  if (t > o.skill && d < 138) {
    if (a.gauge >= 100 && (clear || a.nodes) && (a.id !== RAPTOR || d < 38)) {
      c.ult = true;
      o.skill = t + 1.06;
    } else if (!a.sub && d > (a.id === RAPTOR ? 14 : 24) && (clear || a.id !== RAPTOR)) {
      c.sub = true;
      o.skill = t + 1.2 + rand();
    } else if (
      !a.ex &&
      clear &&
      (a.id === SIEGE ? d > 22 : a.id === RAPTOR ? d < 42 : a.nodes ? d > 23 : a.st.pt30 ? d < 96 : d < 34)
    ) {
      c.ex = true;
      o.skill = t + 0.69;
    } else o.skill = t + 0.31;
  }
  if (a.mag < a.st.mag * 0.34 && d > a.st.range * 0.71) c.reload = true;
  if (a.id === RAPTOR && !a.ex && d > 9 && d < 32 && b.guard && clear) c.ex = true;
  if (b.down || b.fall > 0.236 || b.inv > 0.32) {
    c.fire = c.melee = c.meleeTap = c.ult = c.ex = false;
    c.z *= 0.52;
  }
  if (b.down) c.sub = false;
  o.cmd = { ...c };
  return c;
}
