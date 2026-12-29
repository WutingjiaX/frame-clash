// Upper-body direction in local radians. Legs, sockets and blade paths keep their
// own solvers. Each action has a load, a release and a counterstroke.
import { smoothstep as ease, sat } from '../common.js';
import { contactPhase } from '../melee.js';
import { swingProgress } from '../swingMotion.js';

// Duration for impulses, release phase, recoil pitch, twist, arm spread,
// elbow preload, shoulder follow-through. Sustained actions use the act clock.
const score = {
  rifle: [0.49, 0.12, 0.09, 0.11, 0.06, 0.09, 0.11],
  mortar: [0.79, 0.22, 0.23, -0.08, 0.24, 0.22, 0.26],
  scatter: [0.34, 0.1, 0.1, 0.19, 0.13, 0.12, 0.12],
  palm: [0.43, 0.13, 0.11, 0.16, 0.17, 0.23, 0.14],
  magnum: [0.72, 0.13, 0.17, 0.18, 0.13, 0.16, 0.21],
  salvo: [0.78, 0.28, 0.12, 0.02, 0.32, 0.17, 0.18],
  signal: [0.76, 0.31, -0.08, -0.24, 0.41, 0.34, 0.17],
  cast: [0.66, 0.28, -0.14, 0.32, 0.48, 0.25, 0.19],
  field: [0.74, 0.28, 0.09, -0.17, 0.26, 0.33, 0.2],
  shield: [0.48, 0.19, 0.1, -0.23, 0.1, 0.19, 0.18],
  brace: [0.42, 0.33, 0.12, 0.08, 0.11, 0.21, 0.13],
  beam: [1, 0.26, 0.15, 0.06, 0.14, 0.15, 0.22],
  siege: [1, 0.42, 0.24, 0.14, 0.17, 0.28, 0.31],
  chest: [1, 0.21, 0.18, 0, 0.26, 0.12, 0.18],
  rails: [1, 0.21, 0.11, 0, 0.19, 0.05, 0.14],
  deploy: [1, 0.4, -0.12, 0.13, 0.32, 0.29, 0.25],
  sword: [0.54, 0.41, -0.14, 0.24, 0.17, 0.26, 0.18],
  twin: [0.44, 0.36, -0.12, 0.32, 0.22, 0.23, 0.19],
  hammer: [0.67, 0.45, -0.22, 0.29, 0.23, 0.31, 0.28],
  lunge: [0.55, 0.37, -0.21, 0.15, 0.14, 0.3, 0.21],
  wheel: [0.62, 0.46, -0.11, 0.37, 0.19, 0.25, 0.19],
  knife: [0.3, 0.36, -0.17, 0.29, 0.13, 0.21, 0.13],
  feint: [0.43, 0.36, -0.17, -0.31, 0.22, 0.18, 0.17],
  command: [0.65, 0.26, -0.16, 0.26, 0.34, 0.29, 0.23],
  type: [0.45, 0.13, 0.12, -0.14, 0.13, 0.17, 0.12],
  summon: [1, 0.45, -0.19, 0.04, 0.45, 0.26, 0.26],
  volley: [0.48, 0.14, 0.07, 0.08, 0.08, 0.09, 0.1],
  ice: [0.56, 0.3, -0.18, 0.28, 0.14, 0.27, 0.24],
  head: [0.21, 0.16, 0.03, 0, 0, 0, 0.04]
};
// Stable roster order. J K U I O L, with separate form vocabularies below.
const sets = [
  ['rifle', 'sword', 'signal', 'lunge', 'beam'],
  ['mortar', 'hammer', 'salvo', 'siege', 'mortar'],
  ['scatter', 'twin', 'cast', 'feint', 'deploy'],
  ['rifle', 'sword', 'signal', 'mortar', 'siege'],
  ['palm', 'hammer', 'chest', 'lunge', 'summon'],
  ['type', 'hammer', 'command', 'type', 'summon'],
  ['rifle', 'sword', 'cast', 'beam', 'siege'],
  ['scatter', 'twin', 'command', 'lunge', 'beam'],
  ['rifle', 'twin', 'signal', 'chest', 'salvo', 'rails'],
  ['rifle', 'twin', 'cast', 'lunge', 'hammer', 'wheel'],
  ['palm', 'sword', 'salvo', 'ice', 'hammer', 'field', 'ice', 'salvo'],
  ['magnum', 'sword', 'volley', 'shield', 'hammer', 'mortar']
];
const transformed = {
  9: ['rifle', 'wheel', 'cast', 'lunge', 'hammer', 'wheel'],
  10: ['lunge', 'twin', 'wheel', 'lunge', 'hammer', 'brace', 'wheel'],
  11: ['rifle', 'twin', 'signal', 'lunge', 'salvo', 'lunge']
};
const names = ['J', 'K', 'U', 'I', 'O', 'L', 'M', 'aux'];
const triggers = [
  'shots',
  'sub',
  'ex',
  'rail',
  'overdrive',
  'field',
  'guardBeam',
  'silo',
  'gatling',
  'headGun'
];
const cues = ['J', 'U', 'I', 'L', 'O', 'barrier', 'shieldBeam', 'missiles', 'aux', 'M'];
const extra = {
  growth: 'summon',
  barrier: 'field',
  shieldBeam: 'shield',
  missiles: 'salvo',
  aux: 'volley',
  M: 'head',
  guard: 'brace',
  cut: 'sword',
  knife: 'knife'
};
const actions = {
  ult: 'O',
  assemble: 'O',
  sign: 'O',
  collapse: 'O',
  overdriveCut: 'cut',
  unibeam: 'U',
  xiphias: 'L',
  calidus: 'I',
  gravity: 'I',
  cannon: 'I',
  bazooka: 'I',
  orbit: 'I',
  thrust: 'I'
};
function action(h) {
  if (!h) return '';
  if (h.rx != null || h.dragon != null) return names[h.rx ?? h.dragon];
  if (h.knife) return 'knife';
  if (h.spin) return 'L';
  if (h.over) return 'O';
  if (h.kind === 'slash') return 'K';
  return actions[h.kind] || '';
}
export function sampleGesture(p, id, a, dt) {
  const h = a.act,
    hit = h?.kind === 'slash' || h?.kind === 'thrust';
  const held = action(h);
  let cue = '';
  for (let i = 0; i < triggers.length; i++) {
    const v = a[triggers[i]] || 0;
    if (v > p.timers[i] + 0.0001) cue = cues[i];
    p.timers[i] = v;
  }
  if (a.field && cue === 'U') cue = 'barrier';
  if (a.desk) {
    if (a.desk.level > p.level) cue = 'growth';
    p.level = a.desk.level;
  }
  // The shoulder launcher increments shots too, but doesn't use the rifle.
  if (id === 3 && cue === 'J' && p.move === 'I' && a.recoilTime <= 0) cue = '';
  const interrupted = a.down || a.dead || a.stun > 0 || a.broken > 0;
  if (interrupted) {
    p.impulse = '';
    p.age = 0;
  } else if (cue || held) {
    if (cue || p.impulse !== held) p.age = 0;
    p.impulse = held || cue;
  }
  p.age += dt;
  const alt = id === 11 ? (h?.nt ?? h?.tonfa ?? a.awake) : a.awake;
  const bank = (alt && transformed[id]) || sets[id];
  let key = interrupted ? '' : held || p.impulse;
  let style = bank?.[names.indexOf(key)] || extra[key] || 'brace';
  if (!held && p.age >= score[style][0]) key = p.impulse = '';
  if (!key && a.guard && !interrupted) {
    key = 'guard';
    style = 'brace';
  }
  const [duration, release, pitch, yaw, spread, bend, follow] = score[style];
  const u =
    held && h.len
      ? hit
        ? swingProgress(h)
        : sat(h.t / h.len)
      : key === 'guard'
        ? Math.min(0.48, (a.guardTime || 0) / 0.38)
        : sat(p.age / duration);
  const beat = hit ? contactPhase(h) : release;
  const side = (h?.step % 2 ? -1 : 1) * (key === 'J' && a.gunSide === 1 ? -1 : 1);
  const wind = ease(u, 0, beat * 0.55) * (1 - ease(u, beat * 0.55, beat));
  const drive = ease(u, beat * 0.55, beat + 0.065) * (1 - ease(u, held && !hit ? 0.74 : beat + 0.14, 0.91));
  const rebound = ease(u, 0.54, 0.79) * (1 - ease(u, 0.79, 1));
  // Keep solved contact and weapon origins exact. Secondary motion continues
  // on armour and head while the hands are constrained.
  const lock = hit ? 1 - ease(Math.abs(u - beat), 0.105, 0.28) : 0;
  const free = key ? 1 - lock : 0;
  const force = free * (drive - 0.83 * wind - 0.26 * rebound);
  p.move = key;
  p.style = style;
  p.phase = u;
  p.lock = lock;
  p.beat = beat;
  p.pitch = -pitch * force;
  p.yaw = side * yaw * force;
  p.open = spread * free * (wind * 0.72 + drive - 0.19 * rebound);
  p.curl = bend * free * (wind + 0.56 * drive);
  p.follow = follow * (drive - 0.5 * wind - 0.46 * rebound) * (key ? 1 : 0);
  p.changed =
    key !== p.lastKey ||
    h?.step !== p.step ||
    h?.form !== p.form ||
    interrupted !== p.hurt ||
    !!a.awake !== p.awake;
  p.lastKey = key;
  p.step = h?.step;
  p.form = h?.form;
  p.hurt = interrupted;
  p.awake = !!a.awake;
}
