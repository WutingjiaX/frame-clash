import { ARMADA, RAID, RELAY, SQUAD, VERSUS, difficulties } from './content/modes.js';
import { defaultLineup, formation, soloSeats } from './formation.js';

export const PERFECT = 3;
export const pilotLevels = [...difficulties, '完美'];
export const validLevel = n => Number.isInteger(n) && n >= 0 && n <= PERFECT;
export const levelFields = Object.keys(defaultLineup).map(k => 'ai_' + k);
export const levelFor = (c, key) => validLevel(c['ai_' + key]) ? c['ai_' + key] : Math.min(2, c.diff ?? 1);
export const cpuDamage = level => [0.56, 0.81, 1.01, 1.01][level];
export const skillRank = (sim, a) => Math.min(2, a.aiLevel ?? sim.combatRank);
export const reaction = (sim, a) => [0.224, 0.137, 0.089, 0.033][a.aiLevel ?? sim.combatRank];

// Store overrides by seat, never by model ID or the current camera subject.
export function pilotSettings(c, keys = Object.keys(defaultLineup)) {
  const out = {};
  for (const key of keys) {
    const k = 'ai_' + key;
    if (validLevel(c[k])) out[k] = c[k];
  }
  return out;
}
export function localSeats(c) {
  return formation(c).filter(s => s.key !== 'slot');
}
export function levelSummary(c) {
  const levels = new Set(localSeats(c).map(s => levelFor(c, s.key)));
  if (c.mode === RAID) levels.add(c.bossRank ?? c.diff);
  return levels.size > 1 ? '混合难度' : pilotLevels[levels.values().next().value ?? c.diff];
}
// Only opponents count towards the difficulty bonus. Raid rewards use boss difficulty.
export function rewardLevel(c) {
  if (c.mission || ![VERSUS, SQUAD, ARMADA, RELAY].includes(c.mode)) return c.diff;
  const enemies = formation(c).filter(s => s.team === 1);
  return Math.floor(enemies.reduce((n, s) => n + levelFor(c, s.key), 0) / enemies.length);
}

export function assignLevels(sim) {
  const c = sim.cfg;
  if (sim.mission) return;
  const keys = c.watch === 'ffa' ? soloSeats(c) :
    c.watch === '2v2' ? ['slot','ally','enemy','other'] : formation(c).map(s => s.key);
  for (const [i, a] of sim.actors.entries()) {
    if (a.isPlayer) continue;
    a.aiLevel = c.online ? (c.cpuRanks?.[i - c.seats] ?? sim.combatRank) : levelFor(c, keys[i]);
  }
}
