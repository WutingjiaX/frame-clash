import { units, clamp, XFRAME } from '../common.js';
import { defaultLineup, validCount } from '../formation.js';
import { VERSUS, SQUAD, TRAINING, modes, ARMADA, RAID } from '../content/modes.js';
import { fromAlias } from '../resources/catalog.js';

export const options = {
  cutin: true,
  volume: 54,
  music: 30,
  ambience: 26,
  zoom: 1,
  quality: 1,
  adaptive: true,
  shake: true,
  cockpit: false,
  cabinMotion: 100,
  damage: true,
  fps: false,
  intro: true
};
const config = {
  ...defaultLineup,
  boss: 0,
  blue: 0,
  red: 0,
  fit_blue3: 0,
  fit_blue4: 0,
  fit_red3: 0,
  fit_red4: 0,
  mode: VERSUS,
  diff: 1,
  map: 0,
  fit_enemy: 0,
  fit_ally: 0,
  fit_other: 0
};
const clone = (v) => JSON.parse(JSON.stringify(v));
function load(k, def) {
  try {
    const raw = JSON.parse(localStorage.getItem('local-arena-v1-' + k) || '{}');
    const res = clone(def);
    for (const key in def) if (typeof raw[key] === typeof def[key]) res[key] = raw[key];
    return res;
  } catch {
    return clone(def);
  }
}
export function save(k, value) {
  try {
    localStorage.setItem('local-arena-v1-' + k, JSON.stringify(value));
  } catch {}
}

// Loading old saves must keep stable pilot/seat indices even when modes retire.
export function initialSettings(params) {
  const portable =
    matchMedia('(pointer:coarse)').matches || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4);
  const s = load('options', {
    ...options,
    quality: portable || navigator.hardwareConcurrency <= 4 ? 0 : options.quality
  });
  const cfg = load('config', config);
  for (const k of Object.keys(config))
    cfg[k] = Math.round(
      clamp(
        cfg[k],
        0,
        k === 'boss' ? 1 : k === 'diff' ? 2 : k === 'mode' ? modes.length - 1 : k === 'map' ? 3 : units.length - 1
      )
    );
  for (const k of ['volume', 'music', 'ambience']) s[k] = clamp(s[k], 0, 100);
  s.zoom = clamp(s.zoom, 0.84, 1.46);
  s.quality = clamp(Math.round(s.quality), 0, 2);
  const alias = fromAlias(params.get('unit'));
  if (alias >= 0) cfg.slot = alias;
  if (params.get('map') === 'orbit') cfg.map = 3;
  if (params.get('view') === 'motion') {
    const unit = params.get('unit')?.toLowerCase();
    const i = units.findIndex((u) => u.en.toLowerCase() === unit || u.code.toLowerCase() === unit);
    if (i >= 0) cfg.slot = i;
  }
  const tier = params.get('quality');
  if (tier === 'low' || tier === 'high') s.quality = tier === 'low' ? 0 : 2;
  if (!modes[cfg.mode] || modes[cfg.mode].retired) cfg.mode = 0;
  for (const k of ['blue', 'red'])
    if (!validCount(cfg[k]) || cfg.mode === VERSUS) cfg[k] = cfg.mode === SQUAD ? 2 : 1;
  if (cfg.mode === SQUAD && cfg.blue + cfg.red === 2) cfg.mode = 0;
  if (params.get('view') === 'raid')
    Object.assign(cfg, {
      mode: RAID,
      boss: params.get('boss') === '1' ? 1 : 0,
      blue: validCount(+params.get('blue')) ? +params.get('blue') : 1
    });
  if (params.get('view') === 'armada') cfg.mode = ARMADA;
  if (params.get('view') === 'xframe') Object.assign(cfg, { slot: XFRAME, mode: TRAINING, enemy: 1, map: 0 });
  if (params.get('view') === 'damage')
    Object.assign(cfg, { mode: TRAINING, enemy: 3, map: params.get('map') === 'orbit' ? 3 : 0 });
  if (params.get('view') === 'loadout' && /^\d+$/.test(params.get('frame')) && units[+params.get('frame')])
    cfg.slot = +params.get('frame');
  return { s, cfg };
}
