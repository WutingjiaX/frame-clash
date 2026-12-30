import { prepareWave } from '../ui/relay.js';
import { levelFor, PERFECT } from '../pilotLevels.js';
import { HINU } from '../content/roster.js';
import { units, MARK42 } from '../common.js';
import { missionConfig, operations } from '../campaigns.js';
import { formation, fleetPilots } from '../formation.js';
import { createMatch } from '../simulation/create.js';
import { seats } from '../simulation/match.js';
import { VERSUS, TRAINING, ARMADA, RAID, RELAY, watchMode } from '../content/modes.js';
import { raidMap } from '../raidData.js';
import { broadcast } from '../spectator.js';
import { $ } from '../screens.js';
import { Terrain } from '../terrain.js';
import { microSurface } from '../nuSurface.js';
import { RaidArt } from '../raidArt.js';
import { FX } from '../effects.js';
import { Chase } from '../chase.js';
import { CampaignArt } from '../campaignArt.js';
import { enemyWaves } from '../content/relay.js';
import { stock } from '../modules.js';
import { battlefield } from '../resources/catalog.js';

// Resolve all player, spectator and practice variants before touching a live scene.
export function planBattle(
  app,
  { networkConfig, watchConfig, recoveryDrill, previewFinish, meleeDrill, practice, sortie }
) {
  const mx = app.loadout;
  const clashDrill = practice?.kind === 'clash' ? practice : null;
  const beamDrill = practice?.kind === 'beam' ? practice : null,
    driveTest = beamDrill || clashDrill ? null : practice;
  const config = { ...(networkConfig || watchConfig || app.cfg) };
  if (watchConfig) config.mode = watchMode(watchConfig);
  if (sortie)
    Object.assign(config, missionConfig(app.pilots.profile, sortie.mission), {
      slot: sortie.slot,
      diff: sortie.diff,
      kits: [mx.code(sortie.slot)]
    });
  else if (previewFinish)
    Object.assign(config, {
      mode: VERSUS,
      slot: HINU,
      enemy: 1,
      map: new URLSearchParams(location.search).get('map') === 'orbit' ? 3 : 0,
      previewFinish: true
    });
  else if (recoveryDrill)
    Object.assign(config, {
      mode: TRAINING,
      enemy: 3,
      diff: 1,
      map: new URLSearchParams(location.search).get('map') === 'orbit' ? 3 : 0,
      kits: [mx.code(config.slot), '000'],
      drill: 0,
      recoveryDrill: true
    });
  else if (clashDrill)
    Object.assign(config, {
      mode: TRAINING,
      slot: clashDrill.slot,
      enemy: clashDrill.slot,
      map: clashDrill.map,
      kits: ['000', '000'],
      drill: clashDrill.far ? null : 0,
      clashDrill
    });
  else if (beamDrill)
    Object.assign(config, {
      mode: TRAINING,
      slot: beamDrill.slot,
      map: beamDrill.map,
      enemy: 1,
      diff: 1,
      kits: [mx.code(beamDrill.slot), '000'],
      drill: null,
      beamDrill
    });
  else if (driveTest)
    Object.assign(config, {
      mode: TRAINING,
      ...driveTest,
      enemy: 1,
      diff: 1,
      drill: 2,
      driveTest,
      kits: [mx.code(driveTest.slot), '000']
    });
  else if (meleeDrill != null)
    Object.assign(config, {
      mode: TRAINING,
      slot: meleeDrill,
      enemy: 1,
      diff: 1,
      map: new URLSearchParams(location.search).get('map') === 'orbit' ? 3 : 0,
      kits: [mx.code(meleeDrill), '000'],
      drill: 0,
      meleeDrill
    });
  else if (mx.trial) Object.assign(config, { mode: TRAINING, kits: [mx.draft], drill: mx.drill });
  else if (config.mode === RELAY) config.kits = [watchConfig ? mx.cpu(config, 'slot') : mx.code(config.slot)];
  else if (watchConfig) config.kits = seats(config.watch, config).map((key) => mx.cpu(config, key));
  else if (!networkConfig) {
    config.kits = formation(config).map(({ key }) => (key === 'slot' ? mx.code(config.slot) : mx.cpu(config, key)));
  }
  if (!networkConfig && !watchConfig && !previewFinish) config.ratings = [app.pilots.profile.points.slice()];
  const autoMission = config.watch === 'campaign' ? operations[config.operation || 0] : null;
  if (autoMission) {
    Object.assign(config, missionConfig(app.pilots.profile, autoMission), { support: false });
    config.ratings = [Array(6).fill(0)];
  }
  const armada = config.mode === ARMADA;
  const raid = config.mode === RAID;
  if (raid) {
    config.map = raidMap;
    if (!networkConfig) {
      for (const {key} of formation(config)) config['ai_'+key] = levelFor(config,key);
      config.diff = config.bossRank ?? config.diff;
    }
  }
  if (armada) config.map = 3;
  const sector = null,
    map = (autoMission || sortie?.mission)?.id === 'reentry' ? 1 : armada ? 3 : config.map;
  const campaign = !!(autoMission || sortie);
  if (config.mode === RELAY) {
    config.relaySeed = Math.floor(Math.random() * 2 ** 31);
  }
  const ids = config.mode === RELAY ? [config.slot, ...enemyWaves(config.relaySeed).flat()] : campaign
    ? [config.slot]
    : armada
      ? fleetPilots(config)
      : config.watch
        ? seats(config.watch, config).map((k) => config[k])
        : formation(config).map(({ key }) => config[key]);
  if (config.drill === 3) ids.push(config.ally, config.other);
  // Include every seat's loadout. Online rooms can also hydrate another
  // pilot's kit from the first authoritative snapshot.
  const mounted = !!networkConfig || !!config.kits?.some((code) => code && code !== stock);
  const resources = battlefield({ ids, map, mode: config.mode, boss: config.boss, campaign, mounted });
  return {
    config,
    resources,
    radioMode: previewFinish ? null : campaign ? 'mission' : armada ? 'escort' : raid ? 'raid' : 'comms',
    networkConfig,
    autoMission,
    armada,
    map,
    sector,
    sortie,
    previewFinish,
    clashDrill,
    driveTest,
    beamDrill,
    meleeDrill,
    practice
  };
}

