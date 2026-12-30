import { ARMADA, RAID, RELAY, SQUAD, TRAINING, VERSUS } from './content/modes.js';

// The lobby, simulation, room snapshots and pilot verifier use the same seat order.
// Alternate teams until one fills up. The first four keys match legacy 2v2 games.
export const teamLimit = 8;
export const counts = Array.from({ length: teamLimit }, (_, i) => i + 1);
export const sides = ['blue', 'red'].map((side, team) => [
  ...(team ? ['enemy', 'other'] : ['slot', 'ally']),
  ...counts.slice(2).map(n => side + n)
]);
const soloKeys = sides[0].flatMap((key, i) => [key, sides[1][i]]);
export const validCount = n => Number.isInteger(n) && n >= 1 && n <= teamLimit;
export const validSolo = n => validCount(n) && n >= 2;
export const soloSeats = c => soloKeys.slice(0, validSolo(c?.solo) ? c.solo : 4);
export const soloBadge = i => String.fromCharCode(65 + i);
const escortCount = players => players < teamLimit ? 2 : 0;
export const roomBots = ({ armada, raid, blue }) => armada ? escortCount(blue) : raid ? blue - 1 : 0;
export const extraUnits = {
  blue3: 3, blue4: 5, blue5: 8, blue6: 9, blue7: 6, blue8: 10,
  red3: 4, red4: 6, red5: 9, red6: 8, red7: 3, red8: 2
};
export const defaultLineup = { ...extraUnits, slot: 0, enemy: 1, ally: 2, other: 0 };
// Clear of solid cover on all three ground maps. Mirror both axes for red.
const arenaPads = [[0,-42],[-22,-27],[43,-41],[-46,-42],[10,-60],[-24,-68],[34,-75],[-64,-48]];
export const arenaPad = i => arenaPads[i];
// Radius and starting bearing keep the regular polygons clear of all maps.
// Preserve the existing four-way starting order for saved exhibitions.
const soloRings = { 5: [71,12], 7: [99,36.5], 8: [89,18.5] };
export function soloPads(n) {
  if (n === 4) return [[-33,-33],[33,-33],[33,33],[-33,33]];
  const [radius, bearing] = soloRings[n] ?? [60,0];
  return Array.from({ length: n }, (_, i) => {
    const angle = (bearing / 180 + 2 * i / n) * Math.PI;
    return [Math.round(radius * Math.sin(angle)), -Math.round(radius * Math.cos(angle))];
  });
}
export const formatSize = ({ blue, red }) => blue + 'v' + red;
// Keep separate fleet and arena preferences. Restore the last
// selection when switching tabs, including after a reload.
export function switchTeamSizes(c, nextMode) {
  if ((c.mode === ARMADA) === (nextMode === ARMADA)) return;
  const fleet = nextMode === ARMADA;
  for (const side of ['blue', 'red']) {
    const saved = 'alternate_' + side;
    const next = validCount(c[saved]) ? c[saved] : fleet ? 2 : 1;
    c[saved] = c[side];
    c[side] = next;
  }
}
export function sizes(c) {
  if (c.mode === RELAY) return { blue: 1, red: 3 };
  if (c.mode === RAID) return { blue: validCount(c.blue) ? c.blue : 1, red: 0 };
  const training = c.mode === TRAINING && c.drill == null && !c.recoveryDrill && !c.clashDrill && !c.beamDrill && !c.driveTest && c.meleeDrill == null;
  const team = c.mode === SQUAD || c.mode === ARMADA;
  const size = key => (training || team) && validCount(c[key]) ? c[key] : team ? 2 : 1;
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
export function fleetLineup(cfg) {
  const n = cfg.online ? (cfg.seats || 2) / 2 : null;
  const slots = formation({ ...cfg, mode: ARMADA, ...(n ? { blue: n, red: n } : {}) });
  const pilots = slots.map(({ key, team, index }) => ({ id: cfg[key] ?? defaultLineup[key], team, index }));
  // Each online team has one wingman after the human seats. Preserve
  // the original 1v1 and 2v2 loadouts and network key order.
  if (n && escortCount(n)) {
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
    roomLayout(room).map(({ key }, i) => [key, ids[i] ?? (room.raid ? ([0, 3, 6, 2][i] ?? defaultLineup[key]) : undefined)])
  );
}
