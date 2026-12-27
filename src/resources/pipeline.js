import { prepareCoating } from '../nuSurface.js';
import { prepareProbe } from '../reflections.js';
import { foundryNames, foundryReady, prepareFoundry } from '../foundry.js';
import { prepareNu, readyNu } from '../nuModel.js';
import { physics } from '../rapier.js';
import { detailReady } from '../detail.js';
import { prepareBoss } from '../raidCutin.js';
import { watchDownloads, streaming } from './bytes.js';
import { hangarAssets } from './catalog.js';
import { stock } from '../modules.js';
import nu from '../../assets/hi-nu.glb.gz';

export class ResourceError extends Error {}
function showBytes(el) {
  let last = '';
  return watchDownloads((bytes) => {
    const label = bytes ? '已读取 ' + (bytes / 1048576).toFixed(1) + ' MB' : '';
    if (label !== last) {
      last = label;
      el.textContent = label;
    }
  });
}
let nuTask;
const ready = (k) => (k === 'hi-nu' ? readyNu() : foundryReady(k));
const load = (k) =>
  k === 'hi-nu'
    ? (nuTask ??= prepareNu(nu).finally(() => {
        nuTask = null;
      }))
    : prepareFoundry([k]);

// The loader is the only async boundary between the UI and the simulation.
// Gameplay, input sampling and replay steps never depend on network timing.
export class SceneResources {
  constructor(game) {
    this.game = game;
    this.prepared = new Set();
  }
  async boot() {
    if (!streaming) {
      try {
        await load('hi-nu');
      } catch (e) {
        console.warn('海牛资源无法读取，启用备用机体', e);
        await load('nu_reserve');
      }
      await Promise.all([prepareFoundry(foundryNames), detailReady]);
      return;
    }
    const panel = document.getElementById('loading'),
      el = panel.querySelector('[data-phase]');
    const bar = panel.querySelector('progress'),
      stop = showBytes(panel.querySelector('small'));
    const plan = this.hangar();
    bar.max = plan.kits.length + 3;
    let surfaces = 0;
    const progress = () => {
      bar.value = plan.kits.filter(ready).length + surfaces;
    };
    const light = () => {
      surfaces++;
      progress();
    };
    try {
      await Promise.all([
        prepareProbe(0).then(light),
        prepareCoating().then(light),
        this.prepare(plan, (msg) => {
          el.textContent = msg;
          progress();
        })
      ]);
      el.textContent = '正在点亮机库…';
      bar.value = bar.max;
      await new Promise((resolve) => requestAnimationFrame(resolve));
    } catch (cause) {
      throw new ResourceError('Hangar resources failed', { cause });
    } finally {
      stop();
    }
  }
  hangar(id = this.game.cfg.slot, workshop = false) {
    return { kits: hangarAssets(id, workshop || this.game.loadout.code(id) !== stock) };
  }
  async prepare(plan, report) {
    if (!streaming) return;
    const { game } = this,
      tasks = [];
    const key = this.key(plan);
    const missing = plan.kits.filter((k) => !ready(k));
    let done = 0;
    const status = () => {
      if (report) report(done < missing.length ? '正在装配模型　' + done + ' / ' + missing.length : '正在准备场景…');
    };
    status();
    for (const k of missing)
      tasks.push(
        load(k).then(() => {
          done++;
          status();
        })
      );
    if (plan.battle) {
      tasks.push(physics(), detailReady, prepareProbe(plan.probe));
      // The synth is usable immediately. Stream the sample bank alongside
      // the scene instead of holding a whole multiplayer room for audio.
      game.audio.prepare();
      if (game.s.cutin) {
        tasks.push(game.portraits.preload(plan.pilots));
        if (plan.boss != null) tasks.push(prepareBoss(plan.boss));
      }
    }
    await Promise.all(tasks);
    if (plan.battle) this.prepared.add(key);
  }
  key(plan) {
    return (
      (this.game.s.cutin ? 'portraits:' : '') +
      plan.kits.join('/') +
      '#' +
      (plan.probe ?? '-') +
      '/' +
      (plan.boss ?? '-') +
      ':' +
      (plan.pilots || []).join(',')
    );
  }
  has(plan) {
    return !streaming || (plan.kits.every(ready) && (!plan.battle || this.prepared.has(this.key(plan))));
  }
  // Run synchronously for portable builds and resident assets. In particular,
  // pausing and restarting a room shouldn't add an extra simulation tick.
  enter(plan, proceed, title = '准备出击') {
    if (this.has(plan)) return proceed();
    return this.transition(plan, proceed, title);
  }
  async transition(plan, proceed, title) {
    const g = this.game;
    if (g.busy) return false;
    g.busy = true;
    g.input.clear();
    const panel = document.createElement('div');
    panel.id = 'stream-layer';
    panel.setAttribute('role', 'status');
    panel.innerHTML =
      '<div><small>FRAME CLASH</small><strong></strong><progress></progress><span></span><em></em></div>';
    panel.querySelector('strong').textContent = title;
    const bar = panel.querySelector('progress'),
      status = panel.querySelector('span'),
      rate = panel.querySelector('em');
    const timer = setTimeout(() => document.body.appendChild(panel), 145);
    const stop = showBytes(rate);
    const end = () => {
      stop();
      clearTimeout(timer);
      panel.remove();
      g.busy = false;
      g.input.clear();
      g.last = performance.now();
    };
    try {
      await this.prepare(plan, (msg) => {
        status.textContent = msg;
        bar.max = plan.kits.length + 1;
        bar.value = plan.kits.filter(ready).length;
      });
    } catch (e) {
      end();
      console.warn('场景资源无法加载', e);
      const missing = e.status === 404 || /dynamically imported module|module script|module load/i.test(e.message);
      g.ui.toast(missing ? '资源版本可能已更新，刷新页面后重试。' : '资源下载中断，已保留当前画面。请重试。', 4500);
      return false;
    }
    end();
    return proceed();
  }
}
