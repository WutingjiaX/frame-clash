import { rushSpeed, gatlingAt, podAt, cutAt, cutEnd, magnumAt } from '../rxTiming.js';
import { clamp, impulseReach } from '../common.js';
import { rushReach } from '../rxMounts.js';
import { redArmor } from '../awakening.js';
import { facing, striking } from './rules.js';

// Only public action state. A volley and a hijack share a button, but
// only the first emits shots. The launcher shell is tracked after launch.
export function rxPulse({ act: h, p }) {
  const { rx, nt, t, tick } = h;
  if (rx === 0) return tick ? Infinity : h.ignite - t;
  if (rx === 2) return nt ? Infinity : gatlingAt(tick) - t;
  if (rx === 3 || (rx === 5 && nt)) {
    if (h.connected || !h.target?.p || t >= h.len - 0.13) return Infinity;
    const gap = p.distanceTo(h.target.p) - (h.target.meleeRadius || 0) - rushReach(nt);
    return Math.max(0, 0.09 - t) + Math.max(0, gap) / rushSpeed(nt);
  }
  if (rx === 4) {
    const cuts = h.cuts || 0;
    const blade = t < cutEnd(nt) ? cutAt(nt, cuts) - t : Infinity;
    const pods = nt ? podAt(tick) - t : Infinity;
    const shot = nt && !h.final ? magnumAt - t : Infinity;
    return Math.min(pods, Math.max(0, blade), shot);
  }
  return Infinity;
}

// A perfect pilot must still live through the entire animation. In a
// duel, spend long commitments on a real opening, not on cooldown.
export function rxDuel(a, b, steer, foe, t, d) {
  const nt = !!(a.awake || steer.awaken);
  const ready = a.gauge >= 99.99 && !a.overdrive;
  const armored = redArmor(b);
  const exposed = !b.guard && !foe?.block && !b.dash && !foe?.dash && !b.retreat;
  const opening = Math.max(b.stun, b.recovery, b.broken || 0);
  const inbound = t?.eta ?? Infinity;
  const risk =
    ((striking(b) || foe?.melee || foe?.meleeTap) && d < b.st.reach * (armored ? 1.35 : 1) + 10) ||
    (b.st.sword && (foe?.ex || b.act?.assault) && d < impulseReach.thrust + 2);
  // A parry against a projectile grants counter, but the shooter is still free to block.
  const cautious = b.deflects >= 3 && opening <= 0.12 && !b.guardLock && !b.act && b.energy > 8;
  const punish = a.counter || a.riposte || opening > 0.11 || a.chain;
  const barrier = b.nodes && b.awake;
  const deployed = b.nodes?.some((n) => n.state === 'hunt') || b.pods?.length;
  const fire = !a.cd && !a.reload && a.mag > 0 && d < a.st.range;
  const range = barrier ? 16 : armored ? 61 : b.st.sword ? 49 : nt ? 26 : 40;
  steer.z = clamp((d - range) / 13, -1, 1);
  steer.dashHeld = a.sprint > 0.25 && (d > range + 17 || (d < range - 10 && (risk || armored)));
  if (a.recovery || a.dash) return steer;
  if (
    b.nodes &&
    b.guardBeam > 0 &&
    b.guardBeam <= 0.01 &&
    b.energy >= 15 &&
    !b.act &&
    !b.stun &&
    !b.guardLock &&
    !a.guardLock &&
    a.energy > 20 &&
    !a.guard &&
    !b.guard &&
    facing(a, b) < 1.25
  )
    return { block: true };
  // Keep a reply for a lock-on finisher, especially when our own shots feed parries.
  const reserve = (b.nodes || b.st.dragon) && (b.gauge > 55 || (b.gauge > 30 && b.deflects >= 3));
  if (
    ready &&
    !reserve &&
    (!cautious || risk) &&
    d < 78 &&
    !b.guard &&
    !foe?.block &&
    (opening > 0.12 || d < 44 || risk || inbound < 0.26)
  )
    return { ...steer, ult: true };
  if (nt && (!a.sub || steer.awaken) && deployed && d < 114 && !risk && inbound > 0.21)
    return { ...steer, sub: true };
  if (inbound < 0.12 || (risk && opening <= 0.11)) return steer;
  if (!exposed) return steer;
  if (
    !armored &&
    !cautious &&
    inbound > 0.2 &&
    d < a.st.reach &&
    !a.pursuitLock &&
    a.energy >= a.st.cost &&
    (punish || barrier || b.reload > 0.42) &&
    facing(a, b) < 0.7
  )
    return { awaken: steer.awaken, z: 1, melee: true, meleeTap: true };
  // Mix in a head gun round when the opponent keeps parrying the charged shot.
  if (!barrier && fire && inbound > (d <= 16 ? 0.12 : nt ? 0.15 : 0.22) && (!cautious || d > 68))
    return { ...steer, fire: true, vulcan: b.deflects >= 2 && d < 68 && a.energy > 38 };
  if (
    !armored &&
    !cautious &&
    inbound > 0.4 &&
    (opening > 0.13 || b.reload > 0.55 || a.counter || a.riposte)
  ) {
    if (nt && (!a.rail || steer.awaken) && d > 12 && d < 52) return { ...steer, rail: true };
    if ((!a.ex || steer.awaken) && a.energy >= a.st.cost && d > 9 && d < (nt ? 51 : 38))
      return { ...steer, ex: true };
  }
  if (
    !cautious &&
    !barrier &&
    !nt &&
    !a.rail &&
    d > 45 &&
    d < 125 &&
    inbound > 0.43 &&
    (b.reload > 0.55 || opening > 0.32)
  )
    return { ...steer, rail: true };
  if (
    !cautious &&
    !barrier &&
    !nt &&
    !a.sub &&
    d > 36 &&
    d < 100 &&
    !t &&
    (opening > 0.75 || (b.reload > 1.3 && !b.st.sword))
  )
    return { ...steer, sub: true };
  if (!barrier && !a.headGun && d < 68 && a.energy > 28) return { ...steer, vulcan: true };

  return steer;
}
