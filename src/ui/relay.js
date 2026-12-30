import { waves, repair, activeKey } from '../content/relay.js';
import { escapeHTML as esc, icon } from '../icons.js';
import { FX } from '../effects.js';
import { Chase } from '../chase.js';
import { broadcast } from '../spectator.js';

const keyName = input => (input.usingPad ? input.xbox : input.bindings).label(activeKey);

export function prepareWave(app) {
  const { sim: s, ui, input } = app;
  const index = s.cleared;
  input.clear();
  app.acc = 0;
  const commit = code => {
    if (app.sim !== s || !s.choose(code)) return;
    s.tape?.action(code);
    input.clear();
    input.padGate = true;
    ui.close();
    if (index) {
      app.ultimateView?.clear();
      app.portraits.clear();
      app.cockpit.reset();
      app.hud.reset();
      app.fx.destroy();
      app.fx = new FX(app.land, app.models);
      app.fx.quality = app.s.quality;
      app.chase = new Chase(app.camera, app.s);
      app.evadeSlow = 0;
      app.lastCmd = {};
    }
    if (s.watching) {
      broadcast(ui, s);
      ui.toast('第 ' + s.wave + ' 波　' + [...code].map(i => cards[i].name).join(' + '), 2000);
    } else {
      ui.battle();
      mountActives(app);
    }
    app.last = performance.now();
  };
  const cards = s.offer;
  if (s.watching) return commit('01');
  const roster = s.lineup[index].map(i => esc(ui.name(i))).join('　/　');
  const kit = s.equipped.map(c => `<span title="${c.text(c.rank)}">${c.name} <b>×${c.rank}</b></span>`).join('');
  ui.dialog(
    'draft',
    '战术整备',
    'ROGUELIKE',
    `
    <div class="wave-line"><div><b>第 0${index + 1} 波</b>${roster}</div>
    <div class="wave-path">${waves.map((n, i) => `<span class="${i === index ? 'next' : i < index ? 'won' : ''}">${i < index ? '✓' : n + ' 机'}</span>`).join('')}</div></div>
    <div class="pick-grid">${cards
      .map(
        (c, i) => `
      <button class="pick-card" data-type="${c.type}" aria-pressed="false">
       <div><em>0${i + 1}</em><span>${c.exclusive ? '专属 · ' : ''}${c.type}</span></div>
       ${icon(c.icon)}
       <small>${c.rank > 1 ? '升级　Lv.' + (c.rank - 1) + ' → ' : ''}Lv.${c.rank}${c.cooldown ? '　/　' + c.cooldown + ' s' : ''}</small>
       <strong>${c.name}</strong><p>${c.text(c.rank)}</p>
      </button>`
      )
      .join('')}</div>
    ${kit ? `<div class="wave-kit"><b>已装配</b>${kit}</div>` : ''}
    <div class="wave-foot"><button data-act="hangar">返回机库</button>
    <div>${input.touch ? '点按战术键' : esc(keyName(input))} 释放全部就绪主动能力　·　波间修复 ${repair}%<br>
    ${input.usingPad ? '方向键移动　A 选择　B 撤销　菜单出击' : input.touch ? '点选两项，再次点击可取消' : '数字键 1–5 选择　Enter 出击'}　·　已选能力更容易再次出现</div>
    <button class="wave-go" disabled></button></div>`,
    'relay-panel'
  );
  ui.layer.querySelector('.panel-head .close')?.remove();
  const p = s.hero;
  ui.layer
    .querySelector('.panel-head')
    .insertAdjacentHTML(
      'beforeend',
      `<b class="wave-hp">HP　${p.hp} / ${p.max}${index ? '　+' + Math.min(p.max - p.hp, Math.round((p.max * repair) / 100)) : ''}</b>`
    );
  const go = ui.layer.querySelector('.wave-go');
  const items = [...ui.layer.querySelectorAll('.pick-card')];
  let cursor = 0;
  const picks = new Set();
  function refresh() {
    items.forEach((item, i) => {
      item.setAttribute('aria-pressed', picks.has(i));
      item.classList.toggle('aimed', input.usingPad && cursor === i);
    });
    go.disabled = picks.size !== 2;
    go.textContent = picks.size === 2 ? '确认出击　›' : '选择能力　' + picks.size + ' / 2';
  }
  function toggle(i) {
    cursor = i;
    if (picks.has(i)) picks.delete(i);
    else if (picks.size < 2) picks.add(i);
    refresh();
  }
  items.forEach((item, i) => (item.onclick = () => toggle(i)));
  go.onclick = () => commit([...picks].join(''));
  ui.draftKey = k => {
    if (/^Digit[1-5]$/.test(k)) toggle(Number(k.at(-1)) - 1);
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      cursor = (cursor + (k === 'ArrowLeft' ? 4 : 1)) % 5;
      refresh();
      items[cursor].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    if (k === 'Space') toggle(cursor);
    if (k === 'Escape' && picks.size) toggle([...picks].at(-1));
    if (k === 'Enter' || k === 'NumpadEnter') go.click();
  };
  refresh();
}

function mountActives({ ui, input }) {
  const channel = document.createElement('aside');
  channel.className = 'wave-channel';
  const notice = (ui.waveNotice = document.createElement('span'));
  channel.append(notice);
  ui.main.append(channel);
  if (!ui.app.sim.abilities.length) return;
  const button = document.createElement('button');
  button.className = 'wave-actives';
  button.onpointerdown = e => {
    e.preventDefault();
    e.stopPropagation();
    if (!ui.modal) input.pulse[activeKey] = 1;
  };
  channel.prepend(button);
  ui.activeButton = button;
}

export function updateActives({ sim: s, ui, input }) {
  if (s.watching || s.phase !== 'fight') return;
  const notice = s.notice?.until > s.t ? '◆ ' + s.notice.label : '';
  if (notice !== ui.waveNotice.textContent) ui.waveNotice.textContent = notice;
  if (!s.abilities.length) return;
  const button = ui.activeButton;
  const names = s.abilities.map(
    ({ name, id }) => name + ' ' + (s.ready(id) ? '就绪' : Math.ceil(s.readyAt[id] - s.t) + 's')
  );
  const text = (input.touch ? '发动' : keyName(input)) + '　' + names.join('　');
  if (button.textContent !== text) button.textContent = text;
}
