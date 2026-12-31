import {pilotSettings,levelFields} from '../pilotLevels.js';
import { units, clamp } from '../common.js';
import { defaultLineup, extraUnits, validCount, switchTeamSizes } from '../formation.js';
import { VERSUS, SQUAD, TRAINING, modes, ARMADA, RAID, RELAY } from '../content/modes.js';
import { slots } from '../resources/catalog.js';
import { readSettings as load, selectedSlot } from './selection.js';

export const options = {
  cutin: true,
  volume: 54,
  music: 30,
  ambience: 26,
  radio: 75,
  radioText: true,
  zoom: 1,
  quality: 1,
  adaptive: true,
  shake: true,
  cockpit: false,
  cabinMotion: 100,
  combatMotion: 100,
  damage: true,
  combatPanel: true,
  fps: false,
  intro: true
};
const config = {
  ...defaultLineup,
  boss: 0,
  blue: 0,
  red: 0,
  alternate_blue: 0,
  alternate_red: 0,
  ...Object.fromEntries(Object.keys(extraUnits).map((key) => ['fit_' + key, 0])),
  mode: VERSUS,
  diff: 1,
  map: 0,
  fit_enemy: 0,
  fit_ally: 0,
  fit_other: 0
};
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
  const levels = load('config', { bossRank: -1, ...Object.fromEntries(levelFields.map(k => [k, -1])) });
  if ([0, 1, 2].includes(levels.bossRank)) cfg.bossRank = levels.bossRank;
  Object.assign(cfg, pilotSettings(levels));
  for (const k of Object.keys(config))
    cfg[k] = Math.round(
      clamp(
        cfg[k],
        0,
        k === 'boss' ? 1 : k === 'diff' ? 2 : k === 'mode' ? modes.length - 1 : k === 'map' ? 3 : units.length - 1
      )
    );
  for (const k of ['volume', 'music', 'ambience', 'radio']) s[k] = clamp(s[k], 0, 100);
  s.zoom = clamp(s.zoom, 0.84, 1.46);
  s.quality = clamp(Math.round(s.quality), 0, 2);
  cfg.slot = selectedSlot(slots, params, cfg.slot);
  if (params.get('map') === 'orbit') cfg.map = 3;
  const tier = params.get('quality');
  if (tier === 'low' || tier === 'high') s.quality = tier === 'low' ? 0 : 2;
  if (!modes[cfg.mode] || modes[cfg.mode].retired) cfg.mode = 0;
  for (const k of ['blue', 'red']) {
    if (cfg.mode === ARMADA) {
      // Older saves used the free-match counts even though fleets were always 2v2.
      if (!cfg['alternate_' + k] || !validCount(cfg[k])) cfg[k] = 2;
      if (!validCount(cfg['alternate_' + k])) cfg['alternate_' + k] = 1;
    } else if (!validCount(cfg[k]) || cfg.mode === VERSUS) cfg[k] = cfg.mode === SQUAD ? 2 : 1;
  }
  if (cfg.mode === SQUAD && cfg.blue + cfg.red === 2) cfg.mode = 0;
  if (params.get('view') === 'raid')
    Object.assign(cfg, {
      mode: RAID,
      boss: params.get('boss') === '1' ? 1 : 0,
      blue: validCount(+params.get('blue')) ? +params.get('blue') : 1
    });
  if (params.get('view') === 'armada') {
    switchTeamSizes(cfg, ARMADA);
    cfg.mode = ARMADA;
    for (const k of ['blue', 'red']) if (validCount(+params.get(k))) cfg[k] = +params.get(k);
  }
  if (params.get('view') === 'relay') cfg.mode = RELAY;
  if (params.get('view') === 'xframe') Object.assign(cfg, { mode: TRAINING, blue: 1, red: 1, enemy: 1, map: 0 });
  if (params.get('view') === 'damage')
    Object.assign(cfg, { mode: TRAINING, blue: 1, red: 1, enemy: 3, map: params.get('map') === 'orbit' ? 3 : 0 });
  return { s, cfg };
}
