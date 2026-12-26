import { ARMADA, RAID, SQUAD, VERSUS } from './content/modes.js';

// The lobby, simulation, room snapshots and pilot verifier use the same seat order.
// Alternate teams until one fills up. The first four keys match legacy 2v2 games.
export const sides = [
  ['slot', 'ally', 'blue3', 'blue4'],
  ['enemy', 'other', 'red3', 'red4']
];
export const extraUnits = { blue3: 3, blue4: 5, red3: 4, red4: 6 };
export const defaultLineup = { ...extraUnits, slot: 0, enemy: 1, ally: 2, other: 0 };
export const teamLimit = sides[0].length;
export const validCount = (n) => Number.isInteger(n) && n >= 1 && n <= teamLimit;
export const formatSize = ({ blue, red }) => blue + 'v' + red;
export function sizes(c) {
  if (c.mode === RAID) return { blue: validCount(c.blue) ? c.blue : 1, red: 0 };
  const squad = c.mode === SQUAD || c.mode === ARMADA;
  const size = (k) => (squad ? (c.mode === SQUAD && validCount(c[k]) ? c[k] : 2) : 1);
  return { blue: size('blue'), red: size('red') };
}
export function formation(c) {
  const { blue, red } = sizes(c),
    out = [];
  for (let i = 0; i < Math.max(blue, red); i++)
    for (const team of [0, 1]) {
      if (i < (team ? red : blue))
        out.push({ key: sides[team][i], team, index: i, badge: (team ? 'B' : 'A') + (i + 1) });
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
export function fleetPilots(cfg) {
  const { slot, enemy, ally, other } = { ...defaultLineup, ...cfg };
  const pilots = [slot, enemy, ally, other];
  if (cfg.online && cfg.seats === 4) pilots.push(2, 6);
  return pilots.map((id, i) => id ?? (i % 2 ? 6 : 0));
}
export function roomConfig(room, ids) {
  return {
    online: true,
    seats: room.members.length,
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
