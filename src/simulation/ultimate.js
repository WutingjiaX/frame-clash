import { rxDuration } from '../rxTiming.js';
import { MARK42, RAPTOR } from '../content/roster.js';
import { fireAt } from '../support.js';

// The duration belongs to the move. Armor, normal dodge, parry and
// respawn timers must never turn into immunity to a locked finisher.
export function startupWindow(a) {
  if (a.st.zeta) return a.wr?1.34:1.18;
  if (a.st.unicorn) return rxDuration(a.awake) - 0.2;
  if (a.nodes) return fireAt;
  if (a.st.dragon) return 1.81;
  if (a.st.sword) return 0.28;
  if (a.st.pt30 || a.desk || a.id === MARK42 || a.id === RAPTOR) return 0;
  return 0.32;
}

export function startProtection(a) {
  a.ultInv = startupWindow(a);
  a.inv = Math.max(a.inv, a.ultInv);
}
