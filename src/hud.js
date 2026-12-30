import { WeaponBoard } from './hud/weaponBoard.js';
import { CombatMeter, combatPanel } from './hud/combatStats.js';
import { transmission } from './hud/radio.js';
import { raidHUD } from './raidHUD.js';
import { missionHUD, opening } from './campaignHUD.js';
import { canopy } from './canopy.js';
import { instruments } from './instruments.js';
import { fleetHUD, damagePanel } from './tactical.js';
import { clamp, sat, damp, smoothstep, TAU } from './common.js';
import { centerOf } from './simulation/rules.js';
import { lime, cyan, red, white, type, font } from './hud/style.js';
import * as telemetryView from './hud/telemetry.js';
import * as arsenalView from './hud/arsenal.js';
import * as targetsView from './hud/targets.js';
import * as feedbackView from './hud/feedback.js';

export class HUD {
  constructor(app) {
    this.app = app;
    this.el = document.getElementById('hud');
    this.ctx = this.el.getContext('2d');
    this.resize();
    this.reset();
  }
  reset() {
    this.weaponBoard?.hide();
    this.weaponBoard = new WeaponBoard();
    this.combatMeter = new CombatMeter();
    this.mxHint = '';
    this.mxUntil = 0;
    this.warnAt = 0;
    this.scanAt = 0;
    this.threat = null;
    this.time = 0;
    this.damage = [];
    this.note = '';
    this.noteT = 0;
    this.alertT = 0;
    this.special = '';
    this.hitT = 0;
    this.redT = 0;
    this.impactFrom = 0;
    this.kick = 0;
    this.health = 1;
    this.lockT = 0;
    this.flash = 0;
    this.showGuide = 8.4;
    this.bigMsg = '';
    this.bigTime = 0;
    this.cutT = 0;
    this.ready = this.cutReady = false;
    this.endTime = 0;
  }
  resize() {
    const pixel = Math.min(window.devicePixelRatio, 2);
    this.el.width = Math.ceil(innerWidth * pixel);
    this.el.height = Math.ceil(innerHeight * pixel);
    const scale = this.app.input.touch
      ? clamp(Math.min(innerWidth, innerHeight) / 620, 0.6, 1)
      : clamp(Math.min(innerHeight / 850, innerWidth / 1400), 0.45, 2.8);
    this.w = innerWidth / scale;
    this.h = innerHeight / scale;
    this.scale = scale;
    this.ctx.setTransform(scale * pixel, 0, 0, scale * pixel, 0, 0);
  }
  clear() {
    this.weaponBoard.hide();
    this.ctx.clearRect(0, 0, this.w, this.h);
  }
  text(str, x, y, size, color = white, align = 'left', face = font, weight = 600, out = 0, max = 500) {
    const c = this.ctx;
    c.font = weight + ' ' + size + 'px ' + face;
    c.textBaseline = 'middle';
    c.textAlign = align;
    c.fillStyle = color;
    if (out) {
      c.strokeStyle = 'rgba(2,9,19,.81)';
      c.lineJoin = 'round';
      c.lineWidth = out;
      c.strokeText(str, x, y, max);
    }
    c.fillText(str, x, y, max);
  }
  rect(x, y, w, h, color) {
    const c = this.ctx;
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  line(x, y, X, Y, color, width = 1) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  poly(points, color, stroke = false, w = 1) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    if (stroke) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  bar(x, y, w, h, color, s = h * 0.34) {
    this.poly([x + s, y, x + w + s, y, x + w, y + h, x, y + h], color);
  }
  arc(x, y, r, col, width = 2, start = 0, end = TAU) {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, r, start, end);
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }
  disc(x, y, r, col) {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = col;
    c.fill();
  }
  project(p, cam) {
    const pos = p.clone().project(cam),
      behind = pos.z >= 1;
    return {
      x: (1 + (behind ? -1 : 1) * pos.x) * this.w * 0.5,
      y: (1 - (behind ? -1 : 1) * pos.y) * this.h * 0.5,
      behind
    };
  }
  message(s, t = 1.1, color = lime) {
    this.note = s;
    this.noteT = t;
    this.noteCol = color;
  }
  event(e) {
    return feedbackView.event(this, e);
  }
  background(a, cam) {
    return telemetryView.background(this, a, cam);
  }
  info(sim) {
    return telemetryView.info(this, sim);
  }
  recoveryPrompt(a, sim, base) {
    return telemetryView.recoveryPrompt(this, a, sim, base);
  }
  mateOffset(sim) {
    return telemetryView.mateOffset(this, sim);
  }
  modules(a, sim) {
    return arsenalView.drawModules(this, a, sim);
  }
  weaponRows(a) {
    return arsenalView.weaponRows(this, a);
  }
  awakening(a, cabin) {
    return arsenalView.awakening(this, a, cabin);
  }
  weapons(a) {
    return arsenalView.weapons(this, a);
  }
  mobileInfo(sim, cam, pad) {
    return telemetryView.mobileInfo(this, sim, cam, pad);
  }
  radar(sim, cam, x, y) {
    return targetsView.radar(this, sim, cam, x, y);
  }
  marker(a, b, sim, cam) {
    return targetsView.marker(this, a, b, sim, cam);
  }

