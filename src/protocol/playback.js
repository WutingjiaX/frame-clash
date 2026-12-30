import { unpack } from './snapshot.js';
import { clamp, lerp, angleLerp } from '../common.js';
import { returnTime } from '../shoulderLauncher.js';
import { contactPhase } from '../melee.js';

export function applyFrame(sim, packet, selfKey, first) {
  const state = packet.state,
    actors = sim.actors,
    team = state.actors[selfKey - 1].team;
  if (sim.raid) actors.ports = sim.parts;
  if (sim.armada) {
    actors.ports = sim.fleet.ports;
    actors.fleetUnits = sim.fleet.units;
  }
  for (const [index, fields] of state.actors.entries()) {
    const actor = actors[index],
      old = actor.p,
      oldYaw = actor.yaw,
      wasDead = actor.dead;
    const oldAction = actor.act,
      number = actor.attackNum,
      previous = actor.motion;
    Object.assign(actor, unpack(fields, actors));
    actor.team = fields.team ^ team;
    actor.isPlayer = actor.key === selfKey;
    actor.netPos = actor.p;
    actor.netYaw = actor.yaw;
    // Only the rendered pose trails packets. Never defer input, invulnerability
    // or the authoritative release tick, including on a mid-roll reconnect.
    const h = actor.act;
    if (h?.kind === 'slash' || h?.kind === 'thrust') {
      const same =
        !first && !wasDead && number === actor.attackNum && h.kind === oldAction?.kind && h.step === oldAction.step;
      // An impact packet owns the contact pose. Never blend through a freeze.
      h.poseT = same && !actor.hitStop ? Math.max(h.t - 0.05, Math.min(h.t, oldAction.poseT ?? oldAction.t)) : h.t;
    }
    if (h?.kind === 'bazooka') {
      // Draw up to one packet ahead. A delayed packet may finish the
      // mechanical travel, but only the server can produce a round or kick.
      const prev = oldAction?.kind === 'bazooka' ? (oldAction.poseT ?? oldAction.t) : 0;
      h.poseT = first || actor.hitStop || wasDead ? h.t : Math.max(prev, h.t - 0.033);
    }
    if (actor.nodes) {
      const left = actor.rocketTime;
      actor.poseRocket =
        !left || first || actor.hitStop || wasDead
          ? left
          : clamp(actor.poseRocket || returnTime, Math.max(0, left - 0.033), Math.min(returnTime, left + 0.05));
    }
    if (!actor.down) actor.poseFall = null;
    else if (first || actor.poseFall == null || actor.poseFall < actor.fall || actor.poseFall - actor.fall > 0.135)
      actor.poseFall = actor.fall;
    actor.travel = null;
    if (!first && !wasDead && !actor.dead && !actor.hitStop && old.distanceTo(actor.p) < 18) {
      if (previous && fields.motion) {
        const span = clamp(state.t - sim.t, 0.024, 0.066);
        const delta = actor.p.clone().sub(old),
          d2 = delta.lengthSq();
        // Hermite interpolation of *distance* along a packet segment. Clamp
        // the slopes so braking cannot overshoot a wall or a contact frame.
        const slope = (m) => (d2 < 1e-8 ? 0 : clamp((m.velocity.dot(delta) * span) / d2, 0, 1.5));
        actor.travel = {
          span,
          time: 0,
          from: old.clone(),
          yaw: oldYaw,
          v0: slope(previous),
          v1: slope(actor.motion),
          before: previous,
          after: actor.motion
        };
        actor.motion = {
          ...previous,
          velocity: previous.velocity.clone(),
          thrust: previous.thrust.clone(),
          tilt: previous.tilt.clone(),
          support: previous.support.clone()
        };
      }
      actor.p = old;
      actor.yaw = oldYaw;
    } else actor.p = actor.p.clone();
  }
  sim.player = actors[selfKey - 1];
  if (packet.myWeapons) sim.player.weaponDamage = packet.myWeapons;
  sim.reserves = team ? [...state.reserves].reverse() : state.reserves;
  for (const key of ['t', 'timeLeft', 'cd', 'halt']) sim[key] = state[key];
  if (sim.raid) {
    const { origin, heading, feet } = sim;
    sim.readRaid(unpack(state.raid, actors));
    sim.raidTravel = null;
    if (!first && !sim.halt && !packet.result && origin.distanceTo(sim.origin) < 3) {
      // Interpolate the body and both foot anchors as a unit. Warnings
      // and damage stay on the latest authoritative frame.
      sim.raidTravel = { origin: sim.origin, heading: sim.heading, feet: sim.feet, left: 0.05 };
      Object.assign(sim, { origin, heading, feet });
      sim.place();
    }
  }
  for (const key of ['shots', 'drones', 'zones']) sim[key] = unpack(state[key], actors);
  state.cover.forEach((alive, index) => {
    sim.cover[index].alive = alive;
  });
  if (sim.fleet) {
    sim.fleet.receive(state.fleet, team, actors);
    sim.fleet.tally = sim.player.escortKills || 0;
    if (sim.armada)
      for (const u of sim.fleet.ships) u.open = actors.some((a) => a.deck === u.index && a.latch >= 1 && !a.dead);
  }
  sim.combo = sim.player.comboHits || 0;
  sim.comboTimer = (sim.player.comboUntil || 0) - sim.t;
  sim.comboDmg = sim.player.comboDamage || 0;
  sim.result = packet.result;
  return unpack(packet.events, actors);
}
export function smoothFrame(sim, dt) {
  if (sim.fleet && !sim.halt) sim.fleet.interpolate(dt);
  const raid = sim.raidTravel;
  if (raid) {
    const u = Math.min(1, dt / raid.left);
    sim.origin.lerp(raid.origin, u);
    sim.heading = angleLerp(sim.heading, raid.heading, u);
    for (const [i, foot] of sim.feet.entries()) {
      foot.p.lerp(raid.feet[i].p, u);
      foot.yaw = angleLerp(foot.yaw, raid.feet[i].yaw, u);
    }
    sim.place();
    raid.left -= dt;
    if (u === 1) sim.raidTravel = null;
  }
  const weight = 1 - Math.exp(-dt * 38);
  for (const actor of sim.actors)
    if (actor.netPos) {
      const travel = actor.travel;
      if (travel) {
        const { from, yaw, before, after, v0, v1, span } = travel;
        const t = Math.min(1, (travel.time += dt) / span),
          u = 1 - t;
        const k = t * t * (3 - 2 * t) + t * u * (u * v0 - t * v1);
        actor.p.lerpVectors(from, actor.netPos, k);
        actor.yaw = angleLerp(yaw, actor.netYaw, t);
        for (const name of ['velocity', 'support', 'tilt', 'thrust'])
          actor.motion[name].lerpVectors(before[name], after[name], t);
        for (const name of ['compression', 'braking']) actor.motion[name] = lerp(before[name], after[name], t);
        if (t === 1) {
          actor.travel = null;
          actor.motion = after;
        }
      } else {
        actor.p.lerp(actor.netPos, weight);
        actor.yaw = angleLerp(actor.yaw, actor.netYaw, weight);
      }
      const h = actor.act;
      if (h?.poseT != null && !h.chaseLeft && !actor.hitStop && !sim.halt) {
        // Advance at most one 50 ms packet. Don't swing through the opponent
        // until the server has decided whether the attack connected.
        const contact = h.kind === 'bazooka' ? h.len : h.len * contactPhase(h);
        h.poseT = Math.min(h.len, h.t + 0.05, h.t < contact ? contact : Infinity, h.poseT + dt);
      }
      if (actor.poseRocket > 0 && !actor.hitStop && !sim.halt) {
        actor.poseRocket = Math.max(0, actor.rocketTime - 0.05, actor.poseRocket - dt);
      }
      if (actor.down) actor.poseFall = Math.max(actor.fall, actor.poseFall - dt * 1.08);
    }
}
