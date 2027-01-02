import { test } from 'node:test';
import assert from 'node:assert/strict';
import { units } from '../src/common.js';
import { Relay } from '../src/relay.js';
import { draw, common, poolFor, waves } from '../src/content/relay.js';
import { createMatch } from '../src/simulation/create.js';
import { RELAY } from '../src/content/modes.js';
import { replay } from '../server/verify.mjs';

const dt = 1 / 120;
function equip(slot, ids) {
  const s = new Relay({ slot }, 501);
  s.cd = 0;
  s.cover = [];
  s.brain = () => ({});
  s.offer = ids.map(id => ({ ...s.pool.find(c => c.id === id), rank: 1 }));
  assert.ok(s.choose('01'));
  return s;
}
test('every frame has three exclusive upgrades with working weapon triggers', () => {
  const controls = [
    ['fire', 'sub', 'ex'],
    ['fire', 'sub', 'ex'],
    ['fire', 'melee', 'sub'],
    ['sub', 'fire', 'ex'],
    ['fire', 'sub', 'ex'],
    ['fire', 'sub', 'ex'],
    ['fire', 'sub', 'ex'],
    ['fire', 'melee', 'ex'],
    ['sub', 'rail', 'ex'],
    ['melee', 'ex', 'sub'],
    ['fire', 'sub', 'ex'],
    ['fire', 'ex', 'sub'],
    ['fire', 'sub', 'ex']
  ];
  const missing = [];
  for (const slot of units.keys())
    for (const [i, key] of controls[slot].entries()) {
      const id = 'unique' + i,
        s = equip(slot, [id, 'armor']),
        a = s.hero,
        b = s.actors[1],
        c = s.specials[0];
      a.p.set(0, 0, 0);
      b.p.set(0, 0, ['melee', 'ex'].includes(key) ? 11 : 25);
      b.hp = b.max = 50000;
      a.hp -= 400;
      const kinds = new Set();
      for (let t = 0; t < 590; t++) {
        s.step(dt, {
          [key]: key === 'fire' ? t < 110 : t === 0,
          fireTap: key === 'fire' && t === 0,
          subHeld: key === 'sub' && t < 40
        });
        for (const e of s.drain()) if (e.type === 'damage' && e.a === a) kinds.add(e.kind);
        if (c.effect === 'power' ? c.tags.some(t => kinds.has(t)) : s.readyAt[id]) break;
      }
      if (c.effect === 'power' ? !c.tags.some(t => kinds.has(t)) : !s.readyAt[id])
        missing.push([slot, c.name, key, [...kinds]]);
    }
  assert.deepEqual(missing, []);
});

test('five distinct offers per wave, biased towards owned abilities and independent of combat RNG', () => {
  assert.deepEqual(
    ['主动', '被动', '自动'].map(type => common.filter(c => c.type === type).length),
    [5, 5, 5]
  );
  const pool = poolFor(0);
  assert.equal(
    new Set(
      units.flatMap((_, i) =>
        poolFor(i)
          .filter(c => c.exclusive)
          .map(c => c.name)
      )
    ).size,
    units.length * 3
  );
  let repeat = 0,
    normal = 0;
  for (let seed = 0; seed < 3000; seed++) {
    const draft = draw(pool, { power: 3 }, seed, 4);
    assert.equal(new Set(draft.map(c => c.id)).size, 5);
    if (draft.some(c => c.id === 'power' && c.rank === 4)) repeat++;
    if (draft.some(c => c.id === 'armor')) normal++;
  }
  assert.ok(repeat > normal * 1.2 && repeat < normal * 1.6);
  const a = new Relay({}, 123),
    b = new Relay({}, 123);
  for (let i = 0; i < 900; i++) a.rand();
  assert.deepEqual(a.lineup, b.lineup);
  for (const s of [a, b]) {
    s.choose('02');
    s.actors[1].dead = true;
    s.checkResult();
  }
  assert.deepEqual(
    a.offer.map(c => c.name),
    b.offer.map(c => c.name)
  );
});

