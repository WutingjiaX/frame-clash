// The server sends references by stable seat / hull id. Both ends must agree
// on vector precision and on what belongs only to a local controller.
import { V } from '../common.js';
const round = (value) => Math.round(value * 1000) / 1000;
const skip = new Set([
  'contactInput',
  'pressure',
  'weaponDamage',
  'bot',
  'planes',
  'st',
  'isPlayer',
  'meleeSource',
  'dodgeOrigin',
  'comboEnemy',
  'sprintX',
  'sprintZ',
  'dashHold'
]);
export function pack(value) {
  if (value == null || typeof value !== 'object') return typeof value === 'number' ? round(value) : value;
  if (value.st && value.port && value.shipId != null) return { $port: value.port };
  if (value.st && value.fighterId != null) return { $fighter: value.fighterId };
  if (value.st && value.key) return { $actor: value.key };
  if (value.isVector3) return { $v: [round(value.x), round(value.y), round(value.z)] };
  if (Array.isArray(value)) return value.map(pack);
  const record = {};
  for (const [key, field] of Object.entries(value)) if (!skip.has(key)) record[key] = pack(field);
  return record;
}
export function snapshot(sim) {
  return {
    t: sim.t,
    cd: sim.cd,
    halt: sim.halt,
    timeLeft: sim.timeLeft,
    reserves: [...sim.reserves],
    ...(sim.raid ? { raid: pack(sim.snapshot()) } : {}),
    ...(sim.fleet ? { fleet: sim.fleet.snapshot() } : {}),
    cover: sim.cover.map((c) => c.alive),
    actors: sim.actors.map((actor) => {
      const fields = {};
      for (const [key, value] of Object.entries(actor)) if (!skip.has(key)) fields[key] = pack(value);
      return fields;
    }),
    shots: pack(sim.shots),
    drones: pack(sim.drones),
    zones: pack(sim.zones)
  };
}

export function unpack(value, actors) {
  if (!value || typeof value !== 'object') return value;
  if (value.$v) return V(...value.$v);
  if (value.$port) return actors.ports[value.$port - 1];
  if (value.$fighter != null) return actors.fleetUnits[value.$fighter].gun;
  if (value.$actor) return actors[value.$actor - 1];
  if (Array.isArray(value)) return value.map((item) => unpack(item, actors));
  const record = {};
  for (const [key, item] of Object.entries(value)) record[key] = unpack(item, actors);
  return record;
}
