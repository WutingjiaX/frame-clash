import { weaponResults } from '../simulation/match.js';
import { escapeHTML } from '../icons.js';

// Shares attribution and tie order with the results screen. The denominator
// includes every source, even when the compact board can only fit one row.
export function weaponRows(a) {
  if (!a.dealt) return [];
  return weaponResults([a])
    .filter(row => row.damage > 0)
    .map(({ name, damage }) => ({
      name,
      damage,
      share: (damage * 100) / a.dealt
    }));
}

export class WeaponBoard {
  expanded = false;
  hide() {
    if (this.root?.isConnected) this.root.remove();
  }
  create() {
    const root = document.createElement('section');
    root.className = 'weapon-board';
    root.setAttribute('aria-label', '实时武器伤害');
    root.innerHTML =
      '<button type="button"><strong>武器伤害</strong><span></span><b></b></button><div class="weapon-ledger"></div>';
    this.root = root;
    this.button = root.firstElementChild;
    this.list = root.lastElementChild;
    this.button.onclick = () => {
      this.expanded = !this.expanded;
      this.render();
      this.list.scrollTop = 0;
    };
    // Scrolling an expanded list must not zoom the camera or fire weapons.
    for (const event of ['wheel', 'pointerdown', 'mousedown'])
      root.addEventListener(event, e => e.stopPropagation());
  }
  update(parent, a, slot) {
    if (!this.root) this.create();
    if (this.root.parentElement !== parent) parent.append(this.root);
    const prev = this.slot;
    const { left, top, scale, width, rows, maxHeight, raise = 0 } = slot;
    if (
      !prev ||
      prev.left !== left ||
      prev.top !== top ||
      prev.scale !== scale ||
      prev.width !== width ||
      prev.maxHeight !== maxHeight ||
      prev.raise !== slot.raise
    ) {
      this.root.style.cssText = `left:${left}px;top:${top}px;transform:scale(${scale});--board-width:${width}px;--list-height:${maxHeight - 30}px;--raise:${raise}px`;
    }
    this.slot = slot;
    if (this.actor === a && this.total === a.dealt && prev?.rows === rows) return;
    if (this.actor !== a) this.list.scrollTop = 0;
    this.actor = a;
    this.total = a.dealt;
    this.rows = weaponRows(a);
    this.render();
  }
  render() {
    const full = this.expanded;
    const visible = full ? this.rows : this.rows.slice(0, this.slot.rows);
    this.root.classList.toggle('is-expanded', full);
    this.button.setAttribute('aria-expanded', String(full));
    this.button.querySelector('span').textContent = this.rows.length
      ? visible.length && visible.length < this.rows.length
        ? `前 ${visible.length} / ${this.rows.length}`
        : `${this.rows.length} 项`
      : '等待命中';
    this.button.querySelector('b').textContent = full ? '收起 −' : '展开 +';
    this.list.innerHTML = visible
      .map(({ name, damage, share }) => {
        const label = full ? name : name.replace(/^[A-Z0-9-]+\s+(?=\S)/, '');
        const pct = share < 0.1 ? '<0.1' : String(+share.toFixed(1));
        return `<div style="--share:${share}%"><span>${escapeHTML(label)}</span><strong>${damage}</strong><small>${escapeHTML(pct)}%</small></div>`;
      })
      .join('');
  }
}
