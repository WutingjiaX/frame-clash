import { start } from './base.mjs';
import assert from 'node:assert/strict';
import { cues } from '../src/radio/cues.js';

const { page, path, browser } = await start(1440, 900);
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
page.on('console', m => { if (m.text().includes('无线电载入失败')) errors.push(m.text()); });
const click = name => page.locator('button[data-act="' + name + '"]').first().click();
const line = id => page.waitForFunction(id => window.game.audio.radio?.voice?.id === id, id, { timeout: 12000 });
const shot = name => page.screenshot({ path: 'shots/radio-' + name + '.jpg', quality: 87 });

// Check the decoded samples after browser resampling, including the last cue in each bank.
async function verifyBank(key) {
  const missing = await page.evaluate(({ key, cues }) => {
    const { buffer } = game.audio.radio.cache.get(key);
    const data = buffer.getChannelData(0);
    return Object.keys(cues).filter(id => {
      const cue = cues[id];
      if (cue.bank !== key) return false;
      const start = Math.floor(cue.at * buffer.sampleRate);
      const end = Math.ceil((cue.at + cue.length) * buffer.sampleRate);
      if (end > data.length) return true;
      let power = 0;
      for (let i = start; i < end; i++) power += data[i] * data[i];
      return !(power / (end - start) > .0001);
    });
  }, { key, cues });
  assert.deepEqual(missing, [], 'silent or truncated ' + key + ' clips');
}

try {
  await page.context().setOffline(true);
  await page.goto(path);
  await page.waitForFunction(() => window.game && !game.restoring && game.screen === 'home');
  await click('settings');
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
  await shot('settings');
  assert.equal(await page.locator('#radio').inputValue(), '75');
  await click('toggle:radioText');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('local-arena-v1-options')).radioText), false);
  await click('toggle:radioText');
  assert.equal(await page.evaluate(() => game.s.radioText), true);
  assert.equal(await page.evaluate(() => game.audio.radio?.cache.size || 0), 0);
  await click('radioDemo');
  await line('launch');
  await verifyBank('dispatch');
  assert.deepEqual(await page.evaluate(() => [...game.audio.radio.cache.keys()]), ['dispatch']);
  await line('copy');
  await click('close');
  assert.equal(await page.evaluate(() => !!game.audio.radio.voice), false);
  await page.evaluate(() => {
    game.s.intro = false;
    game.cfg.mode = 3;
    return game.launch();
  });
  await line('practice');
  await verifyBank('comms');
  await shot('practice');
  await page.evaluate(() => game.command('pause'));
  assert.equal(await page.evaluate(() => !!game.audio.radio.voice), false);
  await page.evaluate(() => game.command('resume'));
  await page.evaluate(() => {
    const s = game.sim, radio = game.audio.radio;
    radio.quietUntil = 0;
    game.battleEvent({ type: 'awaken', a: s.player, pos: s.player.p.clone() });
  });
  await line('burst');
  await page.evaluate(() => game.option('radio', 0));
  assert.equal(await page.evaluate(() => !!game.audio.radio.voice), false);
  await page.evaluate(() => {
    game.home();
    game.cfg.mode = 0;
    game.option('radio', 75);
    return game.launch({ watchConfig: { ...game.cfg, watch: 'campaign', operation: 0 } });
  });
  await line('joint');
  await verifyBank('mission');
  await shot('campaign');
  assert.deepEqual(await page.evaluate(() => [...game.audio.radio.cache.keys()].sort()), ['comms', 'dispatch', 'escort', 'mission']);
  await page.evaluate(() => {
    game.home();
    game.cfg.mode = 7;
    return game.launch();
  });
  await line('raid');
  await verifyBank('raid');
  await verifyBank('ops');
  await shot('raid');
  await page.evaluate(() => game.battleEvent({ type: 'bossStrike', pos: game.sim.boss.p }));
  await line('raidStrike');
  await page.evaluate(() => {
    game.home();
    game.cfg.mode = 6;
    return game.launch();
  });
  await line('contact');
  await verifyBank('escort');
  await shot('armada');
  await line('copyTwo');
  const result = await page.evaluate(() => {
    const { radio } = game.audio;
    game.home();
    return { voice: radio.voice, pending: radio.pending, active: radio.active, banks: [...radio.cache.keys()].sort() };
  });
  assert.deepEqual(result, { voice: null, pending: null, active: false, banks: ['comms', 'dispatch', 'escort', 'ops'] });
  assert.deepEqual(errors, []);
  console.log('OK: offline radio preview, pause, mute, campaign spectator, raid and armada');
} finally {
  await browser.close();
}
