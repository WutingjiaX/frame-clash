import { prepareWave, updateActives } from '../ui/relay.js';
import { tickSeconds as step } from '../simulation/clock.js';
import { FinisherCam } from '../finisherCam.js';
import { guide } from '../missionPilot.js';
import { updateBoard, standings } from '../spectator.js';
import { Sinking } from '../sinking.js';
import { Finale, finalBlow } from '../finale.js';
import { curtain } from '../fireworks.js';
import { recordDrive } from '../instruments.js';
import { smoothFrame } from '../online.js';

export function battleEvents(app, events) {
  if (app.sim.armada && app.sim.result?.sinking != null && !app.finale) {
    app.finale = new Sinking(app.sim, app.fx, app.sim.result.sinking, app.s, events);
    app.input.clear();
    app.ui.main.style.visibility = 'hidden';
    app.audio.stop();
    app.audio.finale('strike');
    return;
  }
  const blow = !app.sim.raid && finalBlow(app.sim, events);
  for (const event of events) {
    if (event === blow?.event) {
      app.finale = new Finale(app.sim, app.fx, blow, app.s);
      app.input.clear();
      app.ui.main.style.visibility = 'hidden';
      app.audio.stop();
      app.audio.finale('strike');
    } else if (!app.finale) app.battleEvent(event);
  }
}
export function battleEvent(app, event) {
  app.audio.radio?.event(event, app.sim);
  if (event.type === 'comms' || event.type === 'objective') {
    const alert = event.urgent,
      stage = event.type === 'objective';
    app.audio.pulse('sine', alert ? 980 : stage ? 660 : 525, alert ? 720 : 880, 0.129, 0.061);
    if (stage || alert) app.audio.pulse('sine', alert ? 760 : 986, alert ? 535 : 1180, 0.19, 0.054, 0.095);
    return;
  }
  if (event.type === 'evade' && event.a === app.sim.player && !app.sim.cfg.online && !app.sim.watching)
    app.evadeSlow = 0.19;
  if (event.type === 'damage' && (event.a?.isPlayer || event.b?.isPlayer) && event.heavy) app.optics.shock = 1;
  app.portraits.event(app, event);
  if (event.type === 'ult' && event.a === app.sim.player && !app.cockpit.active && !app.sim.watching) {
    app.ultimateView ??= new FinisherCam();
    app.ultimateView.start(event.a, event.name);
  }
  app.audio.cabin = app.cockpit.active;
  if (app.cockpit.active) app.cockpit.seat.event(event, app.sim.player);
  app.fx.event(event);
  const subject = app.sim.player;
  const watchedHit = (event.type === 'damage' && event.b === subject) ||
    (event.type === 'storyHit' && event.a === subject);
  const follow = app.sim.watching && !app.sim.wide &&
    (watchedHit || ['clash', 'unbind', 'beamClash', 'beamBreak'].includes(event.type));
  app.chase.event(event, follow ? subject : null);
  app.audio.event(event, app.sim);
  app.hud.event(event);
}
export function updateSim(app, dt) {
  const sim = app.sim;
  if (!sim || (app.ui.modal && !sim.cfg.online)) return;
  const over = !!sim.result,
    prior = sim.t,
    wallDT = dt;
  app.cockpit.sync(app);
  if (!sim.cfg.online) {
    // Scale wall time only. The simulation, replay and server tick stay fixed.
    let rate = sim.watching && !over ? app.rate : 1;
    if (app.evadeSlow > 0 && !over) {
      rate *= 1 - 0.62 * Math.min(1, app.evadeSlow / 0.125);
      app.evadeSlow = Math.max(0, app.evadeSlow - dt);
    }
    app.acc += Math.min(dt, 0.106) * rate;
    dt *= rate;
  }
  if (sim.cfg.online && !over) {
    smoothFrame(sim, dt);
    if (app.cockpit.active) app.cockpit.seat.step(sim.player, dt, sim.halt > 0 || sim.player.hitStop > 0);
  } else if (!over) {
    while (app.acc >= step && !sim.result) {
      const frozen = sim.halt > 0 || sim.player.hitStop > 0 || sim.cd > 0;
      let cmd = {};
      if (sim.mission && sim.watching && !sim.cd && sim.halt <= 0) cmd = guide(sim, sim.pilotFrame++, 'medals');
      if (sim.halt <= 0 && !sim.watching) {
        cmd = app.input.read();
        app.lastCmd = cmd;
      }
      if (sim.cfg.previewFinish) {
        const attack = sim.fleet ? { ex: sim.t >= 0.51 } : { melee: sim.t >= 0.37 };
        sim.step(step, {}, { 1: attack, 2: {} });
      } else sim.step(step, sim.tape ? sim.tape.frame(cmd) : cmd);
      if (sim.result) app.pilots.finish(sim);
      if (sim.cfg.driveTest) recordDrive(sim, step);
      app.acc -= step;
      app.battleEvents(sim.drain());
      if (sim.phase === 'draft') break;
      if (app.cockpit.active) app.cockpit.seat.step(sim.player, step, frozen);
    }
  } else {
    app.finishTime += dt;
    app.acc = 0;
  }
  // Stop the skeleton on contact. Keep the spark front and camera alive.
  const renderDT = over
    ? dt * 0.436
    : sim.cfg.online
      ? sim.halt > 0
        ? 0
        : dt
      : sim.halt > 0 || (sim.t - prior < dt * 0.55 && sim.cd === 0)
        ? sim.t - prior
        : dt;
  const particleDT = renderDT + (dt - renderDT) * 0.44;
  app.cockpit.sync(app);
  app.audio.drive(sim, app.cockpit.active);
  if (app.land.idx === 3 && !sim.mission) app.land.setEarthOrbit(sim.earthOrbit);
  if (app.finale) {
    const shot = app.finale;
    shot.cues(app.finishTime, app.audio);
    shot.draw(app.fx, sim, app.camera, app.finishTime);
    app.land.update(app.camera, shot.origin, app.t);
  } else {
    if (app.cockpit.active) app.cockpit.update(app, dt);
    else app.chase.update(sim, app.land, dt);
    app.campaignArt?.update(app, particleDT);
    const deck = app.cockpit.active ? app.cockpit : null;
    try {
      app.fx.update(sim, app.camera, particleDT, undefined, renderDT, deck);
    } finally {
      deck?.arms.restore();
    }
    if (!app.cockpit.active) app.chaseOcclusion();
    app.land.update(app.camera, sim.player.p, app.t);
  }
  app.renderBattle(dt);
  app.ultimateView?.draw(app, dt);
  app.hud.draw(sim, app.camera, dt);
  app.portraits.draw(app.hud, sim.watching ? wallDT : dt);
  if (sim.relay && sim.phase === 'draft') return prepareWave(app);
  if (sim.relay) updateActives(app);
  if (sim.watching && !app.finale) updateBoard(app.ui, sim);
  if (sim.result && (app.finishTime >= (app.finale ? app.finale.duration || curtain : 1.382) || app.finale?.skip)) {
    app.screen = 'result';
    app.ui.main.style.visibility = '';
    if (app.finale) app.audio.event({ type: 'end', result: sim.result }, sim);
    if (sim.cfg.previewFinish) app.ui.finishPreview();
    else if (sim.watching) standings(app.ui, sim);
    else app.ui.results(sim.result);
    app.hud.clear();
    app.audio.stop();
  }
}
export function chaseOcclusion(app) {
  for (const i of app.chase.hide ?? []) app.land.objects[i].visible = false;
}
