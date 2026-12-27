import { cyan, lime, orange, white, font } from './style.js';
import { order, urgent } from '../radio/orders.js';

// Derive subtitles from the node that actually started, never from a queued event.
export function transmission(hud, sim) {
  const { audio, s, cockpit, input } = hud.app;
  const voice = audio.radio?.voice;
  if (!s.radioText || !voice || sim.result || (sim.cd && sim.mission)) return;
  const { cue, priority, start, end } = voice;
  const time = audio.ctx.currentTime;
  if (time < start || time >= end) return;
  // Keep the full campaign text and its input hints readable, including gamepad hints.
  const signal = sim.signals?.at(-1);
  const briefing = signal && !sim.wide && signal.t + signal.length >= sim.t;
  if (briefing && priority === order && !cue.pilot) return;

  const c = hud.ctx, center = hud.w * .5;
  const color = priority >= urgent ? orange : cue.pilot ? lime : cyan;
  const span = Math.min(hud.w * .82, 118 + cue.text.length * 17);
  const p = sim.player;
  let y = hud.h - 119;
  if (cockpit?.active || input.touch) y = hud.h * .25;
  else if (sim.watching) {
    const top = Math.max(82, 79 / hud.scale);
    y = sim.raid ? top + 127 : briefing || hud.alertT > 0 || p.act?.support ? top + 80 : top;
  } else if (p.down || p.escapeWindow || p.riposte || p.bindTime || p.pursueTime) y = hud.h * .255;
  else if (sim.armada) y = hud.h - 186;
  else if (p.guard) y = hud.h - 165;
  const x = center - span / 2;
  c.save();
  c.globalAlpha = Math.min(1, (time - start) * 14, (end - time) * 9);
  hud.bar(x, y - 16, span, 32, 'rgba(3,14,27,.89)', 8);
  for (let i = 0; i < 5; i++) {
    const height = 3 + Math.abs(Math.sin(i * 1.67 + time * 14)) * (i === 2 ? 14 : 9);
    hud.rect(x + i * 4 + 15, y - height / 2, 2, height, color);
  }
  hud.text(cue.pilot ? '机师' : '管制', x + 56, y + 1, 14, color, 'center', font, 750);
  hud.line(x + 81, y - 8, x + 81, y + 8, '#92bed26e');
  hud.text(cue.text, x + 94, y + 1, 16, white, 'left', font, 600, 0, span - 107);
  c.restore();
}
