import { sector } from '../flightData.js';
import { fleetEdge, shipSight, shipsRadar, targetPart } from '../tactical.js';
import { tracking } from '../wear.js';
import { V, clamp, sat, TAU } from '../common.js';
import { canAim, facing, centerOf } from '../simulation/rules.js';
import { downLabel, total, groundedPose } from '../knockdown.js';
import { lime, cyan, red, orange, silver, white, dark, type, digit, font, half } from './style.js';
export function radar(hud, sim, cam, x = hud.w - 113, y = 112) {
  const a = sim.player,
    r = 73,
    c = hud.ctx;
  hud.disc(x, y, r, '#07172eb0');
  hud.arc(x, y, r, '#cfefff96', 1.2);
  hud.arc(x, y, r - 4, '#b2e4ff42', 1);
  hud.arc(x, y, r * 0.51, '#d1f2ff4a', 1.2);
  for (let i = 0; i < 24; i++) {
    const v = (i / 24) * TAU,
      dx = Math.cos(v),
      dy = Math.sin(v);
    hud.line(
      x + dx * r,
      y + dy * r,
      x + dx * (r - (i % 6 ? 3 : 10)),
      y + dy * (r - (i % 6 ? 3 : 10)),
      '#dff5ffa8',
      i % 6 ? 1 : 2
    );
  }
  const f = cam.getWorldDirection(V());
  f.y = 0;
  f.normalize();
  const rr = V(-f.z, 0, f.x);
  if (sim.core) {
    const offset = sim.core.p.clone().sub(a.p),
      dot = V(offset.dot(rr) * 0.54, -offset.dot(f) * 0.54).clampLength(0, r - 7),
      cx = x + dot.x,
      cy = y + dot.y;
    hud.poly([cx, cy - 8, cx + 7, cy, cx, cy + 8, cx - 7, cy], cyan, true, 3);
    for (const [name, dx, dz] of [
      ['北', 0, 1],
      ['东', -1, 0],
      ['南', 0, -1],
      ['西', 1, 0]
    ]) {
      const direction = V(dx, 0, dz);
      hud.text(
        name,
        x + direction.dot(rr) * (r + 8),
        y - direction.dot(f) * (r + 8),
        12,
        sim.bearings.includes(name) ? orange : silver,
        'center',
        font,
        700,
        3
      );
    }
  }
  hud.poly([x - 39, y - 58, x + 39, y - 58, x, y], '#8ae6ff1c');
  hud.poly([x, y - 9, x + 6, y + 6, x, y + 3, x - 6, y + 6], cyan);
  const radarScale = sim.armada ? r / (sim.edge + 40) : 0.54;
  if (sim.raid) {
    const q = sim.boss.p.clone().sub(a.p),
      pt = V(q.dot(rr) * radarScale, -q.dot(f) * radarScale).clampLength(10, r - 8);
    hud.disc(x + pt.x, y + pt.y, 6, red);
    hud.arc(x + pt.x, y + pt.y, 9, white, 1.5);
  }
  if (sim.armada) shipsRadar(hud, sim, f, rr, x, y, r, radarScale);
  if (sim.fleet)
    for (const u of sim.fleet.units) {
      if (u.dead || u.ship) continue;
      const p = u.p.clone().sub(a.p);
      if (p.lengthSq() > 12100) continue;
      hud.disc(x + p.dot(rr) * radarScale, y - p.dot(f) * radarScale, 1.85, u.team ? '#ff8c79ba' : '#6eeaffb0');
    }
  for (const p of sim.actors) {
    if (p.dead || p === a) continue;
    const q = p.p.clone().sub(a.p),
      k = radarScale,
      pt = V(q.dot(rr) * k, -q.dot(f) * k).clampLength(10, r - 5);
    const x1 = pt.x + x,
      y1 = pt.y + y;
    hud.disc(x1, y1, 5, p.team ? red : cyan);
    if (p === a.target) hud.arc(x1, y1, 8.2, white, 1.6);
  }
}
export function marker(hud, a, b, sim, cam) {
  if (b.port && sim.raid) return;
  if (b.port) return shipSight(hud, a, b, sim, cam);
  const height = groundedPose(b);
  const lock = !sim.wide && b === a.target,
    { x, y, behind } = hud.project(centerOf(b, 4.1 - height * 1.99), cam),
    d = a.p.distanceTo(b.p);
  if (behind || x < 15 || x > hud.w - 15 || y < 12 || y > hud.h - 20) {
    if (lock && sim.armada) return fleetEdge(hud, a, b, sim, cam);
    const dx = x - hud.w / 2,
      dy = y - hud.h / 2;
    const u = clamp(1 / Math.max(Math.abs(dx) / (hud.w * 0.459), Math.abs(dy) / (hud.h * 0.381)), 0.000001, 1);
    const X = hud.w / 2 + dx * u,
      Y = hud.h / 2 + dy * u,
      theta = Math.atan2(dy, dx),
      c = hud.ctx;
    c.save();
    c.translate(X, Y);
    c.rotate(theta);
    hud.poly([10, 0, -8, -9, -4, 0, -8, 9], b.tint || (b.team ? red : cyan));
    c.restore();
    return;
  }
  const top = hud.project(centerOf(b, 8 - height * 2.66), cam);
  const px = Math.max(28, Math.hypot(top.x - x, top.y - y)),
    w = lock ? 145 : 101,
    c = hud.ctx;
  const obstructed = lock && !sim.line(a, b),
    melee = d <= a.st.reach * (a.st.sword && a.awake ? 1.35 : 1);
  const rotating = lock && !canAim(a, b);
  const color = b.tint || (!b.team ? cyan : rotating ? '#b5cbe0' : obstructed ? '#e5dacc' : melee ? orange : red);
  if (!sim.mission && !lock && !sim.wide && sim.actors.length > 6) {
    // Keep the current sight prominent in a crowd. A short colored bar
    // still shows the side and health of every other visible pilot.
    const y1 = clamp(top.y - 12, 68, hud.h - 86);
    hud.bar(x - 18, y1 - 2, 36, 7, dark);
    hud.rect(x - 16, y1, 32 * sat(b.hp / b.max), 3, color);
    if (b.badge) hud.text(b.badge, x, y1 - 10, 12, color, 'center', type, 700, 3);
    return;
  }
  const near = px > 109;
  const radius = clamp(px * 0.97 + 13, 42, 122) + hud.lockT * 123;
  if (lock) {
    c.save();
    c.translate(x, y);
    c.rotate(hud.lockT * 2.14);
    if (obstructed) c.setLineDash([5, 6]);
    if (!near) hud.arc(0, 0, radius, '#20130b66', 2.6);
    if (!near) hud.arc(0, 0, radius, '#fffef5ab', 1.16);
    for (let j = 0; j < 4; j++) {
      if (near && j % 2 === 1) {
        c.rotate(half);
        continue;
      }
      hud.arc(0, 0, radius - 1.8, '#260e1582', 5.56, -0.397, 0.397);
      hud.arc(0, 0, radius - 1.8, color, 3.56, -0.398, 0.398);
      hud.poly([radius - 10, 0, radius + 4, -5.3, radius + 4, 5.3], color);
      hud.line(radius + 9, 0, radius + 15, 0, white, 1.6);
      c.rotate(half);
    }
    c.restore();
    const below = near ? Math.min(hud.h - 150, hud.project(centerOf(b, 0.1), cam).y + 18) : y + radius + 15;
    hud.bar(x - 31, below - 10, 57, 21, '#021021cf');
    hud.text(Math.floor(d) + ' m', x, below + 1, 16, white, 'center', type, 700);
    const rear = melee && facing(b, a) > 1.88;
    if (obstructed || rotating || melee || d > a.st.range) {
      hud.text(
        obstructed
          ? '掩体遮挡'
          : d > tracking(a)
            ? '超出锁定距离'
            : rotating
              ? '转向中'
              : rear
                ? '背击机会'
                : melee
                  ? '格斗距离'
                  : '射程外',
        x,
        below + 25,
        14,
        obstructed ? white : orange,
        'center',
        font,
        700,
        3
      );
    }
    if (hud.hitT > 0 && hud.hitTarget === b)
      for (let i = 0; i < 4; i++) {
        const ax = Math.cos(i * half + 0.789),
          ay = Math.sin(i * half + 0.789);
        const t = sat(hud.hitT / 0.164),
          inner = 8 + 13 * t * t,
          outer = inner + (11 + 11 * hud.hitPower) * Math.sqrt(t);
        hud.line(x + ax * inner, y + ay * inner, x + ax * outer, y + ay * outer, '#231006bd', 6);
        hud.line(x + ax * inner, y + ay * inner, x + ax * outer, y + ay * outer, hud.hitColor, 3.4);
      }
  }
  const yy = clamp(near ? top.y - 42 : y - (lock ? radius : px) - 39, 70, hud.h - 114);
  if (!b.exposed && !b.broken) targetPart(hud, a, b, cam, x, yy, lock);
  if (lock && b.down) {
    hud.text(downLabel(b) + '  ' + b.fall.toFixed(1) + ' s', x, yy - 15, 16, cyan, 'center', font, 700, 3);
    hud.bar(x - w / 2 - 3, yy + 31, w * sat(b.fall / total), 4, cyan);
  } else if (lock && b.exposed && !b.broken)
    hud.text('问题暴露  +15%  ' + b.exposed.toFixed(1) + 's', x, yy - 15, 16, orange, 'center', font, 700, 3);
  hud.bar(x - w / 2 - 3, yy - 3, w, 27, '#041025d6', 7);
  hud.text(
    b.badge || (b.ace ? 'ACE' : b.team ? (sim.cfg.online ? '敌' : 'CPU') : '友'),
    x - w / 2 + 9,
    yy + 11,
    13,
    color,
    'left',
    type,
    700,
    0,
    22
  );
  hud.text(
    b.pilot || hud.app.ui.name(b.id),
    x - w / 2 + 35,
    yy + 11,
    lock ? 15 : 13,
    white,
    'left',
    font,
    600,
    0,
    lock ? 73 : 58
  );
  if (lock) hud.text(b.hp, x + w / 2 - 5, yy + 11, 15, silver, 'right', type, 700);
  hud.bar(x - w / 2 - 3, yy + 24, w, 6, '#111b2e87');
  hud.bar(x - w / 2 - 3, yy + 24, (w * b.hp) / b.max, 6, b.tint || (b.team ? red : cyan));
  if (lock && (b.heat > 0 || b.broken)) {
    hud.bar(x - w / 2 - 3, yy + 31, w, 5, '#121621c9');
    hud.bar(
      x - w / 2 - 3,
      yy + 31,
      w * (b.broken ? b.broken / b.st.breakTime : b.heat / b.st.stability),
      5,
      b.broken ? lime : orange
    );
    if (b.broken) hud.text('失衡  ×1.3', x, yy - 14, 18, lime, 'center', font, 700, 4);
  }
}
export function bearingCue(hud, theta, word, color, eta, amount, stacked) {
  const x = hud.w * 0.861,
    y = hud.h * (stacked ? (eta ? 0.121 : 0.081) : 0.104),
    c = hud.ctx;
  const tint = color === red ? '#ffb3a4' : '#ffda8a';
  hud.rect(x - 106, y - 13, 212, 26, color === red ? '#420f19f2' : '#321904f2');
  hud.rect(x - 106, y + 12, 212 * (eta ? sat(eta / 0.49) : 1), 2, color);
  c.save();
  c.translate(x - 89, y);
  c.rotate(theta);
  hud.poly([8, 0, -6, -6, -3, 0, -6, 6], tint);
  c.restore();
  hud.text(word, x - 71, y, 15, tint, 'left', font, 700, 0, eta ? 167 : 97);
  if (amount) hud.text('−' + amount, x + 95, y, 16, white, 'right', digit, 700, 0, 67);
}
export function targeting(hud, sim) {
  const a = sim.player,
    c = hud.ctx;
  if (a.dead || sim.cd) return;
  if (
    !a.bladeBind &&
    (a.riposte || a.bindTime || a.pursueTime) &&
    !(a.escapeWindow && !a.escapeCD) &&
    !a.stun &&
    !a.down
  ) {
    const input = hud.app.input,
      x = hud.w * 0.5,
      y = input.touch ? hud.mobileLine - 60 : hud.app.cockpit?.active ? hud.h * 0.646 : hud.h - 148;
    const key = (k, label) => (input.usingPad ? input.xbox.label(k) : input.bindings?.label(k) ?? label);
    const dash = key('dash', 'Shift'),
      blade = key('melee', 'K'),
      gun = key('fire', 'J');
    const [prompt, ratio] = a.bindTime
      ? [a.sprint < 0.15 ? dash + ' 脱离' : blade + ' 抢攻   /   ' + dash + ' 脱离', a.bindTime / 0.3]
      : a.pursueTime
        ? [a.sprint < 0.2 ? '追击 · 冲刺不足' : dash + ' 空中追击', a.pursueTime / 0.4]
        : ['反击   ' + gun + '  /  ' + blade, a.riposte / 0.85];
    hud.text(prompt, x, y - 12, 16, cyan, 'center', font, 700, 3);
    hud.rect(x - 52, y, 104, 4, dark);
    hud.rect(x - 52, y, 104 * ratio, 4, cyan);
  }
  if (sim.t >= hud.scanAt) {
    hud.threat = sim.incoming(a);
    hud.scanAt = sim.t + 0.023;
    if (hud.threat) hud.threat.at = sim.t + hud.threat.eta;
  }
  const threat = hud.threat;
  if (!threat || a.inv || threat.at <= sim.t) return;
  const { origin, label } = threat,
    eta = threat.at - sim.t;
  if (hud.time > hud.warnAt && label !== '射击' && label !== '量产机') {
    hud.app.audio.event({ type: 'warning', a, pos: origin }, sim);
    hud.warnAt = hud.time + 0.58;
  }
  const theta =
    (hud.app.cockpit?.active ? hud.app.cockpit.yaw : hud.app.chase.yaw) -
    Math.atan2(origin.x - a.p.x, origin.z - a.p.z) -
    half;
  const color = eta < 0.15 ? red : orange;
  const fleetCue = (label === '量产机' || label === '舰炮') && !hud.app.cockpit?.active;
  const x = hud.w / 2,
    y = hud.h / 2,
    // Keep fleet fire outside the ship's nameplate and device meter.
    rad = fleetCue ? clamp(y - 147, 100, 230) : 157 + eta * 112;
  c.save();
  c.translate(x, y);
  c.rotate(theta);
  hud.arc(0, 0, rad, dark, 7, -0.138, 0.138);
  hud.arc(0, 0, rad, color, 4, -0.136, 0.136);
  hud.poly([rad - 12, 0, rad - 2, -6, rad - 2, 6], color);
  c.restore();
  const dx = Math.cos(theta) * (rad + 25),
    dy = Math.sin(theta) * (rad + 25);
  if (hud.app.cockpit?.active) {
    hud.bearingCue(
      theta,
      sector(theta + half) + ' ' + label + '   ' + eta.toFixed(2) + ' s',
      color,
      eta,
      0,
      hud.redT > 0
    );
  } else {
    if (fleetCue) hud.bar(x + dx - 33, y + dy - 12, 66, 24, dark, 5);
    hud.text(label, x + dx, y + dy, 15, color, 'center', font, 700, fleetCue ? 0 : 4);
  }
}
