import { RAPTOR } from '../content/roster.js';
import { awakenings } from '../awakening.js';
import { cycleTime } from '../career.js';
import { broken, SHIELD, MOUNT } from '../wear.js';
import { modules } from '../modules.js';
import { statusText } from '../auxiliary.js';
import { cutRange, impulseReach, sat, units } from '../common.js';
import { rushBlock } from '../simulation/rules.js';
import { auxiliaryMoves, barrier } from '../showcase.js';
import { lime, cyan, orange, silver, white, dark, pale, type, digit, font, linkedStrokes } from './style.js';
export function drawModules(hud, a, sim) {
  if (!a.rack) return;
  const b = a.target,
    pad = hud.app.input.usingPad;
  const base = hud.h - 162 - hud.mateOffset(sim);
  let row = 0;
  for (let i = 2; i >= 0; i--) {
    const m = a.rack.cells[i];
    if (!m) continue;
    const d = modules[m.id],
      live = !!m.phase,
      cd = m.cd > 0 && !live;
    const x = 48 + row * 4,
      y = base - 35 * ++row;
    const range = !d.auto && d.range > 0 && b && !b.dead && b.p.distanceTo(a.p) > d.range;
    const color = cd ? silver : d.css,
      key = d.passive ? '被' : d.auto ? '自' : pad ? hud.app.input.xbox.label('aux' + (i + 1)) : hud.app.input.bindings.label('aux' + (i + 1));
    const status =
      a.rack.queued === i
        ? '已预输入'
        : live
          ? statusText[m.phase] + ' ' + m.left.toFixed(1)
          : cd
            ? m.cd.toFixed(1) + 's'
            : d.passive
              ? '常驻'
              : d.auto
                ? '自动'
                : range
                  ? d.range + ' m'
                  : a.rack.lock > 0.26
                    ? '切换中'
                    : '就绪';
    hud.bar(x, y, 227, 31, dark, 6);
    hud.bar(x + 5, y + 4, 26, 22, cd ? '#536479ab' : color, 4);
    hud.text(key, x + 20, y + 16, 15, cd ? white : '#07101f', 'center', d.auto || pad ? font : digit, 750, 0, 28);
    hud.text(d.name, x + 43, y + 16, 15, cd ? silver : white, 'left', font, 650, 0, 91);
    hud.text(status, x + 219, y + 16, 14, cd ? silver : range && !live ? orange : color, 'right', font, 650, 0, 89);
    if (sim.training && a.weaponDamage[d.name]) {
      hud.bar(x + 230, y, 87, 31, dark, 6);
      hud.text('伤害', x + 242, y + 16, 12, silver);
      hud.text(a.weaponDamage[d.name], x + 311, y + 16, 16, white, 'right', digit, 700, 0, 40);
    }
    hud.bar(x + 1, y + 29, 224 * Math.max(0, cd ? 1 - m.cd / cycleTime(a, d.cd) : 1), 2, color, 1);
  }
  if (hud.mxUntil > hud.time) hud.text(hud.mxHint, 51, base - row * 35 - 16, 16, orange, 'left', font, 670, 3, 326);
}
export function weaponRows(hud, a) {
  const u = a.wr ? {...a.st,moves:a.st.flight} : (a.st.dragon || a.st.unicorn) && a.awake ? { ...a.st, moves: a.st.ascended, melee:a.st.tonfa || a.st.melee } : a.st,
    app = hud.app,
    cmd = app.lastCmd || {},
    pad = app.input.usingPad;
  const link = a.comboWait > 0 && a.chain > 0 && a.chain < u.melee.length;
  const swing = a.act?.kind === 'slash';
  const status = swing
    ? a.act.blocked
      ? '被挡'
      : a.act.step + 1 + ' / ' + u.melee.length
    : link
      ? '接 ' + (a.chain + 1) + ' 段'
      : a.hot || a.pursuitLock || a.energy < u.cost
        ? '近身'
        : a.wr?'俯冲':Math.round(u.reach * (u.zeta&&a.awake?1.25:u.sword && a.awake ? 1.35 : 1)) + ' m';
  const key = (action, k) => (pad ? app.input.xbox.label(action) : app.input.bindings?.label(action) ?? k);
  const distance = a.target ? a.p.distanceTo(a.target.p) : 0;
  const ready = a.gauge >= 99.99;
  const rows = [
    [
      key('fire', 'J'),
      u.moves[0],
      a.reload ? '装填' : a.mag + ' / ' + u.mag,
      a.reload ? 1 - a.reload / u.reload : a.mag / u.mag,
      !!cmd.fire && !(a.nodes && (cmd.block || cmd.assist))
    ],
    [key('melee', 'K'), u.moves[1], status, link && !swing ? a.comboWait / 0.72 : 1, swing || link || !!a.meleeBuf],
    [
      key('sub', 'U'),
      u.moves[2],
      a.sub ? a.sub.toFixed(1) + 's' : '就绪',
      1 - a.sub / u.subCD,
      a.sub > u.subCD - 0.36
    ],
    [
      key('ex', 'I'),
      u.moves[3],
      a.ex ? a.ex.toFixed(1) + 's' : a.id === RAPTOR && distance > 48 ? '超距' : '就绪',
      1 - a.ex / u.exCD,
      a.ex > u.exCD - 0.36
    ],
    [
      key('ult', 'O'),
      u.moves[4],
      a.overdrive ? a.overdrive.toFixed(1) + 's' : Math.floor(a.gauge) + '%',
      a.overdrive ? a.overdrive / 5 : a.gauge / 100,
      a.overdrive || ready,
      'ult'
    ]
  ];
  if (a.desk) {
    const d = a.desk;
    rows[0][1] += '  v' + d.version;
    if (a.target?.exposed) rows[1][2] = '暴露 ' + a.target.exposed.toFixed(1);
    rows.push([
      '被动',
      u.moves[5],
      'Lv.' + d.level + '  ' + (d.level === 3 ? '已满' : d.skills.length + '/3'),
      d.level === 3 ? 1 : d.skills.length / 3,
      d.level === 3,
      'passive'
    ]);
  }
  if (a.nodes) {
    const guard = a.nodes[0].state === 'guard',
      away = a.nodes.filter((n) => n.state === 'hunt').length;
    const bank = Math.floor(a.bank) + '%';
    rows[2] = [
      key('sub', 'U'),
      u.moves[2],
      guard ? '收盾' : away ? away + ' 炮' : broken(a, MOUNT) ? '4 炮 ' + bank : bank,
      a.bank / 100,
      away > 0
    ];
    if (a.awake)
      rows.splice(3, 0, [
        '自动',
        '精神共振',
        a.sidestep ? '闪避' : a.prism ? '三炮防御' : '警戒',
        a.awake / (a.st.zeta ? 15 : a.st.unicorn ? 25 : 12),
        true,
        'aux'
      ]);
    else
      rows.splice(3, 0, [
        key('barrier', barrier.key),
        barrier.name,
        a.field ? a.field.toFixed(1) + 's' : guard ? '回防中' : a.bank < 15 ? '充能' : '就绪',
        a.field ? a.field / 5.5 : a.bank / 100,
        guard,
        'aux'
      ]);
    if (a.charge) rows[0][3] = a.charge / 0.7;
    if (a.act?.kind === 'bazooka') {
      const progress = (a.act.poseT ?? a.act.t) / a.act.len;
      rows[4] = [key('ex', 'I'), u.moves[3], '架肩', progress, true];
    }
  }
  if (u.sword) {
    const h = a.act,
      stroke = linkedStrokes[h?.form];
    if (a.awake && !swing && !link) rows[1][2] = '合刀 ' + status;
    if (stroke && !h.over && !h.blocked) rows[1][2] = h.step + 1 + ' ' + stroke;
    if (a.act?.spin || a.act?.knife || a.act?.over) {
      rows[1][2] = a.act.spin ? '连结' : a.act.knife ? '短刀' : '突贯';
      rows[1][4] = false;
    }
    if (ready && a.target) {
      const blocked = rushBlock(app.sim, a, a.target);
      if (blocked) {
        rows[4][2] = blocked;
        rows[4][4] = false;
      }
    }
    if (h?.chaseLeft) rows[4][2] = '追击';
    else if (h?.over) {
      const windup = h.dock ? '蓄力' : '回旋';
      rows[4][2] = h.form === 'cleave' ? (h.t >= h.contact * h.len ? '纵劈' : windup) : stroke || '连斩';
    }
    if (a.act?.assault) rows[3][2] = a.act.step ? '上挑' : a.act.form ? '直贯' : '突刺';
    else if (!a.ex && distance > impulseReach.thrust) rows[3][2] = impulseReach.thrust + ' m';
    if (cmd.assist) rows[0][4] = false;
  }
  if (u.zeta || u.sf || u.unicorn || u.sword || u.dragon) {
    rows.splice(2, 0, [
      key('rail', 'L'),
      u.moves[5],
      a.rail
        ? a.rail.toFixed(1) + 's'
        : u.sword && distance > impulseReach.spin
          ? impulseReach.spin + ' m'
          : u.sword && a.awake
            ? '横扫'
            : '就绪',
      1 - a.rail / (u.dragon && a.awake ? 6 : u.railCD),
      u.dragon ? a.act?.dragon === 5 : a.railPose > 0
    ]);
    if (a.wings) {
      rows[3][2] = (a.multi ? '多锁 ' : '') + a.wings.toFixed(1) + 's';
      rows[3][4] = true;
    }
    if (a.join) rows[0][3] = sat(a.join / 0.72);
  }
  if (u.dragon && a.moonWard > 0) {
    rows.push(['增益', '月光减伤 25%', a.moonWard.toFixed(1) + 's', a.moonWard / 6, true, 'aux']);
  }
  if (u.pt30) {
    const inRange = a.target && distance <= cutRange,
      charged = a.cutGauge >= 99.99;
    const value =
      a.act?.over || a.act?.kind === 'overdriveCut'
        ? '斩击中'
        : charged && !inRange
          ? cutRange + ' m'
          : Math.floor(a.cutGauge) + '%';
    rows.push([
      pad ? app.input.xbox.move(u, 5) : app.input.bindings?.label('cut') ?? ';+O',
      u.moves[5],
      value,
      a.cutGauge / 100,
      charged && inRange,
      'ult'
    ]);
  }
  for (const m of auxiliaryMoves(units[a.id])) {
    if(a.wr)continue;
    if(u.zeta && m.kind!=='vulcan'){
      const [field,span]={wire:['wire',6],bayonet:['gatling',3.4],confuse:['confuse',7]}[m.kind];
      const cd=a[field];
      const k=pad?app.input.xbox.move(u,m.i,m.kind):app.input.bindings?.shortcut(m.key)??m.key;
      rows.push([k,m.name,cd?cd.toFixed(1)+'s':m.kind==='wire'&&distance>62?'62 m':'就绪',1-cd/span,a.act?.z===m.kind,'aux']);
      continue;
    }
    const head = m.kind === 'vulcan',
      arm = m.kind === 'gatling',
      beam = m.kind === 'shieldBeam';
    const k = key(m.kind, m.key);
    const cd = head ? a.headGun : arm ? a.gatling : beam ? a.guardBeam : a.silo;
    const disabled = !head && !arm && broken(a, SHIELD);
    if (u.dragon) {
      if (arm && a.awake) continue;
      rows.push([
        k,
        a.awake ? u.ascended[6] : m.name,
        cd ? cd.toFixed(1) + 's' : '就绪',
        1 - cd / (arm ? u.iceCD : u.thunderCD),
        a.act?.dragon === (arm ? 7 : 6),
        'aux'
      ]);
      continue;
    }
    if (u.sword && arm) {
      const status = a.act?.knife
        ? a.act.blocked
          ? '被挡'
          : ['拔刀', '回钩', '斜切', '贯刺'][a.act.step]
        : cd
          ? cd.toFixed(1) + 's'
          : distance > impulseReach.knife
            ? impulseReach.knife + ' m'
            : '就绪';
      rows.push([k, m.name, status, 1 - cd / 1.45, !!a.act?.knife, 'aux']);
      continue;
    }
    const low = head
      ? u.zeta || u.sf || u.unicorn || u.sword
        ? a.hot || a.energy < 2
        : a.energy <= 2
      : arm
        ? a.energy < 3
        : beam && a.energy < 15;
    const short = head && (u.zeta || u.sf || u.unicorn || u.sword) && distance >= 70;
    const rapid = head || arm;
    const value = disabled
      ? '损坏'
      : cd
        ? rapid
          ? '连射'
          : cd.toFixed(1) + 's'
        : low
          ? '缺能'
          : short
            ? '70 m'
            : '就绪';
    const q = disabled || (!cd && (low || short)) ? 0 : rapid ? 1 : 1 - cd / cycleTime(a, beam ? 1.32 : 6);
    rows.push([k, m.name, value, q, !disabled && cd > 0 && (rapid || q < 0.08), 'aux']);
  }
  return rows;
}
export function awakening(hud, a, cabin) {
  if (!awakenings[a.id] || a.dead || (hud.app.input.touch && !cabin && hud.app.input.padUI?.buttons.awaken)) return;
  const [name, tint] = awakenings[a.id],
    active = a.awake > 0,
    full = a.resolve >= 100;
  const accent = a.fatigue
    ? orange
    : active || full
      ? a.nodes
        ? '#69adff'
        : '#' + tint.toString(16).padStart(6, '0')
      : silver;
  const x = cabin ? hud.w * 0.61 : hud.w - 334,
    y = cabin ? hud.h * 0.076 : hud.h - 37;
  const f = active ? a.awake / (a.st.zeta ? 15 : a.st.unicorn ? 25 : 12) : a.fatigue ? a.fatigue / 3 : a.resolve / 100;
  hud.bar(x, y, 217, 32, '#041425ed', 8);
  hud.bar(x + 9, y + 5, 45, 19, active || full ? accent : '#284258', 4);
  hud.text(
    hud.app.input.usingPad ? hud.app.input.xbox.label('awaken') : hud.app.input.touch ? '觉醒' : hud.app.input.bindings?.label('awaken') ?? 'CTRL',
    x + 31,
    y + 15,
    14,
    active || full ? '#071423' : white,
    'center',
    digit,
    800,
    0,
    46
  );
  hud.text(
    a.fatigue ? '疲劳' : active ? name : full ? '觉醒就绪' : '觉醒',
    x + 65,
    y + 14,
    15,
    accent,
    'left',
    font,
    750,
    0,
    94
  );
  hud.text(
    active && a.st.dragon
      ? '常驻'
      : active
        ? a.awake.toFixed(1) + 's'
        : a.fatigue
          ? a.fatigue.toFixed(1) + 's'
          : Math.floor(a.resolve) + '%',
    x + 202,
    y + 15,
    16,
    white,
    'right',
    digit,
    700
  );
  for (let i = 0; i < 12; i++) hud.rect(x + 9 + i * 16.6, y + 27, 14, 3, i < 12 * f ? accent : '#33485a');
}
export function weapons(hud, a) {
  const w = hud.w,
    h = hud.h,
    c = hud.ctx,
    u = a.st,
    rows = hud.weaponRows(a);
  const step = rows.length > 7 ? 36 : 42,
    base = h - 42 - step * rows.length;
  c.save();
  if (a.desk) {
    const d = a.desk;
    hud.text(
      '样本 ' + (d.sampleKey === a.target?.key ? d.samples : 0) + '/5',
      w - 48,
      base - 17,
      15,
      cyan,
      'right',
      font,
      700,
      3
    );
  }
  if (a.nodes) {
    const x = w - 293;
    hud.bar(x, base - 30, 253, 26, dark, 7);
    for (let j = 0; j < 6; j++)
      hud.bar(
        x + 14 + j * 14,
        base - 22,
        11,
        10,
        a.nodes[j].state === 'hunt' ? orange : a.bank > j * 16.66 ? u.ui : silver,
        3
      );
    hud.text('浮游炮电量  ' + Math.floor(a.bank) + '%', x + 242, base - 17, 14, pale, 'right', font, 650, 0, 135);
  }
  for (const [i, [k, name, value, amt, used, role]] of rows.entries()) {
    const ult = role === 'ult',
      charged = ult && used,
      aux = role === 'aux';
    const x = w - 300 - i * Math.min(6, 36 / (rows.length - 1)),
      y = base + i * step;
    const col = charged ? lime : ult ? orange : aux ? '#82e9ce' : u.ui;
    const inside = charged ? dark : col;
    hud.bar(x, y, 264, step - 4, charged ? '#d5fc4ad9' : used ? '#164c5fe0' : dark, 10);
    hud.bar(x + 2, y, 4, step - 5, col, 10);
    hud.bar(x + 6, y + step - 8, 251 * sat(amt), 2, inside, 0);
    const mid = y + step / 2 - 3;
    hud.rect(x + 17, mid - 10, 44, 20, charged ? dark : '#ddefff23');
    hud.text(
      k,
      x + 39,
      mid + 1,
      k.length > 2 ? 14 : 16,
      charged ? lime : pale,
      'center',
      k.length > 2 ? font : digit,
      700,
      0,
      41
    );
    if ((u.zeta || u.sf || u.unicorn || u.sword) && name.includes(' ')) {
      const [model, title] = name.split(' ');
      hud.text(model, x + 69, y + 10, 10, col, 'left', type, 700, 0, 113);
      hud.text(title, x + 69, y + 24, 14, charged ? dark : pale, 'left', font, 650, 0, 118);
    } else
      hud.text(name, x + 69, mid, 15, charged ? dark : amt < 1 && i !== 0 ? silver : pale, 'left', font, 650, 0, 118);
    hud.text(
      value,
      x + 251,
      mid + 1,
      i === 0 || ult ? 20 : 14,
      charged ? dark : amt < 1 && i !== 0 ? silver : col,
      'right',
      i === 0 || ult ? type : font,
      700,
      0,
      61
    );
  }
  c.restore();
}