// Commit the transition only when every required model and the physics engine
// are ready. A failed fetch leaves the previous screen and simulation intact.
export function enterBattle(app, plan) {
  const {
    config,
    networkConfig,
    autoMission,
    armada,
    map,
    sector,
    sortie,
    previewFinish,
    clashDrill,
    driveTest,
    beamDrill,
    meleeDrill,
    practice
  } = plan;
  const mx = app.loadout;
  app.rate = 1;
  app.input.clear();
  app.audio.stop();
  const keepTerrain =
    !autoMission && !sortie && !app.sim?.mission && app.land?.idx === map && app.land.sector === sector;
  app.releaseBattle({ keepTerrain, nextBattle: true });
  app.ui.toast('', 0);
  $('toast').classList.remove('show');
  app.screen = 'battle';
  app.hud.reset();
  $('hud').hidden = false;
  $('backdrop').hidden = true;
  app.optics.velocity = app.optics.shock = 0;
  app.sim = createMatch(config, config.relaySeed);
  if (autoMission) {
    app.sim.watching = true;
    app.sim.cfg.watch = 'campaign';
    app.sim.pilotFrame = 0;
    app.sim.player.aiLevel = levelFor(config, 'slot');
    app.sim.readCommands = app.sim.player.aiLevel === PERFECT;
    Object.assign(app.sim.player, { badge: 'A', tint: '#64e4ff' });
  }
  if (previewFinish) {
    const [a, b] = app.sim.actors;
    app.sim.cd = 0;
    a.p.z = app.sim.fleet ? -21 : -7;
    b.p.z = 7;
    // A demonstration duel starts on the final exchange. The regular
    // pilot commands, hit detection and finish event drive the entire shot.
    b.hp = app.sim.fleet ? 225 : 400;
    a.target = b;
    b.target = a;
  }
  if (app.sim.watching) broadcast(app.ui, app.sim);
  else app.ui.battle();
  if (clashDrill) {
    const shot = units[config.slot];
    const key = (k) =>
      app.input.usingPad
        ? app.input.xbox.label(k)
        : { sub: 'U', ex: 'I', melee: 'K', awaken: 'Ctrl', dummy: 'T', fire: 'J' }[k];
    const beam = shot.sf || shot.pt30 ? key('ex') + ' 对炮　' : config.slot === MARK42 ? key('sub') + ' 对炮　' : '';
    app.ui.toast(
      '镜像练习　·　' +
        (clashDrill.far ? beam + key('fire') + ' 对射' : key('melee') + ' 拼刀　' + key('awaken') + ' 同步觉醒') +
        '　·　' +
        key('dummy') +
        ' 切换靶机',
      3300,
      true
    );
  }
  if (beamDrill && !app.cockpitOn && config.slot === HINU)
    app.ui.toast('光束试射　·　长按 J 蓄力　·　长按 U 六炮围猎　·　O 米加粒子炮', 3900, true);
  if (driveTest && !app.cockpitOn) app.ui.toast('动力试驾　·　W 加速，S 反推　·　按 0 回到起点', 2650);
  if (meleeDrill != null && !app.cockpitOn)
    app.ui.toast('近战练习　·　按住 K 连段　松开收招　T 切换靶机', 2450, true);
  if (!networkConfig && (!app.s.intro || mx.trial || practice || meleeDrill != null)) app.sim.cd = 0;
  app.pilots.launch(app.sim);
  if (!app.land) app.land = new Terrain(app.renderer, map, false, sector, !!(app.sim.odessa || app.sim.story));
  app.setShadows(app.land);
  if (app.sim.raid) app.raidArt = new RaidArt(app.land.scene, app.sim, microSurface);
  app.fx = new FX(app.land, networkConfig ? {} : app.models, app.raidArt);
  app.fx.quality = app.s.quality;
  app.chase = new Chase(app.camera, app.s);
  if (sortie || autoMission) app.campaignArt = new CampaignArt(app.land, app.sim);
  app.acc = 0;
  app.finishTime = 0;
  app.lastCmd = {};
  app.last = performance.now();
  app.audio.start(map, armada || !!app.sim.mission, plan.radioMode);
  if (app.sim.relay) prepareWave(app);
  return true;
}

export function restartPlan(app) {
  const sim = app.sim,
    cfg = sim?.cfg;
  return {
    watchConfig: sim?.watching ? app.watchConfig : null,
    recoveryDrill: !!cfg?.recoveryDrill,
    previewFinish: !!cfg?.previewFinish,
    meleeDrill: cfg?.meleeDrill,
    practice: cfg?.clashDrill || cfg?.driveTest || cfg?.beamDrill
  };
}
