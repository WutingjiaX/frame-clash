import { SQUAD } from '../content/modes.js';
import { formatSize, sizes } from '../formation.js';
import { updatePad } from '../touch.js';
import { V, sat, PI, TAU, arenas } from '../common.js';
import { canTech, techCost, nearbyThreat, escapeCooldown } from '../simulation/rules.js';
import { modes, dummies } from '../simulation/match.js';
import { fmtTime } from '../icons.js';
import { downLabel, total, liftCost } from '../knockdown.js';
import { lime, cyan, red, orange, silver, white, dark, pale, thin, type, digit, font } from './style.js';
export function background(hud, a, cam) {
  const c = hud.ctx,
    w = hud.w,
    h = hud.h;
  const edge = c.createLinearGradient(0, 0, 0, h);
  edge.addColorStop(0, '#02122596');
  edge.addColorStop(0.17, '#06192a00');
  edge.addColorStop(0.76, '#000b1900');
  edge.addColorStop(1, '#010a19b0');
  c.fillStyle = edge;
  c.fillRect(0, 0, w, h);
  if (hud.redT > 0 || a.hp / a.max < 0.22) {
    const fade = hud.redT > 0 ? hud.redT * 1.5 : 0.108 + 0.035 * Math.sin(hud.time * 5);
    const danger = c.createRadialGradient(w / 2, h / 2, h * 0.369, w / 2, h / 2, w * 0.55);
    danger.addColorStop(0, '#ff170000');
    danger.addColorStop(1, 'rgba(255,30,15,' + fade + ')');
    c.fillStyle = danger;
    c.fillRect(0, 0, w, h);
  }
  if (hud.redT > 0) {
    const view = cam.getWorldDirection(V());
    const angle = Math.atan2(view.x, view.z) - hud.impactFrom - PI / 2;
    const r = h * (0.25 + 0.07 * sat(hud.redT / 0.31));
    c.save();
    c.globalAlpha = sat(hud.redT * 6);
    for (let j = -1; j <= 1; j++) {
      const u = angle + j * 0.18;
      hud.arc(w / 2, h / 2, r, u === angle ? '#25161bd9' : '#1903098f', 10, u - 0.081, u + 0.081);
      hud.arc(
        w / 2,
        h / 2,
        r,
        hud.guarded ? cyan : j ? red : '#ffae69',
        4 + hud.impactPower * 2,
        u - 0.081,
        u + 0.081
      );
    }
    c.restore();
  }
  if (hud.kick > 0) {
    c.save();
    c.translate(w / 2, h / 2);
    c.scale(w / h, 1);
    c.globalAlpha = sat(hud.kick * 1.23);
    for (let j = 0; j < 64; j++) {
      const a = (j * TAU) / 64 + Math.sin(j) * 0.037,
        px = Math.cos(a),
        py = Math.sin(a),
        start = 0.288 + 0.179 * sat(Math.sin(j * 6783 + hud.time * 17) * 0.5 + 0.5);
      hud.line(
        px * h * start,
        py * h * start,
        px * h * 0.73,
        py * h * 0.73,
        '#cff8ff',
        0.8 + 1.08 * Math.sin(j * 634.18)
      );
    }
    c.restore();
  }
  if (hud.flash > 0) {
    c.save();
    c.globalAlpha = hud.flash;
    hud.rect(0, 0, w, h, '#f7ffed');
    c.restore();
  }
}
export function info(hud, sim) {
  const a = sim.player,
    w = hud.w,
    h = hud.h,
    mode = modes[sim.mode];
  const x = 81,
    y = 32;
  hud.text(
    sim.mission ? sim.mission.name : sim.cfg.driveTest ? '动力试驾' : sim.cfg.online ? '联机对战' : mode.name,
    x,
    y + 5,
    20,
    white,
    'left',
    font,
    700,
    3
  );
  hud.text(
    sim.mission
      ? (sim.story?.chapter.era || 'U.C. 0079') + '　/　' + sim.mission.place
      : (sim.orbitName || arenas[sim.cfg.map].name) +
          '   /   ' +
          (sim.training
            ? (hud.app.input.usingPad ? hud.app.input.xbox.label('dummy') : hud.app.input.bindings.label('dummy')) + ' 切换靶机 · ' + dummies[sim.dummy]
            : sim.mode === SQUAD
              ? formatSize(sizes(sim.cfg))
              : mode.tag),
    x,
    y + 32,
    15,
    pale,
    'left',
    font,
    600,
    2
  );
  if (sim.mode === SQUAD) {
    for (let i = 0; i < 2; i++) {
      hud.text(i ? '敌方增援' : '我方增援', x + 2, 94 + i * 23, 14, pale, 'left', font, 600, 3);
      for (let k = 0; k < 2; k++)
        hud.bar(x + 77 + k * 31, 87 + i * 23, 26, 13, k < sim.reserves[i] ? (i ? red : cyan) : '#293651b3');
    }
  }
  if (sim.fleet && !sim.armada && !sim.mission)
    hud.text('量产机击落   ' + sim.fleet.tally, x, sim.mode === SQUAD ? 144 : 90, 14, cyan, 'left', font, 650, 2);
  if (sim.training && !sim.cfg.driveTest && !hud.app.loadout.trial)
    hud.text('反斜杠  动力试驾', x, sim.fleet ? 113 : 91, 14, cyan, 'left', font, 600, 2);
  if (hud.app.s.fps) hud.text(hud.app.fps + ' FPS', w - 113, 20, 16, pale, 'center', type, 600, 3);
  const cw = w * 0.5;
  hud.poly([cw - 98, 0, cw + 98, 0, cw + 74, 62, cw - 74, 62], dark);
  hud.bar(cw - 72, 62, 144, 2, sim.timeLeft < 30 ? red : cyan);
  hud.text(
    sim.relay ? sim.wave+' / 7' : sim.training ? '∞' : fmtTime(Math.ceil(sim.timeLeft)),
    cw,
    32,
    sim.training ? 49 : 41,
    sim.timeLeft < 30 ? red : white,
    'center',
    type,
    700
  );
  const ratio = Number.isFinite(sim.timeLeft) ? sim.timeLeft / (sim.mission?.seconds || mode.seconds) : 1;
  for (const s of [-1, 1]) {
    hud.rect(cw + s * 103, 21, s * 104, 2, '#d2e6ff56');
    hud.rect(cw + s * 103, 21, s * 104 * ratio, white);
    for (let j = 0; j < 3; j++) hud.line(cw + s * (97 + 6 * j), 36, cw + s * (101 + 6 * j), 27, '#e7edff91', 2);
  }
  if (sim.mode === SQUAD || sim.core || sim.raid) {
    const mates = sim.actors.filter((b) => b.team === a.team && b !== a);
    for (const [i, mate] of mates.entries()) {
      const y = h - 151 - 40 * (i + 1);
      hud.bar(42, y, 234, 34, dark);
      hud.text('僚机 ' + (i + 1), 58, y + 16, 14, cyan);
      hud.text(
        mate.dead ? (mate.respawn > 0 ? '增援中' : '已击破') : mate.pilot || hud.app.ui.name(mate.id),
        121,
        y + 16,
        15,
        white,
        'left',
        font,
        600,
        0,
        132
      );
      hud.bar(45, y + 34, 220, 4, '#19344c');
      if (mate.hp) hud.bar(45, y + 34, (220 * mate.hp) / mate.max, 4, cyan);
    }
  }
  const posY = h - 131;
  hud.poly([35, h - 97, 70, h - 142, 279, h - 142, 291, h - 131, 382, h - 131, 360, h - 41, 35, h - 41], dark);
  hud.poly(
    [35, h - 97, 70, h - 142, 279, h - 142, 291, h - 131, 382, h - 131, 360, h - 41, 35, h - 41],
    thin,
    true,
    1.3
  );
  hud.text('HP', 53, h - 82, 18, silver, 'left', type, 700);
  hud.text(Math.ceil(a.hp), 87, h - 96, 59, a.hp < a.max * 0.22 ? red : white, 'left', type, 700);
  hud.text('/ ' + a.max, 213, h - 87, 22, silver, 'left', type, 600);
  hud.text(a.st.code, 339, h - 98, 29, a.st.ui, 'center', digit, 700);
  hud.bar(50, h - 65, 290, 13, '#e7edff26');
  hud.bar(50, h - 65, 290 * hud.health, 13, '#dd8f3d');
  if (a.hp > 0)
    hud.bar(50, h - 65, (290 * a.hp) / a.max, 13, a.hp / a.max > 0.4 ? cyan : a.hp / a.max > 0.22 ? orange : red);
  for (let j = 1; j < 10; j++) hud.line(50 + j * 29, h - 52, 54 + j * 29, h - 65, dark, 2);
  hud.text(a.pilot || hud.app.ui.name(a.id), 86, h - 128, 14, pale, 'left', font, 700, 0, 185);
  if (a.heat > 0 || a.broken) {
    hud.bar(50, h - 48, 290, 4, '#172330');
    hud.bar(
      50,
      h - 48,
      290 * (a.broken ? a.broken / a.st.breakTime : a.heat / a.st.stability),
      4,
      a.broken ? red : orange
    );
  }
  hud.recoveryPrompt(a, sim, h - 143);
  if (sim.entry?.solo && !sim.entry.ground) return;
  // Central flight energy
  const f = a.energy / a.st.boost,
    e = a.hot > 0 ? red : f < 0.245 ? orange : cyan;
  const lift = sim.armada ? 9 : 0;
  hud.bar(cw - 190, h - 76 - lift, 364, 47, '#021121d9', 16);
  const meter = (label, y, value, color) => {
    y -= lift;
    hud.text(label, cw - 159, y, 16, color, 'left', type, 700);
    hud.bar(cw - 86, y - 4, 198, 8, '#c2ddf238');
    if (value) hud.bar(cw - 86, y - 4, 198 * value, 8, color);
    for (let i = 1; i < 5; i++) hud.line(cw - 86 + i * 39.6, y + 4, cw - 83 + i * 39.6, y - 4, '#02172ebf', 2);
    hud.text(Math.ceil(value * 100), cw + 154, y, 18, white, 'right', type, 700);
  };
  meter(a.hot ? 'OVERHEAT' : 'BOOST', h - 63, f, e);
  meter(!a.sprint ? 'RELEASE' : a.sprinting ? 'RUSH  »' : 'RUSH', h - 43, a.sprint, a.sprint < 0.2 ? orange : lime);
  if (a.airborne && !(sim.entry && !sim.entry.ground))
    hud.text('ALT  ' + a.p.y.toFixed(1) + '  M', cw, h - 88 - lift, 16, pale, 'center', digit, 700, 3);
  if (a.guard) hud.text(a.guardTime < 0.184 ? 'PARRY' : 'GUARD', cw, h - 119, 23, cyan, 'center', digit, 700, 3);
}
export function recoveryPrompt(hud, a, sim, base) {
  const h = base + 143,
    cw = hud.w / 2;
  const pad = hud.app.input.usingPad,
    touch = hud.app.input.touch;
  const key = pad ? hud.app.input.xbox.label('dash') : touch ? '冲刺' : hud.app.input.bindings.label('dash');
  const prompt = a.escapeWindow && !a.escapeCD && !a.act && !a.dash;
  if (!a.dead && canTech(a)) {
    const y = h - 143;
    hud.bar(cw - 133, y - 18, 266, 35, cyan);
    hud.text('方向 + ' + key + '  受身  −' + techCost, cw, y, 18, dark, 'center', font, 800);
  } else if (!a.dead && a.down && (!prompt || !a.launch)) {
    const y = h - 143,
      d = a.down;
    const side = pad ? '摇杆左右 / 后拉' : touch ? '摇杆左右 / 后拉' : hud.app.input.bindings.prompt('A / D 侧翻   S 后撤');
    const lift =
      a.hot || a.energy < liftCost
        ? ''
        : (pad ? '   ' + hud.app.input.xbox.label('up') : touch ? '   飞行' : '   ' + hud.app.input.bindings.label('up')) + ' 升空';
    const label = downLabel(a);
    hud.bar(cw - 185, y - 20, 370, 42, dark);
    hud.text(d.move ? label : side + lift, cw, y - 1, 17, pale, 'center', font, 750);
    hud.rect(cw - 185, y + 19, 370 * sat(a.fall / total), 3, cyan);
    if (!d.move) hud.text(label + '   ' + a.fall.toFixed(1) + ' s', cw, y - 36, 18, cyan, 'center', font, 750, 3);
  } else if (!a.dead && prompt) {
    const y = h - 143;
    hud.bar(cw - 115, y - 18, 220, 35, lime);
    hud.text(key + '   紧急脱身', cw, y, 20, dark, 'center', font, 800);
  } else if (!a.dead && a.escapeCD) {
    const progress = 1 - a.escapeCD / escapeCooldown;
    hud.text('脱身   ' + a.escapeCD.toFixed(1) + ' s', cw - 127, h - 92, 15, silver, 'center', font, 650, 3);
    hud.rect(cw - 168, h - 81, 82, 3, dark);
    hud.rect(cw - 168, h - 81, 82 * progress, 3, cyan);
  } else if (
    !a.dead &&
    !a.sprinting &&
    !a.dashCD &&
    a.energy >= 19 &&
    !a.hot &&
    !a.guard &&
    !a.act &&
    !a.stun &&
    nearbyThreat(a, sim.actors)
  ) {
    hud.text(
      (pad ? '后拉 + ' + key : touch ? '后拉 + 冲刺' : hud.app.input.bindings.prompt('S + Shift')) + '   高速后撤',
      cw,
      h - 119,
      17,
      cyan,
      'center',
      font,
      700,
      3
    );
  }
}
export function mateOffset(hud, sim) {
  return sim.mode === SQUAD || sim.core || sim.raid
    ? 40 * sim.actors.filter((q) => q.team === sim.player.team && q !== sim.player).length
    : 0;
}
export function mobileInfo(hud, sim, cam, pad) {
  const a = sim.player,
    c = hud.ctx,
    { left, right, top } = pad.geometry;
  const width = hud.w * hud.scale,
    mid = (width + left - right) / 2;
  const x = left + 46,
    y = top;
  const size = Math.min(166, width - right - x - 122);
  const timer = Math.max(mid, x + size + 34);
  const f = sat(a.energy / a.st.boost),
    health = a.hp / a.max;
  c.save();
  c.scale(1 / hud.scale, 1 / hud.scale);
  hud.bar(x, y, size - 4, 40, '#061628c9', 5);
  hud.text(a.pilot || hud.app.ui.name(a.id), x + 9, y + 11, 11, a.st.ui, 'left', font, 700, 0, size - 59);
  hud.text(Math.ceil(a.hp), x + size - 10, y + 11, 18, white, 'right', type, 700);
  hud.rect(x + 8, y + 21, size - 18, 5, '#8bbadc5e');
  hud.rect(x + 8, y + 21, (size - 18) * hud.health, 5, orange);
  hud.rect(x + 8, y + 21, (size - 18) * health, 5, health < 0.22 ? red : health < 0.4 ? orange : cyan);
  hud.rect(x + 8, y + 28, size - 18, 3, '#8bbadc5e');
  hud.rect(x + 8, y + 28, (size - 18) * f, 3, a.hot ? red : lime);
  hud.rect(x + 8, y + 33, size - 18, 3, '#8bbadc5e');
  hud.rect(x + 8, y + 33, (size - 18) * a.sprint, 3, a.sprint < 0.2 ? orange : '#a8adff');
  if (a.heat > 0) hud.rect(x + 8, y + 37, (size - 18) * sat(a.heat / a.st.stability), 2, orange);
  const mode = sim.cfg.online
    ? '联机 ' + modes[sim.mode].tag
    : sim.training
      ? dummies[sim.dummy] + '靶'
      : modes[sim.mode].name;
  hud.bar(timer - 31, y, 57, 40, '#061628c9', 5);
  hud.text(
    sim.relay ? sim.wave+' / 7' : sim.training ? '∞' : fmtTime(Math.ceil(sim.timeLeft)),
    timer,
    y + 12,
    21,
    sim.timeLeft < 30 ? red : white,
    'center',
    type,
    700
  );
  hud.text(mode, timer, y + 30, 10, pale, 'center', font, 600);
  if (sim.mode === SQUAD) {
    hud.text(
      '友军 ' + sim.living(a.team).length + '  增援 ' + sim.reserves.join(' / '),
      x,
      y + (a.desk ? 66 : 51),
      10,
      white,
      'left',
      font,
      600,
      3
    );
  }
  if (sim.fleet)
    hud.text(
      '量产机击落 ' + sim.fleet.tally,
      x,
      y + (sim.mode === SQUAD ? 66 : 51) + (a.desk ? 15 : 0),
      10,
      cyan,
      'left',
      font,
      650,
      2
    );
  if (hud.app.s.fps) hud.text(hud.app.fps + ' FPS', left, y + 52, 11, white, 'left', type, 700, 2);
  c.save();
  c.translate(width - right - 27, y + 27);
  c.scale(0.36, 0.36);
  hud.radar(sim, cam, 0, 0);
  c.restore();
  if (a.desk) {
    const d = a.desk;
    hud.text(
      'v' + d.version + '    样本 ' + (d.sampleKey === a.target?.key ? d.samples : 0) + '/5    成长 Lv.' + d.level,
      x + 5,
      y + 51,
      11,
      lime,
      'left',
      font,
      700,
      3
    );
  }
  const emergency = a.escapeWindow && !a.escapeCD && !a.act && !a.dash;
  const msg = canTech(a)
    ? '摇杆 + 冲刺  ·  受身  −' + techCost
    : emergency
      ? '按冲刺脱身'
      : !a.sprint
        ? '松开冲刺恢复'
        : a.hot
          ? '推进过热'
          : a.guard
            ? a.guardTime < 0.184
              ? '精准格挡'
              : '格挡中'
            : a.sprinting
              ? '高速冲刺'
              : a.escapeCD
                ? '脱身冷却 ' + a.escapeCD.toFixed(1) + 's'
                : !a.dashCD && a.energy >= 19 && nearbyThreat(a, sim.actors)
                  ? '后拉 + 冲刺  ·  后撤'
                  : '';
  if (msg && !a.dead)
    hud.text(msg, mid, hud.mobileLine * hud.scale, 12, emergency ? lime : cyan, 'center', font, 700, 3);
  c.restore();
  updatePad(pad, a, sim.training, canTech(a));
}
