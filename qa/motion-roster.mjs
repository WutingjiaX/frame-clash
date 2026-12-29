// Drive every hangar take with the same inputs as WeaponDemo. Sample the
// actual loaded rigs, including the office, transforming and custom layouts.
import { start } from './base.mjs';
import { showcase } from '../src/showcase.js';
import { CLERK, RX0, WATARU } from '../src/content/roster.js';
import { units } from '../src/common.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { page, browser, path } = await start(800, 450);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(path);
  await page.waitForFunction(() => window.game && !game.restoring);
  const cases = units.map((u, i) =>
    showcase(i).map((m) => ({ ...m, input: Array.from({ length: m.frames }, (_, n) => m.input(n)) }))
  );
  const report = await page.evaluate((cases) => {
    cancelAnimationFrame(game.raf);
    game.stepping = true;
    game.s.intro = false;
    game.renderer.render = () => {};
    game.hud.draw = () => {};
    const report = [];
    for (const [slot, takes] of cases.entries()) {
      game.start(null, null, false, false, slot);
      game.updateSim(1 / 60);
      const rig = game.fx.rigs.get(game.sim.player.key).rig;
      const nodes = [rig.body, rig.head, ...rig.arms.flatMap((l) => [l.arm || l, l.elbow, l.wrist])].filter(
        Boolean
      );
      for (const m of takes) {
        const enemy = m.jack
          ? 3
          : slot === 1 ||
              ['blade', 'knife', 'pursuit', 'scissor', 'pole', 'cleave', 'sunset'].includes(m.camera)
            ? 0
            : 1;
        const sim = new game.sim.constructor({ mode: 3, map: 2, slot, enemy }, 93);
        sim.cd = 0;
        const a = sim.player,
          b = a.target;
        if (slot === 3 && m.key === 'J') a.p.x = b.p.x = 15;
        b.p.z = a.p.z + m.range;
        let tick = 0;
        sim.brain = (bot) => ({ sub: bot === b && m.jack && tick === 124 });
        if (m.initialHP) b.hp = m.initialHP;
        if (a.st.dragon && m.key === 'L' && !m.variant) a.hp -= 750;
        const events = new Set(),
          acts = new Set(),
          samples = [],
          strokes = new Set();
        const last = nodes.map((o) => o.quaternion.clone());
        let max = 0,
          frame,
          peakNode,
          hits = 0;
        const lower = rig.legs[0].ankle;
        // Hip socket to ankle, not the distance between feet. A wide
        // pelvis or a camera change should not count as a wider lunge.
        const axes = rig.legs.map(() => a.p.clone());
        const socket = a.p.clone();
        let spread = null;
        for (let n = 0; n < m.frames; n++) {
          if (
            m.camera === 'shield' &&
            (!a.st.dragon || (m.variant && n > 197)) &&
            n >= 80 &&
            n < 270 &&
            n % 48 === 32
          )
            sim.shoot(b, a, m.range, b.st);
          tick = n;
          sim.step(1 / 120, m.input[n]);
          for (const e of sim.drain())
            if (e.a === a) {
              events.add(e.type);
              if (e.type === 'damage') hits++;
              if (m.jack && e.kind === 'node') events.add('stolen');
            }
          const h = a.act;
          if (h) acts.add(h.kind + (h.rx ?? h.dragon ?? ''));
          rig.root.position.copy(a.p);
          rig.root.rotation.y = a.yaw;
          rig.pose(a, sim.t, n ? 1 / 120 : 0.4);
          if (!a.down && rig.legs.length === 2 && rig.legs.every((l) => l.leg && l.ankle)) {
            for (const [i, l] of rig.legs.entries())
              l.ankle.getWorldPosition(axes[i]).sub(l.leg.getWorldPosition(socket));
            const angle = (axes[0].angleTo(axes[1]) * 180) / Math.PI;
            spread = Math.max(spread ?? 0, angle);
          }
          if (rig.performancePose?.move) strokes.add(rig.performancePose.move);
          for (const [i, o] of nodes.entries()) {
            const speed = (last[i].angleTo(o.quaternion) * 180) / Math.PI;
            if (!Number.isFinite(speed + o.position.lengthSq() + lower.position.lengthSq()))
              throw Error(a.st.name + ' ' + m.name + ' ' + n);
            if (n > 25 && !a.down) {
              if (speed > max) {
                max = speed;
                frame = n;
                peakNode = o.name || i;
              }
              samples.push(speed);
            }
            last[i].copy(o.quaternion);
          }
        }
        report.push({
          slot,
          unit: a.st.name,
          key: m.key,
          mode: m.variant,
          name: m.name,
          strokes: [...strokes],
          hits,
          spread,
          acts: [...acts],
          events: [...events],
          max: +max.toFixed(2),
          frame,
          peakNode,
          jumps: samples.filter((n) => n > 40).length
        });
      }
    }
    return report;
  }, cases);
  assert.deepEqual(errors, []);
  assert.equal(report.length, cases.flat().length);
  if (process.env.MOTION_REPORT) fs.writeFileSync(process.env.MOTION_REPORT, JSON.stringify(report, null, 2));
  for (const r of report)
    console.log(
      r.slot,
      r.key,
      r.name,
      r.hits,
      r.strokes.join(','),
      r.acts.join(','),
      r.max,
      r.peakNode,
      r.frame,
      r.jumps
    );
  for (const r of report) {
    const expected = {
      'M/G': 'M',
      ';+I': 'missiles',
      ';+J': 'shieldBeam',
      ';+U': 'barrier',
      ';+O': 'cut',
      '.+J': r.slot === 9 ? 'knife' : 'aux',
      被动: 'growth'
    };
    const keys = r.key.split('→').map((k) => k.trim());
    const tag = r.unit + ' ' + r.key + ' ' + r.name;
    for (const key of keys) assert.ok(r.strokes.includes(expected[key] || key), tag + ' missed ' + key);
    assert.equal(r.jumps, 0, tag + ' joint jump over 40 degrees at 120 Hz: ' + r.peakNode + ' ' + r.max);
    if (r.slot !== CLERK) {
      const limit = r.slot === RX0 || r.slot === WATARU ? 65 : 80;
      assert.ok(Number.isFinite(r.spread) && r.spread < limit, tag + ' leg spread ' + r.spread);
    }
    if (r.name === '双臂光束旋棍') {
      assert.equal(r.hits, 7, tag);
      assert.ok(r.max < 25, tag + ' double blend ' + r.max);
    }
    if (r.name === '精神感应劫持') assert.ok(r.events.includes('stolen'), tag);
  }
  console.log(units.length, 'frames', report.length, 'takes');
} finally {
  await browser.close();
}
