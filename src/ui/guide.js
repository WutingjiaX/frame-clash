import {levelSummary} from '../pilotLevels.js';
import { HINU } from '../content/roster.js';
import { ARMADA, RAID, modes } from '../content/modes.js';
import { units, arenas } from '../common.js';
import { eyebrow, key, button } from './widgets.js';
import { icon, moveIcons } from '../icons.js';
import { loadoutMoves } from '../showcase.js';
import { awakenings } from '../awakening.js';
import { missionNo } from '../campaigns.js';
import { raidMap } from '../raidData.js';
export function guide(ui) {
  const i = ui.app.sim?.player?.id ?? ui.cfg.slot,
    u = units[i];
  if (ui.app.input.touch) {
    const controls = ['射击', '格斗', i === HINU ? '浮游炮' : '副武器', '特殊', '必杀'];
    const tips =
      i === HINU
        ? [
            '点按射击，按住追加蓄能束。按住格挡再射击可发射盾炮。',
            '22 米内突进。按住格斗循环三连斩，挥空也能接。',
            '轻点派两枚，按住派六枚，连续六轮围攻。按住格挡，再点屏障即可召回结盾。松开格挡后仍可移动射击，点收盾提前充能。',
            '发射高爆弹。按住格挡再点导弹，可发射四枚盾载导弹。',
            u.tips[4]
          ]
        : u.tips;
    ui.dialog(
      'help',
      '触控指南',
      'TOUCH',
      `
        <div class="block">${eyebrow('01', '机动与防御')}
          <p>拖摇杆移动，按住飞行升空，按下降落地。左上方蓝条是耐久，绿条是推进能量。</p>
          <p>点按格斗出一招，按住可连续打多套。挥空能接，被挡会断招。</p>
          <p>点冲刺闪避，向前推摇杆并按住冲刺，自动升降追击锁定目标。紫条耗尽时松开恢复。</p>
          <p>近身时后拉摇杆并点冲刺可快速后撤。近战受击点脱身，过热也能用，冷却 5 秒。击飞后推摇杆点冲刺受身，消耗 16 推进。</p>
          <p>按住格挡防御正面攻击。点切换锁定另一名敌人。训练时点换靶切换静止、移动和反击。</p>
        </div>
        <div class="block">${eyebrow('02', u.name)}
         ${u.moves.map((m, j) => `<div class="tip"><div class="tip-name">${icon(moveIcons(j, i))}<b>${m}</b>${key(controls[j] || (u.zeta || u.sf || u.unicorn || u.sword || u.dragon ? '专武' : u.pt30 ? '格挡 + 必杀' : '被动'))}</div><p>${tips[j]}</p></div>`).join('')}
        </div>
        <div class="actions">${button('close', '知道了', 'accent')}</div>`,
      'help'
    );
    return;
  }
  const pc=ui.app.input.bindings;
  const pad = [
    ['移动',pc.prompt('W A S D')],['上升飞行',pc.all('up')],['快速下降',pc.all('down')],
    ['闪避 / 冲刺',pc.all('dash')],['正面格挡',pc.all('block')],['切换目标',pc.all('lock')],
    ['手动装填',pc.all('reload')],['全周天驾驶舱',pc.all('view')],
    ['转头 / 下视',pc.action('Mouse1')==='lock'?'中键或 Alt 拖动':'Alt 拖动'],['暂停','Esc']
  ];
  const p = ui.langPad,
    box = ui.app.input.xbox,
    g = (k) => (p ? box : pc).label(k);
  const joyLabels = [
    '左摇杆',
    g('up'),
    g('down'),
    g('dash'),
    g('block'),
    g('lock'),
    g('reload'),
    g('view'),
    '右摇杆',
    'Menu'
  ];
  ui.dialog(
    'help',
    '操作指南',
    'CONTROLS',
    `
     <div class="control-grid">
       <div class="block">${eyebrow('01', '机动')}
          ${pad
            .map(
              ([name, k], index) =>
                `<div class="binding"><span>${name}</span>${
                  p
                    ? key(joyLabels[index])
                    : k
                        .split(' ')
                        .map((s) => key(s))
                        .join('')
                }</div>`
            )
            .join('')}
          <p>点按 ${g('dash')} 闪避，长按持续冲刺，可转向和射击。推前 + 冲刺（${p ? '左摇杆前推 + ' + g('dash') : pc.prompt('W + Shift')}）自动升降追击锁定目标。RUSH 满条可冲 3.5 秒，松开后 3 秒回满。</p>
          <p>24 米内${p ? '后拉摇杆 + ' + g('dash') : pc.prompt('按 S + Shift 或双击 S')}高速后撤，可边退边射。普通近战受击后按住 ${g('block')} 挡下一刀，或按 ${g('dash')} 紧急脱身，过热也能用，冷却 5 秒。</p>
          <p>击飞时方向 + ${g('dash')} 受身，消耗 16 推进。倒地时有无敌保护。${p ? '摇杆左右侧翻、后拉后撤、' + g('up') : pc.prompt('A / D 侧翻、S 后撤、Space')}升空（8 推进），松开原地起身。稳定值 ${u.stability}。</p>
       </div>
       <div class="block">${eyebrow('02', u.name)}
         ${loadoutMoves(u)
           .map((m) => {
             const label = p
               ? box.move(u, m.i, m.kind)
               : !m.kind && m.i < 2 ? pc.all(m.i ? 'melee' : 'fire') : pc.shortcut(m.key);
             return `<div class="tip"><div class="tip-name">${icon(moveIcons(m.i, i))}<b>${m.name}</b>${key(label)}</div><p>${ui.moveTip(m.tip || u.tips[m.i], m.kind, p)}</p></div>`;
           })
           .join('')}
       </div>
     </div>
     <div class="help-mini"><b>部位破坏</b>　${g('part')} 逐个选择主射落点。头部受损后 96 米外脱锁，左臂失去盾装，右臂精度下降，腿部地速下降。绕后可破坏推进器和浮游挂架。每架同时最多两处故障，倒地和护盾保护期间不会损伤部件。</div>
     <div class="help-mini"><b>舰队决战</b>　${g('dummy')} 轮选旗舰、敌机与供能舰，${g('lock')} 切换目标，受击后 4 秒内优先反锁攻击者。${g('part')} 选设备，设备损毁时自动切换同舰部位。${g('salvo')} 呼叫三轮齐射。敌机掩护使对舰伤害降低 70%。击落主力机后可突破掩护 10 秒，敌机 15 秒后复活。击沉全部 7 艘护航舰（含 2 艘供能舰），解除旗舰无敌。破盾后距舰体 32 米内按 ${g('board')} 登舰，用 ${g('fire')} 或 ${g('melee')} 打爆反应堆，${g('up')}脱离。${g('home')} 锁定己方旗舰，靠近后按住 ${g('board')} 补给。</div>
     <div class="help-mini">${p ? '组合键先按住 RT，再按对应键。LS / RS 表示按下摇杆。' : '机库按 B 打开武装工坊。'}每架机体有 10 点和三个槽位。${p ? ['aux1', 'aux2', 'aux3'].map(g).join(' / ') : '数字键 7 / 8 / 9'} 使用追加武装，自动装置会自行触发。预警弧指向来袭方向。命中前冲刺可精准闪避，返还 11 推进，0.85 秒内可选主射增伤 40% 或近战反击。</div>
     <div class="help-mini"><b>${g('awaken')} 觉醒　${awakenings[i]?.[0] || ''}</b>　命中、受击、精准闪避或格挡蓄能。满槽后按 ${g('awaken')} ${u.zeta ? '启动 15 秒' : u.unicorn ? '启动 25 秒' : u.dragon ? '永久变身' : '启动 12 秒'}，独立于 ${g('ult')}。${awakenings[i]?.[2] || ''}。</div>
     <div class="help-mini"><b>格斗</b>　按住 ${g('melee')} 循环连段。前推突刺、横移侧斩、空中下降下劈。后拉上挑命中后按 ${g('dash')} 追击（20% 冲刺条）。拼刀后再次按 ${g('melee')} 抢攻（15%），或格挡、冲刺脱离。重刃角力时武器重量、前冲速度和冲刺余量影响结果。橙条满后追击增伤 30%。训练中按 ${g('dummy')} 切换靶机。</div>
     <div class="help-mini"><b>对射</b>　迎面交错的步枪光束可以抵消。持续炮击对撞 0.4 秒，火力相当会消散，较强的一束可贯穿。镜像练习使用同型机，双方同步起手。</div>
     <div class="actions">${ui.app.screen === 'home' ? button('clashDrill:blade', '练习拼刀', 'alt') + button('clashDrill:beam', '练习对射', 'alt') : ''}${button('helpSwap', p ? '查看键鼠操作' : '查看手柄操作', 'alt')}${button('close', '知道了', 'accent')}</div>`,
    'help'
  );
}
export function settingsPanel(ui) {
  const s = { ...ui.settings, cockpit: ui.app.cockpitOn };
  const range = (k, label, min, max, step, val) =>
    `<div class="option"><label for="${k}">${label}</label><input type="range" id="${k}" data-opt="${k}" min="${min}" max="${max}" step="${step}" value="${s[k]}"><b id="value-${k}">${val}</b></div>`;
  const toggle = (k, name) =>
    `<div class="option"><span>${name}</span>${button('toggle:' + k, `<i></i>${s[k] ? '开' : '关'}`, 'toggle ' + (s[k] ? 'on' : ''))}</div>`;
  ui.dialog(
    'settings',
    '系统选项',
    'OPTIONS',
    `
    <div class="option"><span>自定义按键</span><div class="choices bind-entry">${button("bindings:pc","PC 键鼠","alt")}${button("bindings:mobile","手机触控","alt")}${button("padmap","Xbox 手柄","alt")}</div></div>
    <div class="option"><span>必杀立绘与觉醒演出</span><div class="choices">${button('cutin', '选择立绘', 'alt')}${button('toggle:cutin', s.cutin ? '开' : '关', s.cutin ? 'chosen' : '')}</div></div>
    ${range('volume', '游戏音量', 0, 100, 1, s.volume + '%')}
    ${range('music', '战斗音乐', 0, 100, 1, s.music + '%')}
    ${range('ambience', '战场环境音', 0, 100, 1, s.ambience + '%')}
    ${range('radio', '战场无线电', 0, 100, 1, s.radio + '%')}
    <div class="option"><span>日语男声 · 中文字幕</span><div class="choices">
      ${button('radioDemo', '试听', 'alt')}
      ${button('toggle:radioText', s.radioText ? '字幕开' : '字幕关', s.radioText ? 'chosen' : '')}
    </div></div>
    ${range('zoom', '战斗视距', 0.84, 1.46, 0.01, Math.round(s.zoom * 100) + '%')}
    <div class="option"><span>画面精度</span><div class="choices">${['流畅', '均衡', '精细'].map((n, i) => button('quality:' + i, n, s.quality === i ? 'chosen' : '')).join('')}</div></div>
    ${toggle('adaptive', '动态分辨率　·　优先保持 60 帧')}
    ${toggle('cockpit', '全周天驾驶舱　'+ui.app.input.bindings.label('view'))}${range('cabinMotion', '座舱颠簸', 0, 150, 5, s.cabinMotion + '%')}
    ${range('combatMotion', '第三人称动态镜头', 0, 125, 5, s.combatMotion + '%')}
    ${toggle('shake', '镜头震动')}${toggle('damage', '伤害数值')}${toggle('combatPanel', '实时伤害与防御面板')}${toggle('fps', '显示帧率')}${toggle('intro', '开场镜头')}
    <div class="actions">${button('restoreOptions', '恢复默认', 'alt')}${button('close', '完成', 'accent')}</div>`,
    'options'
  );
}
export function pause(ui) {
  if (ui.app.sim?.mission && !ui.app.sim.watching) {
    const s = ui.app.sim,
      m = s.mission;
    ui.dialog(
      'pause',
      m.name,
      '战役　/　' + missionNo(m),
      `<p>${m.tip}</p>
       <div class="vlist">${button('resume', '继续任务' + key('ESC'), 'accent') + button('restart', '重试本关') + button('help', '操作指南') + button('settings', '系统选项') + button('campaign', '返回战役地图') + button('hangar', '返回机库')}</div>`,
      'pause'
    );
    return;
  }
  if (ui.app.sim?.watching) {
    ui.dialog(
      'pause',
      '观战暂停',
      'CPU × CPU',
      `<p>点选机体跟随，数字键 1–8 选择前八架，Tab 循环全部视角，0 查看全景，空格暂停。</p>
       <div class="vlist">${button('resume', '继续观战', 'accent')}${button('restart', '重新开始')}${button('lineup', '更换阵容')}${button('hangar', '返回机库')}</div>`,
      'pause'
    );
    return;
  }
  ui.modal = 'pause';
  ui.layer.className = 'modal';
  ui.layer.innerHTML = `<div class="scrim"></div><div class="panel pause"><div class="panel-head"><h3>战斗暂停</h3><span>PAUSE</span></div>
     <p>${modes[ui.cfg.mode].name}　 /　 ${ui.cfg.mode === RAID ? arenas[raidMap].name : ui.cfg.mode === ARMADA ? '轨道战区' : arenas[ui.cfg.map].name}　 /　 ${levelSummary(ui.cfg)}</p>
     <div class="vlist">${button('resume', '继续战斗' + key('ESC'), 'accent')}${button('help', '操作指南' + icon('controls'))}${button('settings', '系统选项' + icon('settings'))}${button('restart', '重新开始' + icon('rotate'))}${button('hangar', '返回机库' + icon('cube'))}</div></div>`;
}