test('seven waves share HP, upgrades and results, drafts pause time, final kill ends the run', () => {
  const s = createMatch({ mode: RELAY, slot: 9, ai_enemy: 2, ai_other: 0, ai_red3: 3 }, 433);
  assert.deepEqual(waves, [1, 1, 1, 2, 2, 2, 3]);
  for (const [i, size] of waves.entries()) {
    assert.equal(s.phase, 'draft');
    assert.equal(new Set(s.offer.map(c => c.id)).size, 5);
    for (const bad of ['', '00', '1', '15', '2x', '-1', '012', 3, null, ':bank', ':roll'])
      assert.equal(s.choose(bad), false);
    const time = s.t;
    s.step(dt, { fire: true });
    assert.equal(s.t, time);
    const ids = s.offer.map(c => c.id);
    const first = i
      ? Math.max(
          0,
          ids.findIndex(id => s.levels[id])
        )
      : 0;
    assert.ok(s.choose(String(first) + (first ? 0 : 1)));
    assert.equal(s.choose('12'), false);
    assert.equal(
      Object.values(s.levels).reduce((a, b) => a + b),
      2 * i + 2
    );
    assert.equal(s.wave, i + 1);
    const enemies = s.living(1);
    assert.equal(enemies.length, size);
    assert.equal(new Set(enemies.map(b => b.id)).size, size);
    assert.deepEqual(
      enemies.map(b => b.aiLevel),
      [2, 0, 3].slice(0, size)
    );
    assert.equal(s.readCommands, size === 3);
    assert.equal(s.hero.hp, s.hero.max);
    s.hero.hp -= 200;
    for (const b of enemies) {
      s.damage(s.hero, b, 99999, 'bolt', b.p, false, null, true);
      s.checkResult();
      if (s.living(1).length) assert.equal(s.phase, 'fight');
    }
  }
  assert.equal(s.result.win, true);
  assert.equal(s.result.cleared, 7);
  assert.equal(s.result.kills, 12);
  assert.ok(s.result.build.some(c => c.rank > 1));
  const lost = new Relay({}, 11);
  lost.choose('43');
  lost.hero.hp = 0;
  lost.checkResult();
  assert.equal(lost.result.win, false);
  assert.equal(lost.result.cleared, 0);
  assert.equal(replay({ mode: RELAY, seed: 42 }, [0, ':bank']), null);
});

test('active trigger casts ready cards only, with independent cooldowns and no wasted full HP heal', () => {
  const s = equip(1, ['med', 'sky']),
    a = s.hero,
    b = s.actors[1];
  s.step(dt, { dummy: true });
  assert.ok(b.hp < b.max && s.ready('med') && !s.ready('sky'));
  const hp = b.hp;
  a.hp -= 900;
  s.step(dt, { dummy: true });
  assert.equal(a.hp, a.max - 520);
  assert.equal(b.hp, hp);
  s.step(dt, { dummy: true });
  assert.equal(a.hp, a.max - 520);
  const q = equip(0, ['phase', 'reset']);
  const p = q.hero;
  p.sub = 6;
  p.reload = 4;
  p.mag = 0;
  q.step(dt, { order: true });
  assert.ok(p.inv > 1 && p.sub <= 3 && p.mag === p.st.mag && p.reload === 0);
  const anchor = equip(2, ['well', 'flow']);
  const second = anchor.spawn(0, 1, 25, 45);
  anchor.activate();
  assert.ok(second.kick.x < 0 && second.hp < second.max);
  assert.equal(anchor.hero.energy, units[2].boost + 20);
});

test('passives and automatics affect combat, once-per-wave repair, counterfire and pursuit', () => {
  const s = equip(0, ['armor', 'edge']),
    a = s.hero,
    b = s.actors[1];
  assert.equal(a.max, units[0].hp + 500);
  a.hp -= 500;
  s.damage(a, b, 200, 'slash', b.p);
  assert.ok(a.hp > units[0].hp);
  const q = equip(3, ['fuse', 'tail']),
    p = q.hero;
  p.hp = 400;
  q.damage(q.actors[1], p, 10, 'bolt', p.p);
  assert.ok(p.hp > 800);
  const hp = p.hp;
  q.damage(q.actors[1], p, 10, 'bolt', p.p);
  assert.ok(p.hp < hp);
  q.emit('dash', { a: p });
  q.emit('dash', { a: p });
  for (let i = 0; i < 20; i++) q.step(dt);
  assert.equal(q.shots.filter(m => m.damageKind === 'tail').length, 3);
  const u = equip(7, ['counter', 'orbit']);
  u.emit('evade', { a: u.hero });
  for (let i = 0; i < 380; i++) u.step(dt);
  assert.ok(u.hero.weaponDamage['反击电网'] > 0 && u.hero.weaponDamage['伴飞炮'] > 0);
  const v = equip(11, ['burst', 'power']);
  const foe = v.spawn(4, 1, 0, 39);
  v.damage(v.hero, v.actors[1], 9999, 'bolt', v.actors[1].p);
  for (let i = 0; i < 12; i++) v.step(dt);
  assert.ok(foe.hp < foe.max);
});
