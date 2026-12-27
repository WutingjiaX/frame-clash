// Isolated browser integration suite. No live accounts, live server or
// production debug hooks. Use the HTTP resource graph and a temporary DB.
import assert from 'node:assert/strict';
import { startFixture } from './web-fixture.mjs';
import { operations } from '../src/campaigns.js';
import {
  comparePlates,
  workshop,
  inspection,
  interruptedLaunch,
  restoreContext,
  soundbank
} from './stream-cases.mjs';
import { start } from './base.mjs';

const { url, close } = await startFixture();
let browser;
try {
  const session = await start(1040, 585);
  browser = session.browser;
  const { page } = session;
  const errors = [],
    requests = [];
  page.on('response', (res) => {
    if (!res.ok() && res.status() !== 304) errors.push([res.status(), res.url()]);
    requests.push(res.url().split('/').pop());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (
      m.type() === 'error' ||
      /shader error|GL_INVALID|GL_OUT_OF_MEMORY|解码回退|备用机体|无法加载|^THREE.*NaN/i.test(m.text())
    )
      errors.push(m.text().slice(0, 200));
  });
  await page.addInitScript(() => {
    localStorage.setItem('local-arena-v1-options', JSON.stringify({ quality: 1, volume: 0, intro: false }));
    if (location.search.includes('fallback')) window.Worker = undefined;
    if (location.search.includes('ldr')) {
      const proto = WebGL2RenderingContext.prototype,
        get = proto.getExtension;
      proto.getExtension = function (name) {
        if (/color_buffer_(half_)?float/i.test(name)) return null;
        return get.call(this, name);
      };
    }
  });
  async function boot(query = '') {
    requests.length = 0;
    await page.goto(url + '/' + query);
    await page.waitForFunction(() => window.ready && !game.restoring && !game.busy);
    await page.evaluate(() => {
      cancelAnimationFrame(game.raf);
      game.stepping = true;
      game.input.read = () => ({});
      game.s.intro = false;
    });
  }
  await boot();
  assert.ok(
    requests.some((n) => /^decode\.worker-/.test(n)),
    requests.join(',')
  );
  assert.ok(
    !requests.some((n) => /freedom|impulse|hi-nu|pilot_(?!ranger)|rapier|\.mp3$|pilot_30th|\.pcm/.test(n)),
    requests.join(',')
  );
  assert.equal(requests.filter((n) => /^light[0-9]-/.test(n)).length, 1);
  assert.ok(requests.some((n) => /^light0-/.test(n)));
  for (const name of ['coating', 'arsenal', 'dock', 'salvage']) {
    assert.equal(requests.filter((n) => n.startsWith(name + '.') && n.endsWith('.gz')).length, 1);
  }
  // Verify what the browser actually fetched, in addition to the header checks.
  // Instrumented JS is larger than the production build. The ceiling catches
  // regressions such as a model or audio pack getting inlined again.
  const wireBytes = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      const nav = performance.getEntriesByType('navigation')[0];
      const assets = performance
        .getEntriesByType('resource')
        .filter((e) => new URL(e.name).pathname.startsWith('/assets/'));
      return {
        bytes: nav.transferSize + assets.reduce((sum, e) => sum + e.transferSize, 0),
        page: nav.decodedBodySize,
        count: assets.length
      };
    });
  const cold = await wireBytes();
  assert.ok(cold.page < 96 * 1024 && cold.count > 6 && cold.bytes < 6 * 1024 * 1024, JSON.stringify(cold));
  await boot();
  const warm = await wireBytes();
  assert.ok(warm.count > 6 && warm.bytes < cold.bytes * 0.05, JSON.stringify({ cold, warm }));
  console.log('Hangar transfer', { cold, warm });
  await page.hover('[data-act="start"]');
  await page.waitForFunction(() => game.resources.prepared.size === 1);
  assert.equal(await page.evaluate(() => game.screen === 'home' && !game.sim && !game.busy), true);
  await page.click('[data-act="start"]');
  await page.waitForFunction(() => !!game.sim);
  await page.mouse.move(2, 2);
  assert.equal(requests.filter((name) => name.startsWith('pilot_siege-')).length, 1);
  assert.equal(requests.filter((n) => n.startsWith('hardware-')).length, 1);
  assert.ok(!requests.some((n) => n.startsWith('modules.glb-')), 'Stock duel downloaded the full workshop');
  assert.ok(!requests.some((name) => /pilot_30th|freedom|impulse|cry|\.pcm/.test(name)));
  await boot();
  await workshop(page);
  assert.ok(
    requests.some((n) => n.startsWith('modules.glb-')),
    'Workshop skipped the full mount set'
  );
  assert.deepEqual(errors, []);
  await boot('?unit=freedom');
  await inspection(page);
  await comparePlates(page);
  assert.deepEqual(errors, []);
  const flight = async (config) => {
    const result = await page.evaluate(async (cfg) => {
      const g = game,
        watch = !!cfg.watch;
      const full = { ...g.cfg, slot: 0, ally: 3, enemy: 1, other: 2, diff: 1, ...cfg };
      if (!watch) g.cfg = full;
      const shadow = g.land?.sun.shadow.map;
      const ok = await g.launch({ watchConfig: watch ? full : null });
      if (!ok) throw Error('Transition failed ' + JSON.stringify(cfg));
      const sim = g.sim;
      sim.cd = 0;
      for (let i = 0; i < 6; i++) g.updateSim(1 / 60);
      for (const a of sim.actors) {
        const rig = g.fx.rigs.get(a.key)?.rig;
        if (!a.dead && !a.breed && !rig) throw Error('Missing actor ' + a.id);
      }
      const { renderer: r } = g,
        gl = r.getContext();
      if (g.world.outgoing) throw Error('Previous scene was not released');
      if (shadow && cfg.watch === 'campaign' && shadow !== g.land.sun.shadow.map)
        throw Error('Unnecessary new shadow map');
      const glStatus = gl.getError();
      if (glStatus !== gl.NO_ERROR)
        throw Error('WebGL error ' + glStatus + ' ' + JSON.stringify(cfg) + ' ' + JSON.stringify(r.info.memory));
      const tiers = [...g.fx.rigs.values()].filter((a) => a.partsLOD?.length).map((a) => a.level);
      if ([6, 8, 9].includes(cfg.slot) && !tiers.length) throw Error('Missing compiled rig');
      return {
        memory: r.info.memory,
        mission: sim.mission?.id,
        actors: sim.actors.length,
        tiers,
        triangles: r.info.render.triangles
      };
    }, config);
    console.log(JSON.stringify(config), JSON.stringify(result));
    assert.deepEqual(errors, []);
    return result;
  };
  for (const cfg of [
    { mode: 0, slot: 8, enemy: 9, map: 0 },
    { mode: 1, slot: 6, watch: 'free', map: 1, blue: 4, red: 4, blue3: 4, red3: 8, blue4: 10, red4: 9 },
    { mode: 0, watch: 'ffa', slot: 8, enemy: 9, ally: 3, other: 6, map: 3 },
    { mode: 7, slot: 5, blue: 1, boss: 0 },
    { mode: 7, slot: 10, watch: 'raid', blue: 4, boss: 1, blue3: 8, blue4: 7 },
    { mode: 6, watch: 'fleet', slot: 3, enemy: 2, ally: 6, other: 4 },
    { mode: 3, slot: 7, map: 2 },
    { mode: 3, slot: 8, map: 0, watch: 'training' }
  ]) {
    await boot();
    const r = await flight(cfg);
    if (cfg.blue === 4 && cfg.red === 4) assert.equal(r.actors, 8);
    if (cfg.mode === 0) assert.equal(r.actors, cfg.watch ? 4 : 2);
  }
  await boot();
  for (const [operation, m] of operations.entries()) {
    const r = await flight({ mode: 0, slot: 0, operation, watch: 'campaign' });
    assert.equal(r.mission, m.id);
  }
  await boot();
  await interruptedLaunch(page);
  assert.equal(errors.length, 1);
  assert.match(errors.pop(), /^场景资源无法加载 .*503 .*armada\.glb/);
  await soundbank(page, true);
  await boot('?fallback=1');
  await flight({ mode: 3, map: 3, slot: 9 });
  await soundbank(page, false);
  await restoreContext(page);
  assert.deepEqual(errors, []);
  await boot('?ldr=1');
  assert.equal(await page.evaluate(() => game.optics.enabled), false);
  await flight({ mode: 3, map: 0, slot: 3 });
  await flight({ mode: 3, map: 3, slot: 8 });
  assert.deepEqual(errors, []);
  // A dropped first ESM import must not poison this tab. Block only the
  // first request, then require a real simulation on the same document.
  const physicsURLs = [];
  await page.route(/\/assets\/rapier-.*\.js/, (route) => {
    physicsURLs.push(route.request().url());
    return physicsURLs.length === 1 ? route.abort('connectionreset') : route.continue();
  });
  await boot();
  assert.equal(await page.evaluate(async () => !!(await game.testDrive(0, 0)) && !!game.sim), true);
  assert.equal(physicsURLs.length, 2, physicsURLs.join(','));
  assert.equal(physicsURLs[1], physicsURLs[0] + '?retry=1');
  console.log('PASS physics import recovered after a reset');
  // Several fleet pilots can share the same cut-in. A dropped image should
  // be retried once on the existing element, even after the scene launches.
  const films = [];
  await page.route(/\/assets\/shinn-awake-.*\.webp/, (route) => {
    films.push(route.request().url());
    return films.length === 1 ? route.abort('connectionreset') : route.continue();
  });
  await boot();
  await page.evaluate(async () => {
    const config = { ...game.cfg, mode: 6, map: 3, blue: 8, red: 8, slot: 9, enemy: 9, watch: 'fleet' };
    if (!(await game.launch({ watchConfig: config })) || game.sim.actors.length !== 16)
      throw Error('Fleet launch failed');
  });
  await page.waitForFunction(() =>
    [...game.portraits.films].some(([film, img]) => film.label === 'SHINN ASUKA' && img.complete && img.naturalWidth)
  );
  assert.equal(films.length, 2);
  assert.equal(films[0], films[1]);
  assert.deepEqual(
    errors.filter((e) => !/net::ERR_CONNECTION_RESET/.test(e)),
    []
  );
  console.log('PASS 16-pilot fleet recovered a shared cut-in after a reset');
  console.log(
    'PASS HTTP assets, worker and fallback, 8 pilots at once, raids, fleet and ' + operations.length + ' missions'
  );
} finally {
  await browser?.close();
  await close();
}
