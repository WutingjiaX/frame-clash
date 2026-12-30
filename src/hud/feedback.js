import { follow, downLimit, linkDuration } from '../links.js';
import { awakenings, redArmorReduction } from '../awakening.js';
import { sector } from '../flightData.js';
import { feedback } from '../tactical.js';
import { landAt, fireAt, mountAt, releaseAt } from '../support.js';
import { sat, rand, smoothstep } from '../common.js';
import { dummies } from '../simulation/match.js';
import { lime, cyan, red, orange, silver, white, dark, pale, type, font, half } from './style.js';
export function event(hud, e) {
  const { a, b, type } = e;
  feedback(hud, e);
  if (type === 'storyHit') {
    hud.impactSource = '';
    hud.redT = e.guard ? 0.079 : 0.31;
    hud.impactFrom = Math.atan2(-e.dir.x, -e.dir.z);
    hud.impactAmount = e.amount;
    hud.impactPower = e.power;
    hud.guarded = e.guard;
    return;
  }
  if (type === 'navalHit' && a.isPlayer)
    return hud.event({ ...e, type: 'damage', guard: e.screen, power: e.power ?? 0.4, heavy: !!e.heavy });
  if (type === 'auxHint' && a.isPlayer) {
    hud.mxHint = e.msg;
    hud.mxUntil = hud.time + 1.52;
    return;
  }
  if (type === 'aux') {
    if (a.isPlayer && e.stage === 'prime') hud.mxUntil = 0;
    return;
  }
  if (type === 'damage') {
    if (a.isPlayer || a.tint) {
      hud.hitT = 0.164;
      hud.hitPower = e.power;
      hud.hitColor = e.guard ? cyan : e.heavy ? orange : white;
      hud.hitTarget = b;
      if (hud.app.s.damage) {
        const before = hud.damage.at(-1);
        if (before && before.b === b && before.t < 0.079) {
          before.amount += e.amount;
          before.t = 0.023;
        } else
          hud.damage.push({
            b,
            p: e.pos.clone(),
            amount: e.amount,
            t: 0,
            dx: rand(45, 106),
            dy: rand(-34, 0),
            color: e.guard ? cyan : e.finish || e.kind === 'slash' ? orange : white
          });
      }
    }
    if (b.isPlayer) {
      hud.impactSource = e.kind === 'escort' ? '量产机' : e.kind === 'naval' || e.kind === 'fireSupport' ? '舰炮' : '';
      hud.redT = e.guard ? 0.079 : 0.31;
      // A direct shell applies force along the shooter's current
      // bearing. The pilot sees the strike on the actual side hit,
      // even if the shooter has crossed behind during flight.
      const x = e.pos?.x - b.p.x,
        z = e.pos?.z - b.p.z;
      const contact = hud.app.cockpit?.active && (e.kind === 'shell' || e.kind === 'mortar') && x * x + z * z > 0.04;
      hud.impactFrom = contact ? Math.atan2(x, z) : Math.atan2(-e.dir.x, -e.dir.z);
      if (hud.app.cockpit?.active) {
        // Drop the cached ETA as soon as a hit lands. The next scan can
        // still point out a different shell in the same salvo.
        hud.threat = null;
        hud.scanAt = 0;
      }
      hud.impactAmount = e.amount;
      hud.impactPower = e.power;
      hud.guarded = e.guard;
    }
  }
  if (type === 'blast' && e.kind === 'stamp' && a.isPlayer) hud.message('盖章！', 0.51, orange);
  if (type === 'growth' && !a.team && !a.tint) hud.message('共同成长  ·  全队耐久 +120', 1.4, lime);
  if (type === 'rework' && a.isPlayer) hud.message('没盖着！返工 0.8 秒', 0.86, orange);
  if (type === 'damage' && b.isPlayer && a.desk && e.kind === 'slash')
    hud.message('问题暴露  ·  受伤 +15%', 1.1, orange);
  if (type === 'damage' && a.isPlayer && e.kind === 'facts') hud.message('数据说话  ·  ' + e.amount, 0.9, cyan);
  if (type === 'awaken')
    hud.message(
      (a.tint ? a.badge + ' 觉醒' : a.isPlayer ? '觉醒' : a.team ? '敌方觉醒' : '友军觉醒') +
        '  /  ' +
        awakenings[a.id][0] +
        (a.st.sword ? '　减伤 ' + redArmorReduction * 100 + '%' : ''),
      1.25,
      a.tint || (a.team ? red : cyan)
    );
  if (type === 'awakeDenied' && a.isPlayer)
    hud.message(
      a.fatigue
        ? '大小周结束 · 疲劳'
        : a.resolve < 100
          ? '觉醒充能  ' + Math.floor(a.resolve) + '%'
          : '恢复行动后可觉醒',
      0.68,
      orange
    );
  if (type === 'awakeEnd' && a.isPlayer) hud.message(a.fatigue ? '大小周结束 · 疲劳 3 秒' : '觉醒结束', 0.82, silver);
  if (type === 'evade' && a.isPlayer) hud.message('精准闪避  /  推进 +11', 0.67, cyan);
  if (type === 'arrayInfo' && a.isPlayer) hud.message(e.name, 0.61, orange);
  if (type === 'shoot' && a.isPlayer && e.charged) hud.message('反击射击  ×1.4', 0.43, cyan);
  if (type === 'damage' && a.isPlayer && e.punish) hud.message('失衡追击  ×1.3', 0.36, lime);
  if (type === 'damage' && e.limit && (a.isPlayer || b.isPlayer)) hud.message('倒地保护', 0.62, orange);
  const pov = hud.app.sim?.player;
  if (pov && (pov === a || pov === b)) {
    const win = e.winner === pov;
    if (type === 'clash') hud.message(e.heavy ? '重刃角力' : '拼刀', 0.37, orange);
    if (type === 'unbind')
      hud.message(
        e.repeat ? '拼刀 · 震开' : e.winner ? (win ? '压制成功' : '架势被破') : '拼刀 · 弹开',
        0.48,
        e.winner ? (win ? lime : red) : orange
      );
    if (type === 'beamClash' && !e.instant) hud.message('光束对撞', 0.4, cyan);
    if (type === 'beamBreak')
      hud.message(
        e.interrupted ? '对撞中断' : e.winner ? (win ? '光束贯穿' : '光束被压制') : '光束抵消',
        0.54,
        e.winner ? (win ? lime : red) : cyan
      );
  }
  if (type === 'cross' && (a.isPlayer || b.isPlayer)) hud.message('高速交错', 0.5, cyan);
  if (type === 'pursue' && a.isPlayer) hud.message('空中追击', 0.53, cyan);
  if (type === 'damage' && a.isPlayer && e.rear) hud.message('背击', 0.46, orange);
  if (type === 'damage' && e.broken && b.isPlayer) hud.message('机体失衡', b.st.breakTime, red);
  if (type === 'transfer') hud.cutT = 0.18;
  if (type === 'style' && a.isPlayer)
    hud.message(
      { dive: '俯冲下劈', lift: '上挑斩', flank: '侧移斩', counter: '反击斩', stab: '突刺' }[e.style],
      0.72,
      cyan
    );
  if (type === 'fleetKill' && a?.isPlayer) hud.message('击落敌方量产机  ·  必杀 +3%', 0.55, cyan);
  if (type === 'lock') {
    hud.lockT = 0.26;
  }
  if (type === 'dash' && a.isPlayer) {
    hud.kick = 0.364;
    if (e.tech) hud.message(a.desk ? '转椅受身' : '空中受身', 0.42, cyan);
    else if (e.retreat) hud.message(e.emergency ? '紧急脱身' : '高速后撤', 0.49, e.emergency ? lime : cyan);
  }
  if (type === 'parry' && b.isPlayer) hud.message('精准格挡', 0.88, cyan);
  if (type === 'break' && b.isPlayer) hud.message('防御崩解', 1, red);
  if (type === 'empty' && a.isPlayer) hud.message('推进过热', 1.32, orange);
  if ((type === 'sub' || type === 'ex') && a.isPlayer && !(type === 'sub' && a.nodes && a.awake > 11.96))
    hud.message(e.name, 0.82, a.st.ui);
  if (type === 'ult') {
    hud.special =
      (a.tint ? a.badge + ' · ' : a.isPlayer ? '必杀技  /  ' : a.team ? '敌方必杀  /  ' : '友军必杀  /  ') + e.name;
    hud.alertT = 1.556;
    hud.alertCol = a.tint || (a.team ? red : lime);
    hud.flash = 0.173;
  }
  if (type === 'dummy') hud.message('靶机  /  ' + dummies[e.mode], 1.22);
  if (type === 'transfer') hud.message('已接管僚机', 1.864);
  if (type === 'kill') {
    if (a.isPlayer) hud.message('击破  ·  ' + (b.pilot || hud.app.ui.name(b.id)), 1.561);
    if (a.isPlayer || b.isPlayer) hud.flash = 0.205;
  }
  if (type === 'start') {
    hud.bigMsg = 'GO';
    hud.bigTime = 0.716;
  }
}
export function messages(hud, sim, cam, dt) {
  const w = hud.w,
    h = hud.h,
    c = hud.ctx,
    a = sim.player;
  if (hud.app.s.damage)
    for (let i = hud.damage.length - 1; i >= 0; i--) {
      const d = hud.damage[i];
      d.t += dt;
      if (d.t > 0.77) {
        hud.damage.splice(i, 1);
        continue;
      }
      const pos = hud.project(d.p, cam);
      if (pos.behind) continue;
      const alpha = sat((0.77 - d.t) * 3.11);
      c.save();
      c.globalAlpha = alpha;
      hud.text(
        d.amount,
        pos.x + d.dx + 36 * d.t,
        pos.y + d.dy - 99 * d.t,
        32 + 8 * Math.max(0, 1 - 6.33 * d.t),
        d.color,
        'center',
        type,
        700,
        3.46
      );
      c.restore();
    }
  if (sim.combo >= 2 && sim.comboTimer > 0) {
    c.save();
    c.globalAlpha = sat(sim.comboTimer * 4.11);
    const cockpit = hud.app.cockpit?.active,
      x = cockpit ? w * 0.731 : w - (hud.app.input.touch ? 73 : 126),
      y = h * (hud.app.input.touch ? 0.27 : 0.362),
      k = 1 + (0.131 * hud.hitT) / 0.164;
    c.translate(x, y);
    c.scale(k, k);
    c.transform(1, 0, -0.126, 1, 0, 0);
    hud.text(sim.combo, -4, 0, 56, white, 'right', type, 700, 4);
    hud.text('HIT', 5, 6, 24, lime, 'left', type, 700, 3);
    hud.text(sim.comboDmg + '  DMG', 0, 41, 21, white, 'center', type, 700, 3);
    c.restore();
  }
  const link = follow(a, a.target, sim.t);
  if (link && !a.dead && !a.stun && !a.down) {
    const x = hud.app.cockpit?.active ? w * 0.731 : w - (hud.app.input.touch ? 73 : 126);
    const y = h * (hud.app.input.touch ? 0.27 : 0.362) + (sim.combo >= 2 && sim.comboTimer > 0 ? 70 : 0);
    const color = link.count >= downLimit - 1 ? orange : cyan;
    const label = link.mixed
      ? '倒地值 ' + link.count + '/' + downLimit + '   ' + Math.round(link.scale * 100) + '%'
      : a.target.launch
        ? '击飞追击'
        : a.target.stun
          ? '追击窗口'
          : '命中衔接';
    hud.text(label, x, y, 15, color, 'center', font, 700, 3);
    hud.rect(x - 54, y + 10, 108, 3, dark);
    hud.rect(x - 54, y + 10, 108 * sat((link.until - sim.t) / linkDuration), 3, color);
  }
  if (hud.redT > 0) {
    const theta = -hud.impactFrom + (hud.app.cockpit?.active ? hud.app.cockpit.yaw : hud.app.chase.yaw) - half;
    hud.arc(w / 2, h / 2, 147, red, 7, theta - 0.256, theta + 0.256);
    if (hud.app.cockpit?.active) {
      c.save();
      c.globalAlpha = sat(hud.redT * 8);
      hud.arc(w / 2, h / 2, 155, red, 2, theta - 0.39, theta + 0.39);
      const simultaneous = !sim.watching && !sim.cd && !a.inv && hud.threat?.at > sim.t;
      hud.bearingCue(theta, sector(theta + half) + (hud.impactSource || '受击'), red, 0, hud.impactAmount, simultaneous);
      c.restore();
    } else if (sim.armada && hud.impactSource) {
      hud.text(hud.impactSource + '  −' + hud.impactAmount, w / 2 + Math.cos(theta) * 125,
        h / 2 + Math.sin(theta) * 125, 15, red, 'center', font, 700, 4);
    }
  }
  const cannon = a.gauge >= 100 && !hud.ready,
    cut = a.st.pt30 && a.cutGauge >= 100 && !hud.cutReady;
  if (!sim.watching && !sim.training && (cut || cannon)) {
    const input = hud.app.input;
    const name = cut && cannon ? '双必杀就绪' : cut ? '分子剑就绪' : a.st.pt30 ? '黑洞炮就绪' : '必杀就绪';
    const key = input.usingPad ? input.xbox.move(a.st, cut ? 5 : 4) : input.bindings.label(cut ? 'cut' : 'ult');
    hud.message(input.touch || (cut && cannon) ? name : name + '  /  ' + key, 1.35);
  }
  hud.ready = a.gauge >= 100;
  hud.cutReady = a.st.pt30 && a.cutGauge >= 100;
  if (hud.noteT > 0) {
    c.save();
    c.globalAlpha = sat(hud.noteT * 4.4);
    const x = w / 2,
      y = hud.app.input.touch ? hud.mobileLine - 36 : h * (hud.app.cockpit?.active ? 0.738 : 0.771);
    hud.bar(x - 113, y - 15, 217, 31, '#020e20bd');
    hud.text(hud.note, x, y, 16, hud.noteCol, 'center', font, 700, 0, 199);
    c.restore();
  }
  if (a.act?.support && a.act.t < releaseAt) {
    const t = a.act.t,
      x = w / 2,
      y = hud.app.input.touch ? hud.mobileAlert : 109;
    const label =
      t < landAt
        ? t < 0.21
          ? '光子骨架  /  投影'
          : t < 0.53
            ? '内构成形  /  装甲打印'
            : t < 0.77
              ? '外甲闭合  /  表面处理'
              : '涂装固化  /  同步'
        : t < mountAt
          ? '冲击弹开  /  架炮'
          : '目标锁定  /  无敌蓄力';
    hud.bar(x - 130, y - 17, 260, 35, dark);
    hud.bar(x - 130, y + 16, 260 * sat(t / fireAt), 3, cyan);
    hud.text(
      t < fireAt ? label : '超绝米加粒子炮  /  发射',
      x,
      y,
      17,
      t < fireAt ? cyan : white,
      'center',
      font,
      700
    );
  } else if (hud.alertT > 0) {
    const x = w / 2,
      y = hud.app.input.touch ? hud.mobileAlert : 109;
    c.save();
    c.globalAlpha = sat(hud.alertT * 3.7);
    hud.bar(x - 156, y - 19, 300, 41, dark);
    hud.bar(x - 156, y + 20, 300, 3, hud.alertCol);
    hud.text(hud.special, x, y + 1, 19, hud.alertCol, 'center', font, 700);
    c.restore();
  }
  if (a.dead && a.respawn > 0) {
    hud.text('出击倒计时　' + a.respawn.toFixed(1), w / 2, h * 0.55, 26, white, 'center', font, 700, 4);
  }
  if (hud.bigTime > 0 || sim.cd > 0) {
    const v = sim.cd > 0 ? (sim.cd > 1.23 ? 'READY' : sim.cd > 0.63 ? '2' : '1') : hud.bigMsg;
    c.save();
    c.translate(w / 2, h * 0.435);
    c.transform(1, 0, -0.123, 1, 0, 0);
    c.globalAlpha = sim.cd > 0 ? 1 : sat(hud.bigTime * 3.4);
    const go = v === 'GO',
      western = go || sim.cd > 0;
    hud.bar(-175, -46, 324, 98, '#031326ab', 26);
    hud.line(-252, 1, -174, 1, white, 2);
    hud.line(167, 1, 253, 1, white, 2);
    hud.text(v, 0, 0, western ? 85 : 31, go ? lime : white, 'center', western ? type : font, 700);
    c.restore();
  }
  if (
    !hud.app.cockpit?.active &&
    !sim.armada &&
    !sim.mission &&
    !sim.watching &&
    sim.t < hud.showGuide &&
    !hud.app.input.touch &&
    hud.w > 1030
  ) {
    let msg = hud.app.input.usingPad
      ? ['up', 'dash', 'fire', 'melee']
          .map((k, i) => hud.app.input.xbox.label(k) + ' ' + ['飞行', '点按闪避 · 长按冲刺', '射击', '格斗'][i])
          .join('   ') + '   Menu 暂停'
      : hud.app.input.bindings.prompt('W A S D 移动   Space 飞行   Shift 点按闪避 · 长按冲刺   S+Shift 后撤   H 按键');
    if (sim.cd > 0.23) msg = sim.cfg.online ? '联机同步 · 准备出击' : '按 Enter 跳过开场';
    c.save();
    c.globalAlpha = sat(hud.showGuide - sim.t);
    hud.text(msg, w / 2, h - 17, 13.6, pale, 'center', font, 600, 2.5, 538);
    c.restore();
  }
}
export function finishShot(hud, sim, shot) {
  if (shot.hud) return shot.hud(hud, sim);
  const { a, b } = shot.who,
    c = hud.ctx,
    t = shot.clock.value,
    w = hud.w,
    h = hud.h;
  const bar = Math.min(h * 0.074, 66),
    gold = '#ffd592';
  const name = (x) => x.pilot || hud.app.ui.name(x.id);
  const win = sim.watching || sim.result.win;
  const accent = sim.result.draw ? silver : win ? gold : '#ff8062';
  const title = sim.result.draw ? 'DRAW' : win ? 'FINISH' : 'DOWN';
  const f = smoothstep(t, 0, 0.15),
    wide = smoothstep(t, 0.37, 0.62);
  c.save();
  hud.rect(0, 0, w, f * bar, '#03070efa');
  hud.rect(0, h - bar * f, w, bar * f, '#03070efa');
  c.translate(w * 0.5, bar * 0.51);
  c.globalAlpha = f;
  const k = Math.min(1, bar / 57);
  c.scale(k, k);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    const l = 68 + 93 * wide;
    hud.line(61, 0, l, 0, accent, 1.45);
    for (let i = 0; i < 3; i++) hud.line(l + 7 + i * 6, 4, l + 11 + i * 6, -4, accent, 2.1);
    c.restore();
  }
  c.transform(1, 0, -0.18, 1, 0, 0);
  hud.text(title, 0, 1, 32, accent, 'center', type, 700);
  c.restore();
  c.save();
  c.globalAlpha = smoothstep(t, 0.34, 0.63);
  const mid = h - bar * 0.48;
  const label = shot.weapon ? '  /  ' + shot.weapon + '  /  ' : '   ›   ';
  hud.text(name(a) + label + name(b), w * 0.5, mid, 18 * k, '#eef5ff', 'center', font, 600, 0, w * 0.68);
  hud.text('ENTER  跳过', w - 29, mid, 14 * k, '#9da4b4', 'right', font, 500);
  c.restore();
}
