import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/battle.js';
import { RX0, SF } from '../src/common.js';
import { HINU } from '../src/content/roster.js';
import { commandArray } from '../src/axiom.js';
import { showcase } from '../src/showcase.js';

function sortie(enemy = 1) {
  const s = new Battle({ mode: 0, slot: RX0, enemy, map: 3 }, 94),
    a = s.player,
    b = a.target;
  s.cd = 0;
  s.brain = () => ({});
  a.p.set(0, 0, -10);
  b.p.set(0, 0, 22);
  a.gauge = a.resolve = 100;
  const tick = (n, cmd = {}) => {
    for (let i = 0; i < n; i++) s.step(1 / 120, cmd);
    return s.drain();
  };
  return { s, a, b, tick };
}

test('RX-0 magnum consumes one cartridge at ignition, recoils and has a weaker outer edge', () => {
  const fire = (x) => {
    const { s, a, b, tick } = sortie();
    const aim = s.aimAt.bind(s);
    s.aimAt = (...args) => {
      const dir = aim(...args);
      dir.x += x;
      return dir.normalize();
    };
    tick(7, { fire: true });
    assert.equal(a.mag, 5);
    const ev = tick(16);
    assert.equal(a.mag, 4);
    assert.ok(a.kick.z < -10);
    assert.equal(ev.filter((e) => e.type === 'shoot' && e.magnum).length, 1);
    assert.equal(ev.filter((e) => e.type === 'beam' && e.magnum).length, 1);
    return b.max - b.hp;
  };
  const direct = fire(0),
    graze = fire(0.115);
  assert.ok(direct > graze && graze > 0);
  assert.equal(fire(0.38), 0);
});

test('RX-0 showcase uses real input for all thirteen variants including seven tonfa hits', () => {
  const moves = showcase(RX0);
  assert.equal(moves.length, 13);
  for (const m of moves) {
    const { s, a, b } = sortie(m.jack ? HINU : 1);
    b.p.z = a.p.z + m.range;
    const events = [];
    for (let n = 0; n < m.frames; n++) {
      if (m.jack && n === 124) commandArray(s, b, { sub: true }, 1 / 120);
      s.step(1 / 120, m.input(n));
      events.push(...s.drain());
    }
    const hits = events.filter((e) => e.type === 'damage' && e.a === a);
    assert.ok(hits.length, m.name);
    if (m.variant) assert.equal(events.filter((e) => e.type === 'awaken').length, 1);
    if (m.key === 'K') assert.equal(hits.length, m.variant ? 7 : 3);
    if (m.key === 'O') {
      assert.equal(events.find((e) => e.type === 'ult')?.name, m.name);
      assert.equal(
        events.some((e) => e.magnum && e.final),
        !!m.variant
      );
      assert.equal(hits.filter((e) => e.kind === 'gatling').length, m.variant ? 6 : 0);
    }
  }
});

for (const [enemy, kind] of [
  [HINU, 'node'],
  [SF, 'dragoon']
])
  test('RX-0 temporarily reverses ' + kind + ' fire and assigns it to the hacker', () => {
    const { a, b, s, tick } = sortie(enemy);
    if (enemy === HINU) commandArray(s, b, { sub: true }, 1 / 120);
    else s.useSub(b, a);
    tick(1, { awaken: true });
    tick(23);
    tick(1, { sub: true });
    const ev = tick(405);
    assert.ok(ev.some((e) => e.type === 'damage' && e.a === a && e.b === b && e.kind === kind));
    assert.equal(a.received, 0);
    assert.ok(s.t < b.jackUntil);
    tick(70);
    assert.ok(s.t > b.jackUntil);
  });

test('RX-0 disrupts fire control briefly if there are no remote weapons', () => {
  const { a, b, s, tick } = sortie();
  tick(1, { awaken: true });
  tick(1, { sub: true });
  tick(40);
  assert.ok(b.jammed > s.t && a.awake > 24);
  tick(200);
  assert.ok(b.jammed < s.t);
});
