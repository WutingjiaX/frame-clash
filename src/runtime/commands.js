import { bindingPanel } from '../ui/bindings.js';
import { localSeats, validLevel } from '../pilotLevels.js';
import { seats } from '../simulation/match.js';
import { validCount, validSolo, switchTeamSizes } from '../formation.js';
import { debrief } from '../campaignUI.js';
import { setup, camera } from '../spectator.js';
import { RELAY } from '../content/modes.js';
import { RAID } from '../raidData.js';
import { ARMADA } from '../armada.js';
import { PI, units } from '../common.js';
import { $ } from '../screens.js';
import { aimHelmet } from '../nuPortrait.js';
import calibrationModel from '../../assets/calibration.glb';
import { save, options } from './settings.js';
import { restartPlan } from './session.js';

export function command(app, act, v, t) {
  const ui = app.ui,
    c = app.cfg;
  if (app.busy || (app.applyingGroup && act !== 'close')) return;
  if (app.audio.radio?.previewing && act !== 'radioDemo') app.audio.radio.stop();
  if (act !== 'audio' && act !== 'radioDemo') app.audio.ui(act);
  const renderHome = () => {
    if (app.screen === 'home' && !ui.modal) ui.lobby();
  };
  switch (act) {
    case 'outfit':
      if (app.screen === 'home' && !ui.modal) app.loadout.open();
      break;
    case 'mx':
      app.loadout.action(v, t);
      break;
    case 'nuDemo':
      if (v === 'start' && app.screen === 'home' && !ui.modal) {
        if (app.restoring) app.restored.then(() => app.command('nuDemo', 'start'));
        else app.playDemo();
      } else app.demo?.control(v);
      break;
    case 'campaign':
      if (ui.modal === 'match' || ui.modal === 'watch') ui.close();
      app.board.open(v);
      break;
    case 'op':
      app.board.action(v, t);
      break;
    case 'advance': {
      const s = app.sim;
      if (s?.mission && s.result?.win) app.board.open(debrief(s, app.pilots.profile).next?.id);
      else app.command('restart');
      break;
    }
    case 'watch':
      if (app.screen === 'home') setup(ui, v);
      break;
    case 'shuffle':
      setup(ui, null, true);
      break;
    case 'watchSize':
    case 'watchMap':
    case 'watchDiff': {
      const w = app.watchConfig;
      if (act === 'watchSize') {
        if ((v === 'blue' || v === 'red') && !validCount(+t)) break;
        if (v === 'solo' && !validSolo(+t)) break;
        w[v] = +t;
      }
      else if (act === 'watchDiff' && w.watch !== 'campaign') {
        if (!validLevel(+v)) break;
        for (const key of seats(w.watch, w)) w['ai_' + key] = +v;
      } else w[act === 'watchMap' ? 'map' : 'diff'] = +v;
      setup(ui);
      break;
    }
    case 'launchMatch':
      if (ui.modal === 'match') {
        app.closeModal();
        app.command('start');
      }
      break;
    case 'playWatch':
      if (ui.modal !== 'watch') break;
      if (app.restoring) {
        app.restored.then(() => {
          if (ui.modal === 'watch') app.command('playWatch');
        });
        break;
      }
      app.launch({ watchConfig: app.watchConfig });
      break;
    case 'lineup':
      app.home();
      setup(ui);
      break;
    case 'camera':
      if (app.sim?.watching && !app.sim.result) camera(app.sim, v);
      break;
    case 'rate':
      app.rate = app.rate === 4 ? 1 : app.rate * 2;
      ui.main.querySelector('[data-act="rate"]').textContent = app.rate + '×';
      break;
    case 'pilot':
      app.pilots.open(v);
      break;
    case 'online':
      app.online.open();
      break;
    case 'netLeave':
      app.online.action('leave');
      break;
    case 'slot':
      if (app.screen !== 'home' || ui.modal) return;
      if (!units[+v]) return;
      app.resources.enter(
        app.resources.hangar(+v),
        () => {
          c.slot = +v;
          if (c.enemy === c.slot) c.enemy = (c.slot + 1) % units.length;
          save('config', c);
          app.modelView();
          ui.lobby();
        },
        '装配 ' + units[+v].name
      );
      break;
    case 'start':
    case 'restart':
      if (app.sim?.cfg.online) {
        app.online.action('leave');
        break;
      }
      if (app.screen === 'home' && ui.modal) return;
      if (app.sim?.mission && !app.sim.watching) {
        app.board.launch();
        break;
      }
      app.launch(restartPlan(app));
      break;
    case 'hangar':
      if (app.loadout.trial) {
        app.loadout.returnToBench();
        break;
      }
      if (app.sim?.cfg.online) app.online.action('leave');
      else app.home();
      break;
    case 'pause':
      if (app.screen !== 'battle' || app.sim.result) return;
      app.input.clear();
      if (app.sim.cfg.online) ui.onlineMenu();
      else {
        app.audio.stop();
        ui.pause();
      }
      break;
    case 'resume':
      if (app.screen === 'battle') {
        app.input.clear();
        ui.close();
        app.audio.start();
        app.last = performance.now();
      }
      break;
    case 'match':
      ui.match();
      break;
    case 'config': {
      if (v === 'mode' && ![0, 3, ARMADA, RAID, RELAY].includes(+t)) break;
      if ((v === 'blue' || v === 'red') && !validCount(+t)) break;
      if (v === 'mode') switchTeamSizes(c, +t);
      if (v === 'diff') {
        if (!validLevel(+t)) break;
        for (const { key } of localSeats(c)) c['ai_' + key] = +t;
      } else c[v] = +t;
      if (c.mode < 2 && (v === 'blue' || v === 'red' || (v === 'mode' && +t === 0)))
        c.mode = c.blue > 1 || c.red > 1 ? 1 : 0;
      save('config', c);
      ui.match();
      break;
    }
    case 'close':
      app.closeModal();
      break;
    case 'help':
      if (app.screen === 'battle') {
        if (app.sim.result) break;
        app.input.clear();
        app.audio.stop();
      }
      ui.langPad = app.input.usingPad;
      ui.guide();
      break;
    case 'clashDrill':
      if (app.screen === 'home' && !app.restoring) {
        ui.close();
        app.launch({ practice: { kind: 'clash', slot: c.slot, map: c.map, far: v === 'beam' } });
      }
      break;
    case 'helpSwap':
      ui.langPad = !ui.langPad;
      ui.guide();
      break;
    case 'radioDemo': {
      if (!app.s.volume || !app.s.radio) {
        ui.toast('请调高游戏音量和战场无线电音量');
        break;
      }
      app.audio.unlock();
      if (!app.audio.radio) ui.toast('当前浏览器无法播放无线电');
      else {
        const button = document.querySelector('button[data-act="radioDemo"]');
        if (button) button.textContent = '连接中…';
        app.audio.radio.preview().then(played => {
          if (button) button.textContent = '试听';
          if (played === false) ui.toast('无线电载入失败，请检查音频资源');
        });
      }
      break;
    }
    case 'settings':
      ui.settingsPanel();
      break;
    case 'cutin':
      app.portraits.settings(ui);
      break;
    case 'bindings':
    case 'padmap':
      bindingPanel(ui, act==='padmap'?'xbox':v);
      break;
    case 'cockpit':
      if (app.screen === 'battle' && !ui.modal && !app.sim.result && !app.finale) {
        if (app.sim.watching && app.sim.wide) {
          camera(app.sim, app.sim.player.dead ? 'next' : app.sim.actors.indexOf(app.sim.player));
          app.option('cockpit', true);
        } else app.option('cockpit', !app.cockpitOn);
      }
      break;
    case 'toggle':
      app.option(v, v === 'cockpit' ? !app.cockpitOn : !app.s[v]);
      ui.settingsPanel();
      break;
    case 'quality':
      app.option('quality', +v);
      ui.settingsPanel();
      break;
    case 'restoreOptions':
      app.cockpitOverride = undefined;
      Object.assign(app.s, options);
      ui.cameraButton();
      app.resize();
      save('options', app.s);
      app.audio.update();
      ui.settingsPanel();
      break;
    case 'audio':
      if (app.s.volume) {
        app.prevVolume = app.s.volume;
        app.option('volume', 0);
      } else {
        app.option('volume', app.prevVolume || 54);
        app.audio.ui('on');
      }
      renderHome();
      if (ui.modal === 'settings') ui.settingsPanel();
      break;
    case 'fullscreen':
      try {
        const task = document.fullscreenElement
          ? document.exitFullscreen()
          : document.documentElement.requestFullscreen();
        task?.catch(() => ui.toast('浏览器没有允许全屏。'));
      } catch {
        ui.toast('当前浏览器未提供全屏接口。');
      }
      break;
    case 'model':
      if (app.restoring) {
        app.ui.toast('正在加载上次保存的模型…');
        app.restored.then(() => {
          if (app.screen === 'home' && !app.ui.modal) app.openModel();
        });
      } else app.openModel();
      break;
    case 'assign':
      app.assignGroup(+v, +t);
      break;
    case 'equipGroup':
      app.equipGroup();
      break;
    case 'pick':
      $('modelFiles').click();
      break;
    case 'tryModel':
      app.loadFiles([new File([calibrationModel], '校准训练机.glb', { type: 'model/gltf-binary' })]);
      break;
    case 'workSection':
      ui.model(v);
      break;
    case 'study':
      app.rig?.study?.select(v);
      break;
    case 'workView':
      if (v === 'head') ui.model('head');
      else if (v === 'detail') {
        ui.study = 'full';
        ui.model('detail');
      } else if (ui.workSection === 'detail') app.rig.study?.aim(v);
      else if (ui.workSection === 'head') aimHelmet(app.orbit, v);
      else Object.assign(app.orbit, { yaw: { front: 0, side: PI / 2, back: PI }[v], pitch: 0, zoom: 1 });
      break;
    case 'compareModel':
      if (app.draft) {
        app.compareModel = !app.compareModel;
        app.modelView();
        app.appear = 0;
        ui.model();
      }
      break;
    case 'cal':
      app.calibrate(v, +t);
      break;
    case 'preview':
      app.testing = !app.testing;
      ui.model();
      break;
    case 'toggleGuns':
      app.calibrate('weapons', !app.draft.opts.weapons);
      break;
    case 'detach':
      app.removeModel();
      break;
    case 'saveModel':
      if (!app.compareModel) app.useModel();
      break;
  }
}
export function option(app, key, value) {
  app.s[key] = value;
  if (key === 'cutin' && !value) app.portraits.clear();
  if (key === 'cockpit') {
    app.cockpitOverride = undefined;
    app.ui.cameraButton();
  }
  save('options', app.s);
  app.audio.update();
  const el = $('value-' + key);
  if (el) el.textContent = (key === 'zoom' ? Math.round(value * 100) : value) + '%';
  if (key === 'quality' || key === 'adaptive') app.resize();
}
export function closeModal(app) {
  if (app.ui.modal === 'draft') return;
  if (app.audio.radio?.previewing) app.audio.radio.stop();
  if (app.ui.modal === 'cutin') {
    app.ui.settingsPanel();
    return;
  }
  if (app.ui.modal === 'padmap' || app.ui.modal === 'bindings') {
    app.input.capture = null;
    app.input.clear();
    if(app.input.touch && app.screen==='battle' && document.getElementById('touch')) app.input.touchUI();
    app.ui.refreshMoveKeys();
    app.input.padGate = true;
    app.ui.settingsPanel();
    return;
  }
  if (app.ui.modal === 'pilot') {
    app.pilots.close();
    return;
  }
  if (app.ui.modal === 'outfit') {
    app.loadout.close();
    return;
  }
  if (app.ui.modal === 'online') {
    app.online.close();
    return;
  }
  if (app.ui.modal === 'group') {
    app.batch = null;
    app.applyingGroup = false;
    app.ui.toast('', 0);
  }
  if (app.ui.modal === 'model' || app.ui.modal === 'group') {
    if (app.ui.modal === 'model' && ['head', 'detail'].includes(app.ui.workSection))
      Object.assign(app.orbit, { yaw: -0.415, pitch: 0.032, zoom: 1, snap: true });
    app.ui.toast('', 0);
    app.testing = false;
    app.bgDirty = true;
    app.importVersion++;
    app.dropDraft();
    app.modelView();
  }
  if (app.screen === 'battle') {
    if (app.ui.modal === 'pause') app.command('resume');
    else if (app.sim.cfg.online) app.ui.onlineMenu();
    else app.ui.pause();
  } else if (app.screen === 'home') {
    app.ui.lobby();
    app.ui.main.style.opacity = '';
    app.ui.main.hidden = false;
  } else app.ui.close();
}
export function escape(app) {
  if (app.waitForStart) {
    app.waitForStart = false;
    app.ui.toast('', 0);
    return;
  }
  if (app.loadout.trial && !app.ui.modal) {
    app.loadout.returnToBench();
    return;
  }
  if (app.ui.modal) app.closeModal();
  else if (app.screen === 'result') app.command('hangar');
  else if (app.screen === 'battle') app.command('pause');
}
