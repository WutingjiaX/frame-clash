import { ARMADA, RAID, SQUAD, VERSUS } from './content/modes.js';

// The lobby, simulation, room snapshots and pilot verifier use the same seat order.
// Alternate teams until one fills up. The first four keys match legacy 2v2 games.
export const sides = [
  ['slot', 'ally', 'blue3', 'blue4'],
  ['enemy', 'other', 'red3', 'red4']
];
const fleetSides = [
  [...sides[0], 'blue5', 'blue6', 'blue7', 'blue8'],
  [...sides[1], 'red5', 'red6', 'red7', 'red8']
];
export const extraUnits = {
  blue3: 3, blue4: 5, blue5: 8, blue6: 9, blue7: 6, blue8: 10,
  red3: 4, red4: 6, red5: 9, red6: 8, red7: 3, red8: 2
};
export const defaultLineup = { ...extraUnits, slot: 0, enemy: 1, ally: 2, other: 0 };
export const teamLimit = sides[0].length;
export const fleetLimit = fleetSides[0].length;
export const validCount = (n) => Number.isInteger(n) && n >= 1 && n <= teamLimit;
export const validFleetCount = (n) => Number.isInteger(n) && n >= 1 && n <= fleetLimit;
export const formatSize = ({ blue, red }) => blue + 'v' + red;
// The two lineup editors have independent capacities. Restore the last
// selection when switching tabs, including after a reload.
export function switchTeamSizes(c, nextMode) {
  if ((c.mode === ARMADA) === (nextMode === ARMADA)) return;
  const fleet = nextMode === ARMADA;
  const valid = fleet ? validFleetCount : validCount;
  for (const side of ['blue', 'red']) {
    const saved = 'alternate_' + side;
    const next = valid(c[saved]) ? c[saved] : fleet ? 2 : 1;
    c[saved] = c[side];
    c[side] = next;
  }
}
export function sizes(c) {
  if (c.mode === RAID) return { blue: validCount(c.blue) ? c.blue : 1, red: 0 };
  const valid = c.mode === ARMADA ? validFleetCount : validCount;
  const size = (k) => (c.mode === SQUAD || c.mode === ARMADA ? (valid(c[k]) ? c[k] : 2) : 1);
  return { blue: size('blue'), red: size('red') };
}
export function formation(c) {
  const keys = c.mode === ARMADA ? fleetSides : sides;
  const { blue, red } = sizes(c),
    out = [];
  for (let i = 0; i < Math.max(blue, red); i++)
    for (const team of [0, 1]) {
      if (i < (team ? red : blue))
        out.push({ key: keys[team][i], team, index: i, badge: (team ? 'B' : 'A') + (i + 1) });
    }
  return out;
}
export function squadData(c) {
  const { blue, red } = sizes(c);
  return {
    blue,
    red,
    ...Object.fromEntries(
      formation(c)
        .filter((s) => s.index >= 2)
        .map(({ key }) => [key, c[key]])
    )
  };
}
// Seats and active combatants differ in a two-player fleet battle.
const seating = (room) => (room.raid ? RAID : room.capacity === 2 ? VERSUS : SQUAD);
export const roomLayout = (room) => formation({ ...room, mode: seating(room) });
export function fleetLineup(cfg) {
  const n = cfg.online ? (cfg.seats || 2) / 2 : null;
  const slots = formation({ ...cfg, mode: ARMADA, ...(n ? { blue: n, red: n } : {}) });
  const pilots = slots.map(({ key, team, index }) => ({ id: cfg[key] ?? defaultLineup[key], team, index }));
  // Each online team has one wingman after the human seats. Preserve
  // the original 1v1 and 2v2 loadouts and network key order.
  if (n) {
    pilots.push({ team: 0, index: n, id: n === 1 ? cfg.ally ?? defaultLineup.ally : 2 });
    pilots.push({ team: 1, index: n, id: n === 1 ? cfg.other ?? defaultLineup.other : 6 });
  }
  return pilots;
}
export function fleetPilots(cfg) {
  return fleetLineup(cfg).map((pilot) => pilot.id);
}
export function roomConfig(room, ids) {
  return {
    online: true,
    seats: room.members.length,
    ...(room.cpuRanks?.length ? {cpuRanks: room.raid ? room.cpuRanks.slice(room.members.length - 1) : room.cpuRanks} : {}),
    boss: room.boss,
    mode: room.armada ? ARMADA : seating(room),
    map: room.map,
    blue: room.blue,
    red: room.red,
    ...roomUnits(room, ids)
  };
}
export function roomUnits(room, ids) {
  return Object.fromEntries(
    roomLayout(room).map(({ key }, i) => [key, ids[i] ?? (room.raid ? [0, 3, 6, 2][i] : undefined)])
  );
}
