import {resetZeta} from './zeta/combat.js';
import { assignLevels, PERFECT, cpuDamage } from './pilotLevels.js';
import { pilotInput, planCommands } from './simulation/perfect.js';
import { HINU } from './content/roster.js';
import { VERSUS, TRAINING, SQUAD, watchMode } from './content/modes.js';
import { defaultLineup, formation, sizes, arenaPad, soloPads } from './formation.js';
import { watchFormats, modes, seats, seatInfo } from './simulation/match.js';
import { Fleet } from './fleet.js';
import { rng, sides, units, V, PI } from './common.js';
import { makeCover } from './layout.js';
import { bearing, timers, resetSprint, active, bufferContact, canAim } from './simulation/rules.js';
import { rated, boostScale } from './career.js';
import { newBrain } from './cpu.js';
import { clearLinks } from './links.js';
import { resetArray, updateArray } from './axiom.js';
import * as freedom from './freedom.js';
import { resetAwakening } from './awakening.js';
import { restore, cycleSight } from './wear.js';
import { newDesk } from './office.js';
import { equip, tickRack } from './auxiliary.js';
import { initMotion, beginStep, resolveMotion } from './dynamics.js';
import { advanceBeams, settleBeams } from './beamClash.js';
import { bladeClashes } from './bladeClash.js';
import { supporting } from './support.js';
import { stepLauncher } from './shoulderLauncher.js';
import { syncPose } from './flightTape.js';

import * as targeting from './simulation/targeting.js';
import * as mobility from './simulation/mobility.js';
import * as weapons from './simulation/weapons.js';
import * as projectiles from './simulation/projectiles.js';
import * as actions from './simulation/actions.js';
import * as damage from './simulation/damage.js';
import * as opponents from './simulation/opponents.js';
import * as round from './simulation/round.js';
import * as pilot from './simulation/pilot.js';

export { contactPhase } from './melee.js';
export {
  modes,
  difficulties,
  dummies,
  weaponName,
  weaponResults,
  watchFormats,
  seatInfo,
  seats
} from './simulation/match.js';
export {
  techCost,
  canTech,
  stopActor,
  escapeCooldown,
  retreatRange,
  nearbyThreat,
  facing,
  canAim,
  rushBlock,
  centerOf,
  forward,
  right,
  boxHit
} from './simulation/rules.js';

