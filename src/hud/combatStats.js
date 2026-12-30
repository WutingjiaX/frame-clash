import { SQUAD } from '../content/modes.js';
import { cyan, dark, font, lime, pale, silver, thin, type, white } from './style.js';

const seconds = 5;
const amber = '#ffb170';

// Sample cumulative HP changes on the simulation clock, including shots against ships and bosses.
// A bucket spans 100 ms at most. No hit logs travel over the network or enter replay state.
export class CombatMeter {
  tracks = new WeakMap();

  sample(sim) {
    const t = sim.t;
    for (const a of sim.actors) {
      let m = this.tracks.get(a);
      if (!m || t < m.time || a.dealt < m.dealt || a.received < m.received) {
        m = { time: t, dealt: a.dealt, received: a.received, hits: [], out: 0, incoming: 0 };
        this.tracks.set(a, m);
      }
      m.time = t;
      const hits = m.hits;
      while (hits.length && t - hits[0].t >= seconds) {
        const old = hits.shift();
        m.out -= old.out;
        m.incoming -= old.incoming;
      }
      const out = a.dealt - m.dealt,
        incoming = a.received - m.received;
      if (!out && !incoming) continue;
      let last = hits.at(-1);
      if (!last || t - last.t >= 0.1) {
        last = { t, out: 0, incoming: 0 };
        hits.push(last);
      }
      last.out += out;
      last.incoming += incoming;
      m.out += out;
      m.incoming += incoming;
      m.dealt = a.dealt;
      m.received = a.received;
    }
    return this.tracks.get(sim.player);
  }
}

function compact(h, x, y, a) {
  const d = a.defense;
  h.rect(x, y, 208, 48, dark);
  h.rect(x, y, 2, 48, cyan);
  const cell = (i, title, value, color) => {
    const left = x + 10 + i * 66;
    h.text(title, left, y + 12, 13, silver);
    h.text(value, left, y + 33, 21, color, 'left', type, 700, 0, 60);
  };
  cell(0, '输出', a.dealt, cyan);
  cell(1, '承伤', a.received, amber);
  cell(2, '减伤', d.saved, lime);
}

// Clear the existing objective, ship target and reserve readouts above the panel.
function panelTop(sim, cabin) {
  if (cabin) return 9;
  if (sim.mission) return sim.watching && !sim.wide ? 210 : 193;
  if (sim.watching) return 116;
  if (sim.armada) return 213;
  if (sim.mode === SQUAD) return sim.fleet ? 163 : 139;
  return sim.training && sim.fleet ? 137 : 117;
}

// Anchor the interactive list to the same HUD transform as the canvas. Tight
// layouts still have a disclosure button instead of covering controls or gauges.
function boardSlot(h, x, y, zoom, width, space) {
  const scale = h.scale * zoom;
  return {
    left: x * h.scale,
    top: y * h.scale,
    scale,
    width,
    rows: Math.max(0, Math.min(5, Math.floor((space / zoom - 34) / 25))),
    maxHeight: (h.h - y - 36) / zoom
  };
}

export function combatPanel(h, sim, meter, cabin) {
  const a = sim.player,
    d = a.defense;
  if (!d || sim.cd > 0 || sim.cfg.driveTest || sim.story?.restricted || h.app.s.combatPanel === false) return;
  const pad = h.app.input.padUI;
  if (cabin && !h.app.input.touch && (sim.mission || sim.armada)) {
    compact(h, 86, 6, a);
    return boardSlot(h, 86, 56, 1, 208, 0);
  }
  if (h.app.input.touch || h.w < 1080 || h.h < 640) {
    const x = pad ? (pad.geometry.left + 9) / h.scale : 14;
    const y = sim.mission ? 194 : sim.raid && h.w < 920 ? 163 : pad ? (pad.geometry.top + 46) / h.scale : 101;
    h.ctx.save();
    h.ctx.translate(x, y);
    const zoom = h.app.input.touch ? Math.min(1.25, 0.83 / h.scale) : 1;
    h.ctx.scale(zoom, zoom);
    compact(h, 0, 0, a);
    h.ctx.restore();
    const slot = boardSlot(h, x, y + 51 * zoom, zoom, 208, 0);
    if (pad) {
      const limit = h.h * h.scale - pad.geometry.bottom - 6;
      slot.maxHeight = Math.max(74, (limit - slot.top) / slot.scale);
      slot.raise = Math.max(0, slot.top + slot.maxHeight * slot.scale - limit);
      slot.rows = Math.min(2, Math.max(0, Math.floor((slot.maxHeight - 34) / 25)));
    }
    return slot;
  }

  const x = cabin ? 83 : 44;
  const y = panelTop(sim, cabin);
  const ctx = h.ctx;
  ctx.save();
  ctx.translate(x, y);
  const room = h.h - y - 253 - h.mateOffset(sim) - (a.rack?.cells.filter(Boolean).length || 0) * 35;
  if (!cabin && !sim.watching && room < 106) {
    compact(h, 0, 0, a);
    ctx.restore();
    return boardSlot(h, x, y + 51, 1, 208, 0);
  }
  const scale = cabin ? 0.81 : sim.watching ? 1 : Math.min(1, room / 142);
  ctx.scale(scale, scale);
  const w = 246;
  if (sim.watching && !cabin) {
    h.rect(0, -28, w, 27, dark);
    h.text('跟踪  /  ' + (a.pilot || a.st.name), 15, -14, 14, pale, 'left', font, 600, 0, w - 30);
  }
  h.poly([0, 0, w, 0, w, 129, w - 13, 142, 0, 142], dark);
  h.rect(0, 0, 3, 74, cyan);
  h.rect(0, 76, 3, 66, lime);
  h.rect(12, 74, w - 24, 1, thin);
  h.rect(w / 2, 11, 1, 52, thin);
  const stat = (left, title, value, rate, color) => {
    h.text(title, left, 16, 14, pale);
    h.text(value, left + 95, 23, 29, color, 'right', type, 700, 0, 62);
    h.text('近5秒', left, 48, 13, silver);
    h.text((rate / seconds).toFixed(1) + '/s', left + 95, 48, 17, white, 'right', type, 600, 0, 58);
    h.rect(left, 62, 95, 3, thin);
    if (value) h.rect(left, 62, (95 * value) / (a.dealt + a.received), 3, color);
  };
  stat(15, '输出', a.dealt, meter.out, cyan);
  stat(136, '承伤', a.received, meter.incoming, amber);
  h.text('累计减伤', 15, 94, 15, pale);
  h.text(d.saved, w - 15, 94, 23, lime, 'right', type, 700);
  const count = (i, name, value) => {
    h.text(name, 15 + i * 56, 122, 13, silver, 'left', font);
    h.text(value, 64 + i * 56, 122, 17, value ? white : silver, 'right', type, 700, 0, 21);
  };
  count(0, '格挡', d.guards);
  count(1, '精防', d.parries);
  count(2, '拦截', d.blocks);
  count(3, '闪避', d.dodges);
  ctx.restore();
  const space = cabin ? 0 : sim.watching ? h.h - y - 410 : room - 146 * scale;
  return boardSlot(h, x, y + 146 * scale, scale, w, space);
}
