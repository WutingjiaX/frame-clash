import { raidKits } from '../raidKits.js';
import { probeFor } from './probes.js';
import { ARMADA, RAID } from '../content/modes.js';
import { chassis, units, HINU, XFRAME } from '../content/roster.js';
export { chassis };

// One mapping for hangar selection, streaming, battle and the rig builder.
// Decks share the studio skeleton. Dedicated rigs declare their own model.
export const deckFor = (id) => chassis[id]?.deck;
export const slots = chassis.map((unit, id) => ({
  aliases: unit.aliases,
  code: units[id].code,
  en: units[id].en,
  custom: id === XFRAME,
  model: unit.model || deckFor(id)
}));
function models(ids) {
  return ids.map((id) => slots[id]?.model).filter(Boolean);
}
export function hangarAssets(id, mounted = false) {
  return ['dock', 'arsenal', 'salvage', ...models([id]), ...(mounted ? ['modules'] : [])];
}
export function battlefield({ ids, map, campaign = false, mode = 0, drill = false, boss = 0, mounted = false }) {
  const pilots = new Set(ids);
  // Mission reinforcements and the live move viewer spawn after the first frame.
  if (campaign) for (const id of [0, 1, 2]) pilots.add(id);
  if (drill) {
    pilots.add(0);
    pilots.add(1);
    if(ids.some(id=>units[id]?.unicorn))pilots.add(HINU);
  }
  const kits = new Set([
    'salvage',
    'arsenal',
    'cockpit',
    mounted ? 'modules' : 'hardware',
    'armada',
    ...models([...pilots])
  ]);
  if (mode === RAID) kits.add(raidKits[boss === 1 ? 1 : 0]);
  if (map === 3 || campaign || mode === ARMADA) kits.add('fleet');
  if (map !== 3 || campaign) {
    kits.add('terrain');
    kits.add('port');
    kits.add('dock');
  }
  if (campaign) for (const name of ['reentry', 'odessa', 'chronicle']) kits.add(name);
  return {
    kits: [...kits],
    probe: probeFor(map),
    pilots: [...pilots],
    battle: true,
    boss: mode === RAID ? boss : null
  };
}
