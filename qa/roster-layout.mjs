// Exercise the shipped hangar, including the exact text and clickable bounds.
// Uses the offline build by default. Pass the debug build during layout work.
import { start } from './base.mjs';
import { units } from '../src/content/roster.js';
import assert from 'node:assert/strict';

const { page, browser, path } = await start(1366, 768, process.argv.includes('--debug') ? 'test' : 'release');
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.context().setOffline(true);
  await page.goto(path);
  await page.waitForSelector('.slots button');
  await page.evaluate(() => document.fonts.ready);
  await page.keyboard.press('4');
  await page.waitForSelector('.slots [data-act="slot:3"].active');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.slots [data-act="slot:4"].active');
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector('.slots [data-act="slot:8"].active');
  await page.keyboard.press('ArrowUp');
  await page.waitForSelector('.slots [data-act="slot:4"].active');
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [1280, 720],
    [1536, 864],
    [1920, 1080],
    [1024, 768],
    [1000, 620],
    [960, 540],
    [1280, 600],
    [2560, 1080],
    [820, 680],
    [1024, 900],
    [800, 600]
  ]) {
    await page.setViewportSize({ width, height });
    for (const slot of [5, 8, 9, 3]) {
      await page.locator('[data-act="slot:' + slot + '"]').click();
      await page.waitForSelector('[data-act="slot:' + slot + '"][aria-pressed=true]');
      const result = await page.evaluate(() => {
        const rect = (el) => el.getBoundingClientRect();
        const box = (sel) => rect(document.querySelector(sel));
        const rows = new Map(),
          faults = [],
          names = [];
        const buttons = [...document.querySelectorAll('.slots .weapon')];
        for (const button of buttons) {
          const name = button.querySelector('.sel-name');
          names.push(name.textContent);
          const b = rect(button),
            n = rect(name);
          rows.set(b.y, 1 + (rows.get(b.y) || 0));
          if (
            n.width < 1 ||
            n.x < b.x ||
            n.right > b.right ||
            n.y < b.y ||
            n.bottom > b.bottom ||
            name.scrollWidth > name.clientWidth + 1 ||
            button.scrollWidth > button.clientWidth + 1
          )
            faults.push('clipped ' + name.textContent);
          if (document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('button') !== button)
            faults.push('blocked ' + name.textContent);
        }
        const header = box('.lobby header'),
          model = box('.models'),
          dock = box('.stage-config');
        const first = box('.loadout-label'),
          last = box('.move-list'),
          grid = box('.slots');
        if (first.top < header.bottom - 1) faults.push('top ' + Math.round(first.top - header.bottom));
        if (model.bottom > dock.top + 1) faults.push('footer ' + Math.round(model.bottom - dock.top));
        if (grid.bottom > last.top || last.bottom > model.top) faults.push('weapons overlap');
        return { rows: [...rows.values()], names, faults };
      });
      assert.deepEqual(
        result.names,
        units.map((u) => u.name)
      );
      if (slot === 5) console.log(width, height, result.rows.join('/'));
      if (result.faults.length || result.rows.length < 2) errors.push({ width, height, slot, ...result });
    }
  }
  if (errors.length) console.log(errors.map((e) => [e.width, e.height, e.slot, e.faults, e.rows]));
  assert.equal(errors.length, 0);
  console.log('PASS hangar roster, native labels, click targets and surrounding controls');
} finally {
  await browser.close();
}