  messages(sim, cam, dt) {
    return feedbackView.messages(this, sim, cam, dt);
  }
  // Keep text off the reticle and the central recovery controls. Stack
  // the two readouts over the radar when the next round is already inbound.
  bearingCue(theta, word, color, eta, amount, stacked) {
    return targetsView.bearingCue(this, theta, word, color, eta, amount, stacked);
  }
  targeting(sim) {
    return targetsView.targeting(this, sim);
  }
  finishShot(sim, shot) {
    return feedbackView.finishShot(this, sim, shot);
  }
  draw(sim, cam, dt) {
    const slot = this.drawFrame(sim, cam, dt);
    if (slot && !this.cutT) this.weaponBoard.update(this.app.ui.main, sim.player, slot);
    else this.weaponBoard.hide();
  }
  drawFrame(sim, cam, dt) {
    this.ctx.clearRect(0, 0, this.w, this.h);
    if (this.app.finale) return this.finishShot(sim, this.app.finale);
    const a = sim.player;
    this.time += dt;
    for (const k of ['cutT', 'hitT', 'redT', 'lockT', 'flash', 'noteT', 'kick', 'alertT', 'bigTime'])
      this[k] = Math.max(0, this[k] - dt);
    this.health = damp(this.health, a.hp / a.max, 3.27, dt);
    const cabin = this.app.cockpit?.active;
    if (sim.mission && sim.cd > 0) return opening(this, sim, cabin);
    if (sim.story?.scene && !sim.result) return missionHUD(this, sim, cam, cabin);
    if (!cabin) this.background(a, cam);
    if (sim.result) {
      this.endTime += dt;
      const u = smoothstep(this.endTime, 0, 0.46),
        v = (sim.watching && !sim.mission && !sim.raid) || sim.result.win;
      this.rect(0, 0, this.w, u * 68, '#040b16ec');
      this.rect(0, this.h - 68 * u, this.w, u * 68, '#040b16ec');
      this.text(
        sim.mission ? (v ? 'CLEAR' : 'FAILED') : sim.result.draw ? 'DRAW' : v ? 'FINISH' : 'DOWN',
        this.w / 2,
        38,
        31,
        v ? lime : red,
        'center',
        type,
        700,
        3
      );
      return;
    }
    const meter = this.combatMeter.sample(sim);
    if (cabin) canopy(this, sim, cam, dt);
    else {
      if (sim.wide && sim.cd < 0.68) this.marker(a, a, sim, cam);
      if (sim.cd < 0.68)
        for (const b of sim.actors)
          if (!b.dead && !b.retire && a !== b && b !== a.target) this.marker(a, b, sim, cam);
      if (sim.cd < 0.68 && a.target && !a.target.dead && !sim.odessa?.locked) this.marker(a, a.target, sim, cam);
      if (sim.watching) {
        if (sim.raid) raidHUD(this, sim, cam);
        if (sim.mission && !sim.wide) missionHUD(this, sim, cam, cabin);
        this.mobileAlert = 80 / this.scale;
        this.mobileLine = this.h - 116 / this.scale;
        this.messages(sim, cam, dt);
        const slot = combatPanel(this, sim, meter, cabin);
        transmission(this, sim);
        return slot;
      }
      const pad = this.app.input.padUI;
      if (pad) {
        const { top, bottom } = pad.geometry;
        this.mobileLine = this.w < this.h ? this.h - (bottom + 14) / this.scale : this.h - 26 / this.scale;
        this.mobileAlert = (top + 76) / this.scale;
        this.mobileInfo(sim, cam, pad);
      } else {
        this.info(sim);
        if (!sim.odessa?.locked && !sim.story?.restricted && (!sim.entry?.solo || sim.entry.ground)) {
          this.weapons(a);
          this.modules(a, sim);
          this.radar(sim, cam);
        }
      }
      if (!pad) {
        if (sim.armada) fleetHUD(this, sim, cam);
        if (sim.cfg.driveTest) instruments(this, sim);
        damagePanel(this, a, sim);
      }
      if (!sim.odessa?.locked && !sim.story?.restricted) this.targeting(sim);
      this.messages(sim, cam, dt);
    }
    if (sim.raid) raidHUD(this, sim, cam);
    this.app.ultimateView?.frame(this);
    if (!sim.cd && !sim.watching && !sim.story?.restricted && !sim.entry?.solo && !sim.odessa?.locked)
      this.awakening(a, cabin);
    if (sim.mission) missionHUD(this, sim, cam, cabin);
    if (sim.core) {
      const core = this.project(centerOf(sim.core, 7.5), cam);
      if (!core.behind && core.y > 95 && core.y < this.h - 135)
        this.text('◇ 能源核心', core.x, core.y, 14, cyan, 'center', font, 700, 3);
      const armed = sim.actors.reduce(
        (soonest, enemy) =>
          !enemy.dead && enemy.fuse > 0 && (!soonest || enemy.fuse < soonest.fuse) ? enemy : soonest,
        null
      );
      if (armed) {
        const y = this.app.input.touch ? this.mobileAlert + 32 : 174;
        this.bar(this.w / 2 - 127, y - 17, 246, 34, '#591324ec');
        this.text(`⚠ 自爆倒计时 ${armed.fuse.toFixed(1)}s　撤出红圈`, this.w / 2, y, 16, white, 'center', font, 700);
      }
    }
    const slot = combatPanel(this, sim, meter, cabin);
    transmission(this, sim);
    if (this.cutT > 0) this.rect(0, 0, this.w, this.h, 'rgba(3,11,20,' + sat(this.cutT / 0.16) + ')');
    return slot;
  }
}