// The tick order and virtual hooks are shared by local play, verification,
// authoritative rooms and mode subclasses. Systems call back through sim.
export class Battle {
  constructor(config = {}, seed = Math.floor(Math.random() * 2 ** 31)) {
    this.cfg = { ...defaultLineup, map: 0, mode: VERSUS, diff: 1, ...config };
    const cfg = this.cfg;
    if (cfg.mode === 2) cfg.mode = 0;
    if (!cfg.online && ['1v1', '2v2'].includes(cfg.watch)) {
      cfg.blue = cfg.red = cfg.watch === '2v2' ? 2 : 1;
      if (cfg.watch === '1v1') cfg.watch = 'free';
    }
    this.watching = !cfg.online && (Object.hasOwn(watchFormats, cfg.watch) || cfg.watch === '2v2');
    if (this.watching) cfg.mode = watchMode(cfg);
    this.mode = this.cfg.mode;
    this.training = this.mode === TRAINING;
    this.reset(seed);
  }
  reset(seed) {
    const cfg = this.cfg;
    // Campaign ace uses elite targeting and reaction timing. Its distinct
    // pressure, resources and objectives are handled by Campaign.
    this.combatRank = Math.min(cfg.diff, 2);
    this.enemyDamage = cpuDamage(this.combatRank);
    this.seed = seed;
    this.driveLog = null;
    this.fleet = cfg.map === 3 ? new Fleet(seed) : null;
    this.rand = rng(seed);
    this.t = 0;
    this.timeLeft = modes[this.mode].seconds;
    this.cd = 2.25;
    this.zones = [];
    this.events = [];
    this.bots = [];
    this.shots = [];
    this.drones = [];
    this.scheduled = [];
    this.cover = makeCover(cfg.map);
    this.lastID = 0;
    this.actors = [];
    this.result = null;
    this.halt = 0;
    this.wave = 1;
    this.reserves = [this.mode === SQUAD ? 2 : 0, this.mode === SQUAD ? 2 : 0];
    this.dummy = this.training && cfg.clashDrill ? 4 : this.training && cfg.recoveryDrill ? 3 : 0;
    this.combo = 0;
    this.hitCount = 0;
    this.score = 0;
    this.comboDmg = 0;
    this.comboTimer = 0;
    this.comboTarget = null;
    this.fatalTarget = null;
    this.setupActors(cfg);
    assignLevels(this);
    this.readCommands = this.actors.some(a => a.aiLevel === PERFECT);
  }
  setupActors(cfg) {
    const { blue, red } = sizes(cfg);
    const groupTraining = this.training && blue + red > 2;
    if (groupTraining || (this.watching ? cfg.watch === 'free' : this.mode === SQUAD)) {
      if (groupTraining && this.watching) this.dummy = 2;
      if (this.watching && !cfg.reinforce) this.reserves = [0, 0];
      this.initialReserves = [...this.reserves];
      for (const { key, index, team, badge } of formation(cfg)) {
        const [x, z] = arenaPad(index),
          sign = team ? -1 : 1;
        const a = this.spawn(cfg[key], team, x * sign, z * sign, !this.watching && (key === 'slot' || !!cfg.online));
        a.flightIndex = index;
        if (this.watching) Object.assign(a, { badge, tint: team ? '#ff7669' : '#64e4ff' });
      }
      this.player = this.actors[0];
      for (const [i, a] of this.actors.entries()) {
        if (i < 2) a.target = this.actors[1 - i];
        else this.findTarget(a);
        a.yaw = bearing(a, a.target);
      }
      return;
    }
    if (this.watching) {
      const keys = seats(cfg.watch, cfg),
        duel = keys.length === 2,
        squad = cfg.watch === '2v2';
      if (this.training) this.dummy = 2;
      this.reserves = cfg.watch === 'ffa' ? Array(keys.length).fill(0) : squad && cfg.reinforce ? [2, 2] : [0, 0];
      const pads = duel && cfg.watch !== 'ffa' ? [[0, -42], [0, 42]] : soloPads(keys.length);
      keys.forEach((key, i) => {
        const { team, badge, tint } = seatInfo(cfg.watch, i);
        const a = this.spawn(cfg[key], team, ...pads[i]);
        a.badge = badge;
        a.tint = tint;
      });
      this.player = this.actors[0]; // Camera subject only. All seats remain bots.
      for (const [i, a] of this.actors.entries()) {
        a.target = this.actors[squad ? 3 - i : (i + 1) % this.actors.length];
        a.yaw = bearing(a, a.target);
      }
      return;
    }
    this.player = this.spawn(cfg.slot, 0, 0, this.training ? -20 : -42, true);
    let rival = this.spawn(cfg.enemy, 1, 0, this.training ? 16 : 42, !!cfg.online);
    if (this.training && cfg.drill != null) {
      const d = [7, 24, 72, 24][cfg.drill] || 24;
      this.player.p.z = -d / 2;
      rival.p.z = d / 2;
      if (cfg.drill === 3) for (const s of sides) this.spawn(s === 1 ? cfg.ally : cfg.other, 1, s * 12, 19);
    }
    if (this.training && cfg.clashDrill) {
      rival.bot.pilot = true;
      rival.st = this.player.st;
      rival.max = rival.hp = this.player.max;
      rival.energy = rival.st.boost;
    }
    this.player.target = rival;
    for (const a of this.actors) this.findTarget(a);
  }
  pilotStats(id, seat) {
    return rated(units[id], this.cfg.ratings?.[seat], boostScale(this.cfg));
  }
  transferTo(mate) {
    this.player.isPlayer = false;
    mate.isPlayer = true;
    mate.aiLevel = undefined;
    this.player = mate;
    mate.bot.pilot = false;
    mate.request = '';
    mate.meleeBuf = mate.fireBuf = 0;
    mate.focus = -1;
    mate.st = this.pilotStats(mate.id, 0);
    this.emit('transfer', { a: mate });
  }
  spawn(id, team, x, z, isPlayer = false) {
    const st = isPlayer ? this.pilotStats(id, this.actors.length) : units[id];
    const a = {
      key: ++this.lastID,
      id,
      team,
      st,
      isPlayer,
      p: V(x, 0, z),
      v: V(),
      kick: V(),
      yaw: team ? PI : 0,
      spin: 0,
      meleeHeld: false,
      target: null,
      pitch: 0,
      dead: false,
      ground: 0,
      airborne: false,
      alt: 0,
      speed: 0,
      strafe: 0,
      forward: 0,
      hp: Math.round(st.hp),
      max: Math.round(st.hp),
      energy: st.boost,
      mag: st.mag,
      gauge: this.training ? 100 : 22,
      act: null,
      down: null,
      guard: false,
      guardTime: 0,
      heat: 0,
      chain: 0,
      shots: 0,
      hit: 0,
      dealt: 0,
      weaponDamage: Object.create(null),
      received: 0,
      kills: 0,
      deaths: 0,
      deflects: 0,
      defense: { guards: 0, parries: 0, blocks: 0, dodges: 0, saved: 0 },
      highCombo: 0,
      attackNum: 0,
      gunSide: -1,
      ddir: V(),
      burst: false,
      bot: newBrain(this.rand)
    };
    for (const k of timers) a[k] = 0;
    clearLinks(a);
    if (this.fleet) {
      a.p.y = a.alt = 32;
      a.airborne = true;
    }
    if (id === HINU) resetArray(a);
    if (a.st.sf) freedom.resetFreedom(a);
    if (st.pt30) a.cutGauge = a.gauge;
    if (a.st.zeta) resetZeta(a);
    if (a.st.sword || a.st.unicorn || a.st.dragon) a.rail = a.headGun = a.gatling = 0;
    resetSprint(a);
    resetAwakening(a, this.training);
    restore(a);
    if (st.office) a.desk = newDesk();
    if (this.cfg.kits) equip(a, this.cfg.kits[this.actors.length]);
    initMotion(a);
    this.actors.push(a);
    if (!isPlayer) this.bots.push(a);
    return a;
  }
  emit(type, data = {}) {
    if (this.fleet && type === 'beam') this.fleet.sweep(this, data.a, data.from, data.to, data.width * 1.5);
    this.events.push({ type, ...data });
  }
  drain() {
    return this.events.splice(0);
  }
  schedule(delay, fn) {
    this.scheduled.push({ when: this.t + delay, fn });
  }
  living(team) {
    return this.actors.filter((a) => a.team === team && active(a));
  }
  opponents(a) {
    return this.actors.filter((q) => q.team !== a.team && active(q));
  }
  areaTargets(a, pos, radius, center) {
    return targeting.areaTargets(this, a, pos, radius, center);
  }
  findTarget(a, cycle) {
    return targeting.findTarget(this, a, cycle);
  }
  targetInput(a, cmd) {
    if (a.isPlayer && cmd.lock) this.findTarget(a, true);
    if (cmd.part && this.raid && !cmd.lock) this.findTarget(a, true);
    else if (cmd.part && !a.target?.port) cycleSight(a);
  }
  coverHit(from, to, r) {
    return targeting.coverHit(this, from, to, r);
  }
  line(a, b) {
    return targeting.line(this, a, b);
  }
  collide(from, to, team, r, pass) {
    return targeting.collide(this, from, to, team, r, pass);
  }
  step(dt, input = {}, pilots = null) {
    if (this.result) return;
    if (this.cd > 0) {
      this.fleet?.step(this, dt);
      this.cd = Math.max(0, this.cd - (input.skip ? 4 : dt));
      if (!this.cd) this.emit('start');
      return;
    }
    if (this.halt > 0) {
      this.halt -= dt;
      return;
    }
    this.t += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) {
      this.combo = 0;
      this.comboDmg = 0;
      this.comboTarget = null;
    }
    if (input.dummy && this.training) {
      this.dummy = this.cfg.recoveryDrill
        ? this.dummy
          ? 0
          : 3
        : this.cfg.clashDrill
          ? (this.dummy + 1) % 5
          : (this.dummy + 1) % 3;
      this.emit('dummy', { mode: this.dummy });
    }
    for (let i = this.scheduled.length - 1; i >= 0; i--)
      if (this.scheduled[i].when <= this.t) {
        const job = this.scheduled.splice(i, 1)[0];
        job.fn();
      }
    for (const a of this.actors) if (!a.dead) beginStep(a);
    advanceBeams(this, dt);
    this.rayFrame = [];
    bladeClashes(this, dt);
    const planned = this.readCommands ? planCommands(this, dt, input, pilots) : null;
    for (const a of planned?.actors ?? this.actors) {
      if (a.dead) {
        if (a.respawn > 0 && (a.respawn -= dt) <= 0) this.respawn(a);
        continue;
      }
      let cmd = pilotInput(this, a, input, pilots);
      if (!cmd && this.training && this.dummy === 4 && !this.watching) {
        // Mirror the opener, then let the player practise a counter or disengage.
        cmd = a.bladeBind || a.bindTime ? {} : { ...input };
      }
      if (a.hitStop > 0) {
        // Apply all fleet aim commands in order during the contact pause.
        // A buffered ship order must not undo a later return lock.
        if (this.armada && cmd && (cmd.lock || cmd.order || cmd.part || cmd.home)) {
          if (!supporting(a)) this.targetInput(a, cmd);
          cmd = { ...cmd, lock: false, order: false, part: false, home: false };
        }
        // Freeze in deck coordinates. The support keeps moving even while
        // a blade and its target share a contact pause.
        if (a.deck >= 0) {
          const u = this.fleet.ships[a.deck];
          a.motion.support.copy(u.v);
          a.p.addScaledVector(u.v, dt);
          if (a.latch >= 1) a.ground = a.p.y;
        }
        // The 180 ms launch commitment includes the contact frames.
        a.techDelay = Math.max(0, a.techDelay - dt);
        a.hitStop = a.hitStop <= dt + 1e-8 ? 0 : a.hitStop - dt;
        if (cmd) bufferContact(a, cmd);
        continue;
      }
      if (!active(a.target)) this.findTarget(a);
      cmd = planned?.orders.get(a) ?? cmd ?? this.brain(a, dt);
      if (a.contactInput) {
        cmd = { ...cmd, ...a.contactInput };
        a.contactInput = null;
      }
      if ((cmd.lock || cmd.part || cmd.order || cmd.home) && !supporting(a)) this.targetInput(a, cmd);
      if (a.rack) tickRack(this, a, cmd, dt);
      if (!a.dead) this.updateActor(a, cmd, dt);
    }
    if (this.swordImpacts?.length) {
      for (const hit of this.swordImpacts)
        this.damage(hit.a, hit.b, hit.power, 'ult', hit.pos, true, hit.dir, true, true);
      this.swordImpacts.length = 0;
    }
    settleBeams(this);
    this.separate();
    this.fleet?.step(this, dt);
    for (const a of this.actors)
      if (!a.dead) {
        // Solve the shoulder after movement and pair separation, on the same
        // transform that the renderer and network snapshot will use.
        const h = a.act;
        if (h?.kind === 'bazooka' && !a.hitStop) stepLauncher(this, a, active(h.target) && canAim(a, h.target));
        resolveMotion(a, dt);
      }
    for (const a of this.actors)
      if (a.nodes) updateArray(this, a, dt);
      else if (a.pods) freedom.pods(this, a, dt);
    this.updateZones(dt);
    this.updateDrones(dt);
    this.updateShots(dt);
    this.checkResult(dt);
    if (this.cfg.ratings && !this.cfg.online && !this.training) for (const a of this.actors) syncPose(a);
  }
  // Choose a clear route away from the actual attacker. Scan once at ignition.
  // The normal physics step still sweeps the hull against cover and other units.
  retreatDirection(a, threat, side) {
    return mobility.retreatDirection(this, a, threat, side);
  }
  startRetreat(a, threat, side, emergency) {
    return mobility.startRetreat(this, a, threat, side, emergency);
  }
  airTech(a) {
    return mobility.airTech(this, a);
  }
  updateActor(a, c, dt) {
    return pilot.updateActor(this, a, c, dt);
  }
  constrain(a, prev) {
    return mobility.constrain(this, a, prev);
  }
  separate() {
    return mobility.separate(this);
  }
  muzzle(a, side) {
    return targeting.muzzle(this, a, side);
  }
  spread(a, b) {
    return targeting.spread(this, a, b);
  }
  aimAt(a, b, from, vel, lead) {
    return targeting.aimAt(this, a, b, from, vel, lead);
  }
  aimPoint(a, b, from, vel, lead, reach, spread) {
    return targeting.aimPoint(this, a, b, from, vel, lead, reach, spread);
  }
  // One reward per boost, including a shotgun volley. Test both the moving
  // hull and the vacated capsule so a clean sidestep also earns the refund.
  evade(a, attacker) {
    return targeting.evade(this, a, attacker);
  }
  incoming(a) {
    return targeting.incoming(this, a);
  }
  shoot(a, b, d, st) {
    return weapons.shoot(this, a, b, d, st);
  }
  blast(a, pos, dmg, radius, kind, contact) {
    return projectiles.blast(this, a, pos, dmg, radius, kind, contact);
  }
  updateZones(dt) {
    return projectiles.updateZones(this, dt);
  }
  slash(a, b, d, c, queued, follow) {
    return weapons.slash(this, a, b, d, c, queued, follow);
  }
  useSub(a, b) {
    return weapons.useSub(this, a, b);
  }
  launchDrones(a, b, big) {
    return weapons.launchDrones(this, a, b, big);
  }
  useEx(a, b, d) {
    return weapons.useEx(this, a, b, d);
  }
  orbitStep(a, dt) {
    return actions.orbitStep(this, a, dt);
  }
  updateAction(a, b, h, dt, c) {
    return actions.updateAction(this, a, b, h, dt, c);
  }
  supportStep(a, h) {
    return actions.supportStep(this, a, h);
  }

  cast(a, from, end, dmg, type, width, duration, finish, socket) {
    return weapons.cast(this, a, from, end, dmg, type, width, duration, finish, socket);
  }
  updateDrones(dt) {
    return projectiles.updateDrones(this, dt);
  }
  updateShots(dt) {
    return projectiles.updateShots(this, dt);
  }
  damageCover(c, dmg, pos, a) {
    return damage.damageCover(this, c, dmg, pos, a);
  }
  damage(a, b, value, kind, pos, finish, incoming, guaranteed, skinContact, emitter) {
    return damage.damage(this, a, b, value, kind, pos, finish, incoming, guaranteed, skinContact, emitter);
  }
  brain(a, dt) {
    return opponents.brain(this, a, dt);
  }
  respawn(a) {
    return round.respawn(this, a);
  }
  teamScore(team) {
    return round.teamScore(this, team);
  }
  checkWatchResult() {
    return round.checkWatchResult(this);
  }
  checkResult() {
    return round.checkResult(this);
  }
  resultStats(win) {
    return round.resultStats(this, win);
  }
}
