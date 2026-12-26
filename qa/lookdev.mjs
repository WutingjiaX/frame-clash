// Matched, deterministic look-development plates. Output is the game's
// framebuffer (plus the existing backdrop for the hangar), without UI overlays.
import { startFixture } from './web-fixture.mjs';
import { start } from './base.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const out = process.env.SHOTS || 'shots/plates';
mkdirSync(out, { recursive: true });
const { browser, page, path } = await start(1600, 900),
  issues = [];
page.on('console', (m) => {
  if (
    m.type() === 'error' ||
    /NaN|shader error|GL_INVALID|GL_OUT_OF_MEMORY|GL_INVALID_FRAMEBUFFER_OPERATION/i.test(m.text())
  )
    issues.push(m.text().slice(0, 350));
});
page.on('pageerror', (e) => issues.push(e.message));
let fixture;
try {
  if (process.argv.includes('--web')) fixture = await startFixture();
  await page.addInitScript(() => {
    let x = 719;
    Math.random = () => ((x = (Math.imul(x, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  });
  if (!fixture) await page.context().setOffline(true);
  await page.goto(fixture?.url || (process.env.DEBUG_PAGE ? pathToFileURL(process.env.DEBUG_PAGE).href : path));
  await page.waitForFunction(() => window.ready && !game.restoring);
  await page.evaluate(() => {
    const g = game;
    window.assertGL = () => {
      const gl = g.renderer.getContext(),
        code = gl.getError();
      if (code !== gl.NO_ERROR) throw new Error('Renderer error ' + code);
    };
    g.stepping = true;
    cancelAnimationFrame(g.raf);
    Object.assign(g.s, { volume: 0, intro: false, shake: false, quality: 2, adaptive: false });
    g.resize();
    g.input.read = () => ({});
    for (const id of ['hud', 'ui', 'overlay', 'toast']) document.getElementById(id).style.display = 'none';
  });
  for (const slot of [3, 6, 8, 9, 0]) {
    await page.evaluate(async (slot) => {
      const g = game;
      if (g.resources) await g.resources.prepare(g.resources.hangar(slot));
      g.cfg.slot = slot;
      g.t = 4;
      g.modelView();
      g.bgDirty = true;
      g.appear = 0;
      g.orbit = { yaw: -0.44, pitch: 0.022, zoom: 0.855, snap: true };
      for (let i = 0; i < 5; i++) g.renderLobby(1 / 60);
      window.assertGL();
    }, slot);
    await page.screenshot({ path: out + '/unit' + slot + '.png' });
  }
  const views = [
    ['port', 3, 0, [-11, 12, -37], [2, 4.7, -15]],
    ['valley', 6, 1, [11, 9, -37], [-3, 5, -16]],
    ['night', 9, 2, [-6, 4, -36], [1, 5.8, -14]],
    ['orbit', 8, 3, [-10, 42, -62], [2, 31, -31]],
    ['earth', 3, 3, [12, 50, -61], [-4, 31, -34]],
    ['approach', 8, 0, [4, 32, -42], [3, 40, -20], 32],
    ['sunset', 6, 1, [-20, 29, -14], [-1, 38, -23], 31]
  ];
  for (const [key, slot, map, eye, at, altitude] of views) {
    const stats = await page.evaluate(
      async ({ map, slot, eye, at, key, altitude }) => {
        const g = game;
        g.cfg = { slot, mode: 3, enemy: 1, map, diff: 1 };
        await g.start();
        const s = g.sim,
          c = g.camera;
        s.reset(713);
        s.cd = 0;
        s.player.p.set(0, altitude ?? (map === 3 ? 31 : 0), map === 3 ? -35 : -20);
        for (let i = 0; i < 6; i++) g.updateSim(1 / 120);
        c.clearViewOffset();
        c.fov = 42;
        c.position.set(...eye);
        c.lookAt(...at);
        c.updateProjectionMatrix();
        c.updateMatrixWorld();
        if (map === 3) g.land.setEarthOrbit(key === 'earth');
        g.land.update(c, s.player.p, 5);
        for (let i = 0; i < 3; i++) g.renderBattle(1 / 120);
        window.assertGL();
        const r = g.renderer;
        return {
          calls: r.info.render.calls,
          triangles: r.info.render.triangles,
          image: r.domElement.toDataURL('image/png').split(',')[1]
        };
      },
      { map, slot, eye, at, key, altitude }
    );
    writeFileSync(out + '/' + key + '.png', Buffer.from(stats.image, 'base64'));
    console.log(key, stats.calls, stats.triangles);
  }
  await page.evaluate(() => window.assertGL());
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
  await fixture?.close();
}
