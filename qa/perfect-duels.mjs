// Run with Node 24. In mixed matches the opposing chassis rotates by
// arena, while both opponents keep their chassis when they switch ends.
import assert from 'node:assert/strict';
import { Battle } from '../src/battle.js';
import { arenas, units } from '../src/common.js';
import { PERFECT } from '../src/pilotLevels.js';
import { tickSeconds } from '../src/simulation/clock.js';

const mixed = process.argv.includes('--mixed');
const seed = Number(process.env.DUEL_SEED ?? (mixed ? 31450 : 591484));
assert.ok(Number.isSafeInteger(seed));

function fight(id, map, seat) {
  const opponent = mixed ? (id + 1 + map) % units.length : id;
  const game = new Battle(
    {
      watch: 'free',
      map,
      diff: 2,
      slot: seat ? opponent : id,
      enemy: seat ? id : opponent,
      ai_slot: seat ? 2 : PERFECT,
      ai_enemy: seat ? PERFECT : 2
    },
    seed + map
  );
  game.cd = 0;
  const pilot = game.actors[seat];
  let clean = true;
  for (let frame = 0; frame < 48000 && !game.result; frame++) {
    const before = pilot.hp;
    game.step(tickSeconds);
    game.drain();
    if (pilot.hp < before) clean = false;
  }
  assert.ok(game.result, 'duel did not finish');
  const win = game.result.winner === pilot.team;
  return { win, draw: !!game.result.draw, flawless: win && clean && pilot.received === 0, damage: pilot.received };
}

function metrics(rounds) {
  const count = (k) => rounds.filter((r) => r[k]).length;
  return {
    games: rounds.length,
    wins: count('win'),
    draws: count('draw'),
    flawless: count('flawless'),
    avgDamage: Math.round(rounds.reduce((sum, r) => sum + r.damage, 0) / rounds.length)
  };
}
const results = [];
console.log({ seed, mixed });
for (const [id, unit] of units.entries()) {
  const matches = arenas.flatMap((_, map) => [fight(id, map, 0), fight(id, map, 1)]);
  results.push(...matches);
  console.log(unit.name, metrics(matches));
}
console.log('Total', metrics(results));
