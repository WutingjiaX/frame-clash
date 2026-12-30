import { $, button, close } from './ui/widgets.js';
import { units } from './common.js';
import { moveTip, refreshMoveKeys, lobby } from './ui/hangar.js';
import { icon, escapeHTML as esc } from './icons.js';
import { modeHub } from './modeHub.js';
import { guide, settingsPanel, pause } from './ui/guide.js';
import { finishPreview, results } from './ui/results.js';
import { drawWorkshop } from './workshop.js';
export { $ } from './ui/widgets.js';
export class UI {
  constructor(app) {
    this.app = app;
    this.main = $('ui');
    this.layer = $('overlay');
    this.timer = 0;
    this.modal = '';
    this.langPad = false;
    document.addEventListener('click', (event) => {
      const b = event.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const [fn, v, t] = b.dataset.act.split(':');
      this.app.command(fn, v, t);
    });
    document.addEventListener('input', (event) => {
      const el = event.target;
      if (el.dataset.fit && this.modal === 'match') this.app.command('config', el.dataset.fit, el.value);
      if (el.dataset.opt) this.app.option(el.dataset.opt, +el.value);
      if (el.dataset.cal) this.app.calibrate(el.dataset.cal, +el.value, true);
    });
    document.addEventListener('pointerover', (e) => {
      const b = e.target.closest('button');
      if (b && !b.contains(e.relatedTarget)) this.app.audio.ui('hover');
    });
  }
  get cfg() {
    return this.app.cfg;
  }
  get settings() {
    return this.app.s;
  }
  get user() {
    return units[this.cfg.slot];
  }
  name(i) {
    return this.app.models[i]?.name || units[i].name;
  }
  promptKeys(text) {
    if (!this.app.input.usingPad) return this.app.input.bindings.prompt(text);
    const keys = { J: 'fire', K: 'melee', U: 'sub', I: 'ex', O: 'ult', L: 'rail', T: 'dummy', '; + U': 'barrier' };
    return text.replace(/; \+ U|\b[JKUIOLT]\b/g, (k) => this.app.input.xbox.label(keys[k]));
  }
  toast(text, time = 2600, controls = false) {
    this.drillPrompt = controls ? text : null;
    $('toast').textContent = controls ? this.promptKeys(text) : text;
    $('toast').classList.add('show');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => $('toast').classList.remove('show'), time);
  }
  moveTip(text, kind, pad) {
    return moveTip(this, text, kind, pad);
  }
  refreshMoveKeys() {
    return refreshMoveKeys(this);
  }
  selectRow(direction) {
    // Rows flex independently. Aim for the nearest centre in the target row.
    const buttons = [...this.main.querySelectorAll('.slots .weapon')];
    const active = buttons[this.cfg.slot];
    if (!active) return;
    const rows = [...new Set(buttons.map((b) => b.offsetTop))];
    if (rows.length < 2) return;
    const y = rows[(rows.indexOf(active.offsetTop) + direction + rows.length) % rows.length];
    const center = (b) => b.offsetLeft + b.offsetWidth / 2;
    const distance = (b) => Math.abs(center(b) - center(active));
    const target = buttons.filter((b) => b.offsetTop === y).sort((a, b) => distance(a) - distance(b))[0];
    this.app.command('slot', buttons.indexOf(target));
  }
  lobby() {
    return lobby(this);
  }
  battle() {
    this.close();
    this.main.className = this.app.input.touch ? 'battle mobile' : 'battle';
    this.main.innerHTML =
      button('pause', icon('pause'), 'battle-pause', '暂停 Esc') +
      button('cockpit', '', 'view-seat') +
      `<div id="touch" class="touch"></div>`;
    this.cameraButton();
    if (this.app.loadout.trial) this.main.insertAdjacentHTML('beforeend', this.app.loadout.trainingBar());
    this.app.input.touchUI();
  }
  cameraButton() {
    const btn = this.main.querySelector('.view-seat');
    if (!btn) return;
    const on = this.app.cockpitOn;
    btn.setAttribute('aria-pressed', String(on));
    const view = this.app.input.usingPad ? this.app.input.xbox.label('view') : this.app.sim?.watching ? 'F2' : this.app.input.bindings.label('view');
    btn.title = (on ? '切换至第三人称  ' : '切换至全周天驾驶舱  ') + view;
    btn.setAttribute('aria-label', btn.title);
    btn.innerHTML = `<svg width="21" height="15" viewBox="0 0 24 17" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M1.5 14.5V7L6 2h12l4.5 5v7H18L16 12H8l-2 2.5Z M8 7.5h8M12 5v5"/></svg><span>${on ? '第三人称' : '驾驶舱'}</span><kbd>${view}</kbd>`;
  }
  close() {
    this.draftKey = null;
    this.layer.innerHTML = '';
    this.layer.className = '';
    this.modal = '';
  }
  dialog(type, name, tag, content, extra = '') {
    this.modal = type;
    this.layer.className = 'modal';
    this.layer.innerHTML = `<div class="scrim" data-act="close"></div><div class="panel ${extra}">
       <div class="panel-head"><h3>${name}</h3><span>${tag}</span>${close()}</div>
       <div class="panel-body">${content}</div></div>`;
  }
  match() {
    modeHub(this);
  }
  guide() {
    return guide(this);
  }
  settingsPanel() {
    return settingsPanel(this);
  }
  onlineMenu() {
    this.dialog(
      'pause',
      '联机战斗',
      'LIVE',
      `<p>比赛仍在进行。主动退出将判本队负。</p><div class="net-actions">${button('resume', '继续战斗', 'accent')}${button('netLeave', '认输并退出')}</div>`
    );
  }
  pause() {
    return pause(this);
  }
  finishPreview() {
    return finishPreview(this);
  }
  results(r) {
    return results(this, r);
  }
  multi() {
    const group = this.app.batch;
    const rows = group
      .map(
        ({ slot, file }, i) => `<div class="block multi-row">
      <div class="file-info"><b title="${esc(file.name)}">${esc(file.name)}</b><span>${(file.size / 1048576).toFixed(2)} MB</span></div>
      <div class="choices">${units.map((u, k) => button('assign:' + i + ':' + k, u.code + '　' + u.name, slot === k ? 'chosen' : '')).join('')}</div>
      ${this.app.models[slot] ? '<p>将替换 ' + esc(this.app.models[slot].name) + '，原文件保留。</p>' : ''}
    </div>`
      )
      .join('');
    this.dialog(
      'group',
      '批量装配',
      'LOCAL MODELS',
      rows +
        `<p>为每一台模型选择武装。选择已分配的槽位时，两个模型会互换位置。装配后可分别调整朝向和关节。</p>
     <div class="actions">${button('close', '取消', 'alt')}${button('equipGroup', '装配 ' + group.length + ' 台', 'accent')}</div>`,
      'group-import'
    );
  }

  model(section = this.workSection) {
    drawWorkshop(this, section);
  }
}
