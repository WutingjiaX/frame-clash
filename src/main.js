import { PilotCutin } from './pilotCutin.js';
import { recordings } from './radio/recordings.js';
import { BattleBeds } from './battleBeds.js';
import arsenal from '../assets/arsenal.pcm.gz';
import { CampaignBoard } from './campaignUI.js';
import { PilotHub } from './pilotHub.js';
import { Loadout } from './outfit.js';
import { equip } from './auxiliary.js';
import { Pod, Mounted } from './moduleRig.js';
import { releaseContext } from './render/context.js';
import { WorldRenderer } from './render/pipeline.js';
import { T, clamp } from './common.js';
import { Terrain } from './terrain.js';
import { Cockpit } from './cockpit.js';
import { HUD } from './hud.js';
import { UI, $ } from './screens.js';
import { WeaponDemo } from './nuDemo.js';
import { Controls } from './input.js';
import { Sound } from './audio.js';
import { Online } from './online.js';
import { initialSettings } from './runtime/settings.js';
import { planBattle, enterBattle } from './runtime/session.js';
import { ResourceError, SceneResources } from './resources/pipeline.js';
import { battlefield } from './resources/catalog.js';
import { version as rapierVersion } from './rapier.js';
import * as hangar from './runtime/hangar.js';
import * as commands from './runtime/commands.js';
import * as tick from './runtime/tick.js';
import * as workshop from './runtime/workshop.js';
import { warmOnIntent } from './runtime/preload.js';
import { route } from './runtime/routes.js';
class Game {
  constructor() {
    const params = new URLSearchParams(location.search);
    Object.assign(this, initialSettings(params));
    this.screen = 'home';
    this.audio = new Sound(this.s, arsenal, BattleBeds, recordings);
    this.portraits = new PilotCutin();
    this.ui = new UI(this);
    this.input = new Controls(this);
    this.hud = new HUD(this);
    this.online = new Online(this);
    this.pilots = new PilotHub(this);
    this.board = new CampaignBoard(this);
    this.loadout = new Loadout(this);
    this.resources = new SceneResources(this);
    warmOnIntent(this);
    this.s.combatMotion = clamp(this.s.combatMotion, 0, 125);
    this.s.cabinMotion = clamp(this.s.cabinMotion, 0, 150);
    this.cockpit = new Cockpit();
    if (params.get('view') === 'cockpit' || params.get('cockpit') === '1') this.cockpitOverride = true;
    this.models = {};
    this.sources = {};
    this.draft = null;
    this.loadingAssets = false;
    this.importVersion = 0;
    this.renderer = new T.WebGLRenderer({
      canvas: $('view'),
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: __TEST__
    });
    this.renderer.info.autoReset = false;
    this.world = new WorldRenderer(this.renderer);
    this.optics = this.world.optics;
    const r = this.renderer;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.036;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFShadowMap;
    r.setClearColor(0, 0);
    this.camera = new T.PerspectiveCamera(34, innerWidth / innerHeight, 0.16, 1550);
    this.sim = null;
    this.rig = null;
    this.fx = null;
    this.land = null;
    this.lobbyLand = null;
    this.t = 0;
    this.last = performance.now();
    this.acc = 0;
    this.fps = 0;
    this.frames = 0;
    this.prevFPS = this.last;
    this.idleFrames = 0;
    this.busy = false;
    this.view = { yaw: -0.48, pitch: -0.033, zoom: 1 };
    this.orbit = { ...this.view };
    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.audio.weapons?.stop(this.audio.ctx.currentTime);
      this.audio.update();
    });
    document.addEventListener('fullscreenchange', () => this.resize());
    $('modelFiles').onchange = (e) => {
      const files = Array.from(e.target.files);
      e.target.value = '';
      if (files.length) this.loadFiles(files);
    };
    $('view').addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      if (this.screen === 'battle' && !this.ui.modal) this.command('pause');
      releaseContext(this);
      this.ui.toast('图形上下文暂时丢失，正在等待恢复。');
    });
    $('view').addEventListener('webglcontextrestored', () => {
      this.world.resetClock();
      this.bgDirty = true;
      this.lobbyLand?.refreshEnvironment();
      this.land?.refreshEnvironment();
      this.contextLost = false;
      this.last = performance.now();
      this.resize();
      this.ui.toast('图形上下文已恢复。');
    });
  }
  async open() {
    const params = new URLSearchParams(location.search);
    await this.resources.boot();
    this.home();
    this.last = performance.now();
    this.frame(this.last);
    $('loading').remove();
    this.restoring = true;
    this.restored = Promise.all([this.restoreModels(), this.pilots.restore()]).finally(() => {
      this.restoring = false;
      return route(this, params);
    });
  }
  resize() {
    if (this.contextLost) return;
    const c = this.camera;
    const w = innerWidth,
      h = innerHeight;
    c.aspect = w / Math.max(1, h);
    c.updateProjectionMatrix();
    const q = this.s.quality;
    this.world.resize(q, w, h, devicePixelRatio);
    this.bgDirty = true;
    this.input.padUI?.measure();
    this.hud.resize();
    this.setShadows(this.land);
    this.setShadows(this.lobbyLand);
    if (this.land && (this.screen === 'result' || (this.screen === 'battle' && this.ui.modal))) {
      this.renderBattle(0);
      if (this.screen === 'battle') this.hud.draw(this.sim, c, 0);
    }
  }
  setShadows(terrain) {
    this.world.shadows(terrain, this.s.quality);
  }
  home() {
    this.demo = null;
    this.screen = 'home';
    this.audio.stop();
    this.input.clear();
    this.releaseBattle();
    this.hud.clear();
    $('hud').hidden = true;
    $('backdrop').hidden = false;
    if (!this.lobbyLand) {
      this.lobbyLand = new Terrain(this.renderer, 0, true);
      this.setShadows(this.lobbyLand);
    }
    this.camera.clearViewOffset();
    this.camera.fov = 34;
    this.orbit = { yaw: -0.415, pitch: 0.032, zoom: 1 };
    this.orbit.snap = true;
    this.bgDirty = true;
    this.ui.lobby();
    this.modelView();
    this.lastCmd = {};
    this.ui.main.style.opacity = '';
  }
  modelView() {
    return hangar.modelView(this);
  }
  adjustView(dt) {
    return hangar.adjustView(this, dt);
  }
  renderLobby(dt) {
    return hangar.renderLobby(this, dt);
  }
  command(act, v, t) {
    return commands.command(this, act, v, t);
  }
  get cockpitOn() {
    return this.cockpitOverride ?? this.s.cockpit;
  }
  option(key, value) {
    return commands.option(this, key, value);
  }
  closeModal() {
    return commands.closeModal(this);
  }
  escape() {
    return commands.escape(this);
  }
  testDrive(slot, map) {
    return this.launch({ practice: { slot, map } });
  }
  // Adapter for existing replay tools. Runtime callers only pass named options.
  start(
    networkConfig = null,
    watchConfig = null,
    recoveryDrill = false,
    previewFinish = false,
    meleeDrill = null,
    practice = null,
    sortie = null
  ) {
    return this.launch({ networkConfig, watchConfig, recoveryDrill, previewFinish, meleeDrill, practice, sortie });
  }
  launch(request = {}) {
    const { networkConfig, watchConfig } = request;
    if (this.busy) return false;
    if (!networkConfig && this.restoring) {
      this.waitForStart = request;
      this.ui.toast('正在恢复上次装配的模型，读取完成后出击。', 60000);
      return;
    }
    if (!networkConfig && !watchConfig && this.pilots.saving) return;
    const plan = planBattle(this, request);
    this.audio.radio?.prime(plan.radioMode);
    return this.resources.enter(plan.resources, () => enterBattle(this, plan));
  }
  playDemo(take = 0) {
    const plan = battlefield({ ids: [this.cfg.slot], map: 2, drill: true });
    return this.resources.enter(
      plan,
      () => {
        this.demo = new WeaponDemo(this, take);
      },
      '准备实机演示'
    );
  }
  releaseBattle(settings) {
    this.world.reset();
    this.ultimateView?.clear();
    this.portraits.clear();
    this.evadeSlow = 0;
    this.cockpit.reset();
    this.world.release(this, settings);
    this.raidArt = null;
    this.campaignArt = null;
    this.fx = null;
    this.input.padUI = null;
    this.finale = null;
    this.ui.main.style.visibility = '';
    if (!settings?.keepTerrain) this.land = null;
    this.sim = null;
    this.chase = null;
  }
  renderBattle(dt) {
    this.world.draw(this, dt);
  }
  battleEvents(events) {
    return tick.battleEvents(this, events);
  }
  battleEvent(event) {
    return tick.battleEvent(this, event);
  }
  updateSim(dt) {
    return tick.updateSim(this, dt);
  }
  chaseOcclusion() {
    return tick.chaseOcclusion(this);
  }
  frame(now) {
    if (this.contextLost) {
      if (!this.stepping) this.raf = requestAnimationFrame((t) => this.frame(t));
      return;
    }
    const dt = Math.min(0.108, Math.max(0, (now - this.last) * 0.001));
    this.last = now;
    this.t += dt;
    if (++this.frames && now - this.prevFPS > 500) {
      this.fps = Math.round((1000 * this.frames) / (now - this.prevFPS));
      this.frames = 0;
      this.prevFPS = now;
    }
    this.input.poll();
    this.audio.tick();
    if (this.screen === 'home') this.renderLobby(dt);
    else if (this.screen === 'battle') {
      if (!this.ui.modal && !document.hidden && !this.stepping)
        this.world.budget.sample(dt, this.s.adaptive, this.world.clock.ms);
      this.updateSim(dt);
    } else if (this.screen === 'demo') this.demo.frame(dt);
    if (!this.stepping) this.raf = requestAnimationFrame((t) => this.frame(t));
  }
  dropDraft() {
    return workshop.dropDraft(this);
  }
  openModel(section) {
    return workshop.openModel(this, section);
  }
  prepareGroup(files) {
    return workshop.prepareGroup(this, files);
  }
  assignGroup(index, slot) {
    return workshop.assignGroup(this, index, slot);
  }
  importer(slot = this.cfg.slot) {
    return workshop.importer(this, slot);
  }
  equipGroup() {
    return workshop.equipGroup(this);
  }

  loadFiles(files) {
    return workshop.loadFiles(this, files);
  }
  calibrate(key, value, live) {
    return workshop.calibrate(this, key, value, live);
  }
  useModel() {
    return workshop.useModel(this);
  }
  removeModel() {
    return workshop.removeModel(this);
  }
  restoreModels() {
    return workshop.restoreModels(this);
  }
}
async function boot() {
  const params = new URLSearchParams(location.search);
  if (params.get('view') === 'zeta') {
    const { inspectZeta } = await import('./zeta/inspect.js');
    return inspectZeta(params);
  }
  const game = new Game();
  await game.open();
  if (__TEST__) {
    window.game = game;
    window.mxTest = { Pod, T, Mounted, equip, rapierVersion };
    window.ready = true;
  }
}
boot().catch((e) => {
  console.error(e);
  const panel = $('loading');
  if (!panel) return;
  panel.textContent =
    e instanceof ResourceError
      ? '机库资源读取中断，请检查网络后重试。'
      : /webgl|context/i.test(e.message)
        ? '3D 初始化失败，请启用 WebGL 2 和硬件加速。'
        : '游戏启动中断，本地存档已保留。';
  const retry = document.createElement('button');
  retry.textContent = '重新加载';
  retry.onclick = () => location.reload();
  panel.appendChild(retry);
});
