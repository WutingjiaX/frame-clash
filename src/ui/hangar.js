import {levelSummary} from '../pilotLevels.js';
import { TRAINING, SQUAD, ARMADA, RAID, RELAY, modes } from '../content/modes.js';
import { escapeHTML as esc, icon, moveIcons } from '../icons.js';
import { units, arenas } from '../common.js';
import { button, ib, $ } from './widgets.js';
import { loadoutMoves, auxiliaryMoves } from '../showcase.js';
import { formatSize, sizes } from '../formation.js';
import { raidSpec } from '../raidData.js';
export function lobby(ui) {
  ui.close();
  ui.main.className = ui.app.input.touch ? 'lobby handheld' : 'lobby';
  const { cfg: c, user: u } = ui,
    model = ui.app.models[c.slot],
    title = esc(ui.name(c.slot));
  const cards = units
    .map((m, i) => {
      const name = ui.name(i);
      return button(
        'slot:' + i,
        icon(i, 'silhouette') + '<span class="sel-name">' + esc(name) + '</span>',
        'weapon' + (i === c.slot ? ' active' : '') + (ui.app.models[i] ? ' imported' : ''),
        '装备槽 ' + m.code + ' · ' + name,
        i === c.slot
      );
    })
    .join('');
  const moves = loadoutMoves(u)
    .map(
      ({ i, name, key, tip, kind }) =>
        `<div class="move${kind ? ' auxiliary-move' : ''}" title="${esc(ui.moveTip(tip || u.tips[i], kind, ui.app.input.usingPad))}"><div class="move-icon">${icon(moveIcons(i, c.slot))}</div><span>${u.sf || u.sword ? esc(name).replace(' ', ' <br>') : esc(name)}</span><kbd>${ui.app.input.usingPad ? ui.app.input.xbox.move(u, i, kind) : ui.app.input.bindings.shortcut(key)}</kbd></div>`
    )
    .join('');
  const row = (label, small, big, i, tab) =>
    button(
      'match:' + tab,
      `${icon(i)}<div><small>${label}</small><b>${big}</b> <span>${small}</span></div>${icon('down', 'dd')}`,
      'select-cell'
    );
  ui.main.innerHTML = `
      <div class="shade"></div>
      <header>
       <div class="brand">${icon('logo')}<h1>机动对战</h1><em></em><span>LOCAL <b>PV<span class="smE">E</span></b></span></div>
       <nav><div id="pilot-hub">${ui.app.pilots.badge()}</div>${button('help', icon('controls') + '<span>操作指南</span>', 'square text', '操作指南 H')}${button('audio', icon(ui.settings.volume ? 'volume' : 'mute'), 'square', '声音 F3')}${ib('fullscreen', '全屏') + ib('settings', '选项')}</nav>
      </header>
      ${ui.app.loadout.entry(c.slot)}
      <main class="loadout" style="--kit:${u.ui}">
       <section class="sortie">
         <div class="loadout-label"><i></i> 武装配置 <span>LOADOUT &nbsp; / &nbsp; ${String(c.slot + 1).padStart(2, '0')} · ${units.length}</span></div>
         <h2 class="${title.replace(/\s/g, '').length > 6 ? 'smaller' : ''}" title="${title}">${title}</h2>
         <div class="role"><strong>${u.role}</strong><em>${u.en}</em><span>HP <b>${u.hp}</b></span></div>
         <p class="move-desc">${ui.promptKeys(u.desc)}</p>
       </section>
       <section class="slots" aria-label="选择机体">${cards}</section>
       <section class="move-list${auxiliaryMoves(u).length ? ' extended-list' : ''}${u.sf || u.sword ? ' sf-list' : u.office || u.pt30 ? ' office-list' : ''}">${moves}</section>
       <div class="models">${button('model', icon('cube') + '机体装配台' + icon('arrow'), 'model-btn', '预览机体、导入与调整本地模型')}
        ${!ui.app.input.touch ? button('nuDemo:start', icon('play') + '实机演示', 'model-btn nu-launch') : `<span>${model ? esc(model.rigType) : u.office ? '自带工位' : '原装机体'}</span>`}
       </div>
      </main>
      <div class="orbit">${icon('rotate')}拖动旋转<i></i>${icon('mouse')}滚轮缩放</div>
      <div class="stage-config">
        ${row('模式选择', c.mode < 2 || c.mode === TRAINING ? formatSize(sizes(c)) : modes[c.mode].tag, modes[c.mode].name, 'target', 'mode')}
        ${row(c.mode === RAID ? '讨伐目标' : '战场', '', c.mode === RAID ? raidSpec(c).name : c.mode === ARMADA ? '轨道战区' : arenas[c.map].name, 'pin', 'map')}
        ${row(c.mode === TRAINING ? '训练目标' : '出击编成', c.mode === TRAINING ? '' : levelSummary(c), c.mode === RELAY ? '7 波 · 五选二' : c.mode === RAID ? sizes(c).blue + ' 机协同' : c.mode === SQUAD || c.mode === ARMADA ? '我方 ' + sizes(c).blue + '　敌方 ' + sizes(c).red : esc(ui.name(c.enemy)), 'level', 'enemy')}
        ${button('start', `<span>出击</span><small>ENTER ${icon('enter')}</small><b>❯❯</b>`, 'deploy')}
      </div>
    `;
}
export function refreshMoveKeys(ui) {
  if (ui.drillPrompt) $('toast').textContent = ui.promptKeys(ui.drillPrompt);
  if (ui.app.screen === 'battle') ui.cameraButton();
  if (ui.app.screen !== 'home') return;
  const desc = ui.main.querySelector('.move-desc');
  if (desc) desc.textContent = ui.promptKeys(ui.user.desc);
  const { usingPad, xbox } = ui.app.input,
    u = ui.user;
  const moves = loadoutMoves(u);
  ui.main.querySelectorAll('.move-list .move').forEach((el, index) => {
    const m = moves[index];
    if (!m) return;
    el.querySelector('kbd').textContent = usingPad ? xbox.move(u, m.i, m.kind) : ui.app.input.bindings.shortcut(m.key);
    el.title = ui.moveTip(m.tip || u.tips[m.i], m.kind, usingPad);
  });
}
export function moveTip(ui, text, kind, pad) {
  if (!pad) return ui.app.input.bindings.prompt(text);
  if (text.includes('雷神之兜')) return text;
  const g = (k) => ui.app.input.xbox.label(k);
  if (kind)
    return (
      {
        barrier: '召回浮游炮结盾，按 ' + g('sub') + ' 提前解除。',
        vulcan: '按住连射，消耗推进能量。',
        gatling: text.includes('右臂机枪') ? '按住持续射击。' : text,
        shieldBeam: '举盾发射，盾牌损坏后停用。',
        missile: '举盾齐射四枚导弹，独立装填。'
      }[kind] || text
    );
  return text
    .replace('. + J', g('gatling'))
    .replace('M 头炮', g('vulcan') + ' 头炮')
    .replace('; + J', g('shieldBeam'))
    .replace('; + U', g('barrier'))
    .replace('U 可提前', g('sub') + ' 可提前')
    .replace('; + I', g('missile'))
    .replace('长按 O', '长按 ' + g('ult'))
    .replace('独立键 L', '独立键 ' + g('rail'));
}
