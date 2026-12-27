// Match campaign state, not localized HUD text. Numeric steps belong to Director.
// In the first two operations stages have stable names and can branch or repeat.
const stages = {
  gate: 'joint', egress: 'exit',
  intercept: 'pursuit', heat: 'entry', descent: 'cool', cloud: 'over', recover: 'recover',
  air: 'contact', armor: 'tank', breakout: 'blockade',
  ambush: 'rescue', pursuit: 'protect', landing: 'land',
  lineup: 'formation', rush: 'hurry', break: 'focus',
  trace: 'track', offense: 'contact', interdict: 'rocket', clear: 'clear'
};

// Alarms repeat independently of objective changes. Use the short warning
// window and cooldown, even when the recording is shared with a mission order.
const alarms = {
  assetLock: 'target', transportLost: 'help', bombing: 'hurry', heatSource: 'enemyUlt', overheat: 'cool'
};

const operations = {
  canopy: ['contact', 'reinforce', 'protect'],
  sonar: ['sonar', 'sonar', 'now'],
  lifeline: ['contact', 'hurry', 'breakout'],
  vanguard: ['contact', 'support', 'focus'],
  sunpoint: ['target', 'hurry', 'focus'],
  ironwall: ['guns', 'close', 'core'],
  sparks: ['contact', 'target', 'focus'],
  breach: ['guns', 'enemyUlt', 'focus'],
  escape: ['pursuit', 'support', 'escape'],
  trail: ['track', 'breakout', 'blockade'],
  nightmare: ['hurry', 'enemyUlt', 'protect'],
  tempest: ['target', 'support', 'blockade'],
  dakar: ['target', 'protect', 'reinforce'],
  maelstrom: ['group', 'hurry', 'focus'],
  crossfire: ['contact', 'target', 'protect'],
  dublin: ['protect', 'now', 'escape'],
  moussa: ['target', 'blockade', 'support'],
  farewell: ['contact', 'target', 'focus'],
  fifth: ['pursuit', 'track', 'escape'],
  detonation: ['guns', 'hurry', 'escape'],
  miracle: ['contact', 'hurry', 'now'],
  industrial: ['contact', 'hurry', 'breakout'],
  torrington: ['contact', 'target', 'focus'],
  rainbow: ['target', 'blockade', 'enemyUlt']
};

export function objective(sim) {
  return sim.story ? operations[sim.mission.id]?.[sim.story.stage] : stages[sim.stage];
}

export function opening(sim, variation) {
  if (sim.mission) {
    const id = objective(sim) || 'launch';
    if (id === 'launch') return [id, 'copy'];
    if (id === 'group') return [id, 'cover'];
    if (id === 'contact') return [id, 'copyTwo'];
    if (id === 'protect' || id === 'rescue') return [id, 'support'];
    return [id, 'breakout'];
  }
  if (sim.training) return ['practice', 'signOn'];
  if (sim.raid) return ['raid', 'big'];
  if (sim.armada) return ['contact', 'copyTwo'];
  if (sim.actors.some(a => a !== sim.player && a.team === sim.player.team))
    return variation % 2 ? ['group', 'cover'] : ['contact', 'support'];
  return variation % 2 ? ['contact', 'copyTwo'] : ['launch', 'copy'];
}

// The sound clock runs at 1x, even if simulation time is stopped or accelerated.
export const routine = 1, combat = 2, order = 3, urgent = 4, critical = 5;

export function callFor(e, sim, variation) {
  const p = sim.player, { a, b } = e;
  if (sim.mission) {
    if (e.type === 'objective') {
      const id = objective(sim);
      if (id) return [id, order];
    }
    if (e.type === 'comms' && e.urgent && alarms[e.alarm]) return [alarms[e.alarm], urgent];
    if (e.type === 'resolved') return ['clear', combat];
  }
  if (sim.raid) {
    if (e.type === 'bossStrike') return ['raidStrike', critical];
    if (e.type === 'systemDown' && e.raidPart)
      return [variation % 2 ? 'raidFire' : 'raidPart', order];
  }
  if (sim.armada) {
    const ship = sim.fleet.ships[e.ship];
    if (ship && e.type === 'flagExposed') return [ship.team === p.team ? 'shieldFlag' : 'exposed', critical];
    if (ship && !ship.flag && e.type === 'sunk') return [ship.team === p.team ? 'lostShip' : 'enemySunk', combat];
    if (a === p && e.type === 'order') return ['raidFire', combat];
    if (a === p && e.type === 'boarding') return ['board', order];
    if (a === p && e.type === 'shipRefit') return ['resupply', combat];
  }
  if (p.dead) return;
  switch (e.type) {
    case 'damage':
    case 'storyHit':
      if (b === p || (e.type === 'storyHit' && a === p)) {
        if (p.hp > 0 && p.hp <= p.max * .27) return [variation % 2 ? 'armor' : 'hull', urgent];
      }
      break;
    case 'fracture':
      if (b === p) return ['broken', combat];
      break;
    case 'clash':
    case 'beamClash':
      if ((a === p || b === p) && !e.repeat && !e.instant)
        return [e.type === 'clash' ? 'clashTwo' : 'clash', combat];
      break;
    case 'awaken':
    case 'ult':
      if (a === p) return [e.type === 'ult' ? 'ultimate' : 'burst', combat];
      if (a?.team !== p.team && (p.target === a || a?.target === p))
        return [e.type === 'ult' ? 'enemyUlt' : 'power', combat];
      break;
    case 'intercept':
      if (a === p && e.psycho) return ['guard', routine];
      break;
    case 'parry':
      if (b === p) return ['parry', routine];
      break;
    case 'evade':
      if (a === p) return ['evade', routine];
      break;
    case 'respawn':
      if (a === p && !sim.training) return ['again', combat];
      break;
    case 'kill':
      if (sim.training || !b || b.breed || b === p) break;
      if (b.team === p.team) return ['help', combat];
      if (a !== p) {
        if (a?.team === p.team && b.target === p) return ['assist', routine];
        break;
      }
      if (sim.armada && sim.fleet.guards(sim.fleet.flag(1 - p.team))) return ['armada', combat];
      if (!sim.mission && !sim.armada && !sim.raid && !e.respawn &&
          !sim.reserves?.some(Boolean) && sim.actors.filter(x => !x.dead && x.team !== p.team).length === 1)
        return ['duel', combat];
      return [variation % 2 ? 'gotOne' : 'down', routine];
  }
}

// The HUD's final half-second alert is too late for a spoken warning.
// Use a fresh homing lock or a real attack from behind, not enemy proximity alone.
export function threat(sim) {
  const p = sim.player;
  if (p.dead || p.inv || p.fall || sim.wide) return;
  for (const s of sim.shots) {
    if (s.b !== p || s.a?.team === p.team || s.age > .42) continue;
    if (s.type === 'missile' && s.track) return 'missile';
  }
  for (const a of sim.actors) {
    if (a.dead || a.team === p.team || !a.act || (a.act.target || a.target) !== p || a.act.connected || a.act.tick) continue;
    if (a.act.kind !== 'slash' && a.act.kind !== 'thrust' && a.act.kind !== 'cannon') continue;
    const dx = a.p.x - p.p.x, dz = a.p.z - p.p.z, distance = Math.hypot(dx, dz);
    if (distance < (a.act.kind === 'slash' ? (a.st?.reach || 16) + 6 : 38) && dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw) < -.64 * distance) return 'danger';
  }
}
