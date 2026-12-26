// Measure the actual delivered web page. No debug globals, pilot accounts or writes.
import { start } from './base.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const url = process.argv[2];
assert.ok(/^https?:\/\//.test(url || ''), 'Specify the game URL');
const dir = process.env.OUT_DIR || 'shots/profile';
mkdirSync(dir, { recursive: true });
const routes = {
  pressure: '?watch=ffa&launch=1&unit=freedom',
  hangar: '',
  return: '',
  hangarNu: '?unit=hinu',
  battle: '?view=clash&unit=impulse',
  teams: '?watch=2v2&launch=1&unit=freedom',
  fleet: '?watch=fleet&launch=1&unit=hinu',
  raid: '?view=raid&unit=freedom&boss=1',
  orbit: '?view=clash&unit=freedom&map=orbit&range=far'
};
const { browser, page } = await start(
  Number(process.env.WIDTH || 1440),
  Number(process.env.HEIGHT || 810),
  'release'
);
if (process.env.THROTTLE) {
  const dev = await page.context().newCDPSession(page);
  await dev.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.THROTTLE) });
}
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => {
  if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url());
});
page.on('console', (c) => {
  if (c.type() === 'error' || /GL_INVALID|GL_OUT_OF_MEMORY|shader error/i.test(c.text()))
    errors.push(c.text().slice(0, 250));
});
page.setDefaultTimeout(180000);
await page.addInitScript(
  (quality) => {
    localStorage.setItem(
      'local-arena-v1-options',
      JSON.stringify({ quality, intro: false, volume: 0, music: 0, ambience: 0 })
    );
    if (location.search.includes('watch=ffa'))
      localStorage.setItem('local-arena-v1-config', JSON.stringify({ enemy: 9, map: 3 }));
    else localStorage.removeItem('local-arena-v1-config');
    const stats = (window.profile = { frames: [], long: [], ready: 0, battle: 0 });
    let calls = 0,
      tri = 0,
      prev = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) stats.long.push([e.startTime, e.duration]);
    }).observe({ type: 'longtask', buffered: true });
    for (const key of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const gl = WebGL2RenderingContext.prototype,
        fn = gl[key],
        idx = key.includes('Arrays') ? 2 : 1;
      gl[key] = function (...args) {
        calls++;
        if (args[0] === 4) tri += (args[idx] * (key.endsWith('Instanced') ? args.at(-1) : 1)) / 3;
        return fn.apply(this, args);
      };
    }
    function frame(t) {
      if (calls) {
        if (!stats.ready && !document.getElementById('loading')) stats.ready = performance.now();
        if (
          !stats.battle &&
          document.getElementById('hud')?.hidden === false &&
          document.querySelector('[data-act="pause"]')
        )
          stats.battle = performance.now();
        if (prev && stats.ready) stats.frames.push([t, t - prev, calls, tri]);
        prev = t;
        calls = tri = 0;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  },
  Number(process.env.QUALITY ?? 1)
);
try {
  for (const mode of (
    process.env.CASES ||
    Object.keys(routes)
      .filter((name) => name !== 'pressure')
      .join(',')
  ).split(',')) {
    assert.ok(Object.hasOwn(routes, mode), 'Unknown benchmark ' + mode);
    const battle = !mode.startsWith('hangar') && mode !== 'return';
    const r = await page.goto(new URL(routes[mode] || '/', url).href, { waitUntil: 'domcontentloaded' });
    assert.equal(r.status(), 200);
    await page.waitForFunction((b) => window.profile && (b ? profile.battle : profile.ready), battle);
    await page.waitForTimeout(battle ? 2450 : 1100);
    await page.screenshot({ path: dir + '/' + mode + '.jpg', quality: 94 });
    const anchor = await page.evaluate(() => performance.now());
    await page.waitForTimeout(battle ? 6000 : 3200);
    const result = await page.evaluate((anchor) => {
      const { frames, long, ready, battle } = profile,
        nav = performance.getEntriesByType('navigation')[0];
      const entries = performance.getEntriesByType('resource').filter((e) => /^https?:/.test(e.name));
      const before = entries.filter((e) => e.startTime <= (battle || ready));
      const round = (n) => Math.round(n * 10) / 10;
      const f = frames.filter((v) => v[0] > anchor).slice(2);
      const at = (i, p) => round(f.map((v) => v[i]).sort((a, b) => a - b)[Math.floor(f.length * p)] || 0);
      const gl = document.getElementById('view').getContext('webgl2'),
        ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        resolution: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        pageBytes: nav.decodedBodySize,
        pageTransfer: nav.transferSize,
        routeTransfer: before.reduce((n, e) => n + e.transferSize, nav.transferSize),
        allTransfer: entries.reduce((n, e) => n + e.transferSize, nav.transferSize),
        ttfb: round(nav.responseStart),
        pageEnd: round(nav.responseEnd),
        hangarMs: round(ready),
        battleMs: round(battle),
        sampled: f.length,
        fps: round((f.length * 1000) / f.reduce((v, r) => v + r[1], 0)),
        p50: at(1, 0.5),
        p95: at(1, 0.95),
        p99: at(1, 0.99),
        over35: f.filter((r) => r[1] > 35).length,
        calls: at(2, 0.5),
        triangles: at(3, 0.5),
        startupBlock: round(long.filter((e) => e[0] < anchor).reduce((n, e) => n + e[1] - 50, 0)),
        worstLong: round(Math.max(0, ...long.map((e) => e[1]))),
        heap: performance.memory?.usedJSHeapSize,
        files: entries.map((e) => [new URL(e.name).pathname, e.transferSize, round(e.startTime), round(e.duration)])
      };
    }, anchor);
    writeFileSync(dir + '/' + mode + '.json', JSON.stringify({ ...result, errors }, null, 2));
    const { files, ...row } = result;
    console.log(mode, JSON.stringify(row));
    assert.ok(result.sampled > 0);
    assert.deepEqual(errors, []);
  }
} finally {
  await browser.close();
}
