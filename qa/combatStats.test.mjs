import { weaponRows } from '../src/hud/weaponBoard.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/battle.js';
import { Relay } from '../src/relay.js';
import { CombatMeter, combatPanel } from '../src/hud/combatStats.js';
import { snapshot } from '../src/protocol/snapshot.js';
import { applyFrame } from '../src/protocol/playback.js';

function duel() {
  const s = new Battle({ slot: 0, enemy: 3 }, 54);
  s.cd = 0;
  const [a, b] = s.actors;
  return { s, a, b, fire: () => s.damage(a, b, 1000, 'bolt', b.p.clone()) };
}

test('ordinary guard tracks only actual prevented HP, including stacked mitigation and phase floors', () => {
  for (const [guard, brace, stop, loss, saved] of [
    [false, 0, 0, 710, 0],
    [true, 0, 0, 126, 584],
    [true, 1, 0, 77, 633],
    [true, 0, 200, 126, 74],
    [true, 0, 45, 45, 0]
  ]) {
    const { a, b, fire } = duel();
    Object.assign(b, { guard, guardTime: 1, brace, stopAt: stop ? b.hp - stop : 0 });
    fire();
    assert.equal(a.dealt, loss);
    assert.equal(b.received, loss);
    assert.equal(b.defense.saved, saved);
    assert.equal(b.defense.guards, Number(guard));
  }
});

test('parry, barrier and precise evade count separately without credit for invulnerability or phantom HP', () => {
  const { s, a, b, fire } = duel();
  b.guard = true;
  b.guardTime = 0.05;
  fire();
  b.guard = false;
  fire();
  b.inv = 0;
  b.field = 1;
  fire();
  b.field = 0;
  b.evadeWindow = b.dash = b.inv = 1;
  b.dodgeOrigin = { p: b.p.clone() };
  s.evade(b, a);
  s.evade(b, a);
  assert.deepEqual(b.defense, { guards: 0, parries: 1, blocks: 1, dodges: 1, saved: 0 });
  assert.equal(b.received, 0);
  assert.equal(a.dealt, 0);
});

test('rolling meter follows the viewed pilot, pauses, expires and resets without counting prior totals', () => {
  const { s, a, b, fire } = duel();
  const meter = new CombatMeter();
  meter.sample(s);
  s.t = 1;
  fire();
  assert.equal(meter.sample(s).out, 710);
  s.player = b;
  assert.equal(meter.sample(s).incoming, 710);
  s.t = 4;
  b.dealt = 300;
  assert.equal(meter.sample(s).out, 300);
  s.t = 6;
  assert.equal(meter.sample(s).incoming, 0);
  assert.equal(meter.sample(s).out, 300);
  s.t = 0;
  assert.equal(meter.sample(s).out, 0);
  s.player = a;
  assert.equal(meter.sample(s).out, 0);
  combatPanel({ app: { s: { combatPanel: false } } }, s, meter.sample(s), false);
});

test('network frame keeps defense totals for the second seat without copying HUD history', () => {
  const { s, b, fire } = duel();
  b.guard = true;
  b.guardTime = 0.5;
  fire();
  const client = duel().s;
  applyFrame(client, { state: snapshot(s), events: [] }, 2, true);
  assert.deepEqual(client.player.defense, b.defense);
  assert.equal(client.player.received, 126);
  assert.equal(client.player.defense.saved, 584);
});

test('a new relay wave preserves player totals but starts a fresh damage window', () => {
  const s = new Relay({ slot: 0 }, 501),
    m = new CombatMeter();
  s.choose('01');
  m.sample(s);
  s.player.dealt = 123;
  s.player.defense.saved = 91;
  assert.equal(m.sample(s).out, 123);
  s.enterWave(2);
  assert.equal(s.player.dealt, 123);
  assert.equal(s.player.defense.saved, 91);
  assert.equal(m.sample(s).out, 0);
});

test('weapon shares include sources outside the top five and add up across relay waves', () => {
  const s = new Relay({ slot: 3 }, 501);
  s.choose('01');
  const a = s.player,
    b = s.actors[1];
  assert.deepEqual(weaponRows(a), []);
  for (const kind of ['bolt', 'vulcan', 'auxB', 'orbit', 'shieldBeam', 'shell', 'drone', 'bolt']) {
    s.damage(a, b, 90, kind, b.p.clone());
  }
  const rows = weaponRows(a);
  assert.equal(rows.length, 7);
  assert.equal(rows[0].name, '蓄能光束枪');
  assert.ok(rows.some(row => row.name === '萤火蜂巢'));
  assert.ok(rows.some(row => row.name === '伴飞炮'));
  assert.equal(
    rows.reduce((n, row) => n + row.damage, 0),
    a.dealt
  );
  assert.ok(
    rows.every((row, i) => row.share === (row.damage * 100) / a.dealt && (!i || row.damage <= rows[i - 1].damage))
  );
  assert.ok(rows.slice(0, 5).reduce((n, row) => n + row.share, 0) < 100);
  s.enterWave(2);
  assert.deepEqual(weaponRows(s.player), rows);
});
