// Shared by the tiny web boot module and the full settings resolver. Keep this
// file free of simulation, UI, renderer and asset imports.
export function readSettings(key, defaults) {
  const result = { ...defaults };
  try {
    const raw = JSON.parse(localStorage.getItem('local-arena-v1-' + key) || '{}');
    for (const k in defaults) if (typeof raw?.[k] === typeof defaults[k]) result[k] = raw[k];
  } catch {}
  return result;
}

export function selectedSlot(slots, params, saved) {
  const view = params.get('view');
  const index = params.get('frame');
  if (view === 'loadout' && /^\d+$/.test(index) && slots[+index]) return +index;
  if (view === 'xframe') return slots.findIndex((s) => s.custom);
  const alias = params.get('unit')?.toLowerCase();
  if (alias) {
    if (view === 'motion') {
      const id = slots.findIndex((s) => s.en.toLowerCase() === alias || s.code.toLowerCase() === alias);
      if (id >= 0) return id;
    }
    const id = slots.findIndex((s) => s.aliases?.includes(alias));
    if (id >= 0) return id;
  }
  return Math.round(Math.max(0, Math.min(slots.length - 1, saved)));
}
