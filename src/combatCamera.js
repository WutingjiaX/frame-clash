import { clamp, damp, smoothstep } from './common.js';
import { standing } from './physics/queries.js';

// Return signed clearance feedback only when the closest point is *inside*
// the travelled segment. An inbound shot, a stopped ray and a direct hit
// must not anticipate a miss. Work relative to the moving pilot.
function pass(x, y, z, vx, vy, vz, duration, radius, yaw) {
  const flat = vx * vx + vz * vz;
  let t = -(x * vx + z * vz) / (flat || 1);
  const h = y + vy * t;
  if (h < standing.low || h > standing.high) {
    const cap = clamp(h, standing.low, standing.high);
    t = -(x * vx + z * vz + (y - cap) * vy) / (flat + vy * vy + vz * vz || 1);
  }
  if (t <= 0 || t > duration) return 0;
  x += vx * t;
  y += vy * t;
  z += vz * t;
  y -= clamp(y, standing.low, standing.high);
  const gap = Math.sqrt(x * x + y * y + z * z) - standing.radius - radius;
  if (gap <= 0 || gap >= 3.8) return 0;
  const side = z * Math.sin(yaw) - x * Math.cos(yaw);
  return clamp(side / 1.7, -1, 1) * (1 - smoothstep(gap, 0, 3.8));
}

function striking(actor, opponent) {
  const h = actor.act;
  if (!h || (h.target && h.target !== opponent)) return false;
  if (h.dragon != null) return actor.awake && (h.dragon === 2 || h.dragon === 3 || h.dragon === 6);
  return (
    h.kind === 'slash' || h.kind === 'thrust' || h.kind === 'overdriveCut' || h.rx === 3 || (h.rx === 5 && h.nt)
  );
}

export class CombatCamera {
  constructor() {
    this.reset();
  }
  reset() {
    this.pull = this.flank = this.pulse = this.zoom = this.roll = this.pan = 0;
    this.hitAge = this.passAge = this.quiet = 1;
    this.pending = this.graze = 0;
    this.clock = null;
  }
  event(e, a, yaw) {
    if (!a) return;
    if (e.type === 'beam' && e.from && e.to && e.a && e.a.team !== a.team) {
      const p = a.p,
        f = e.from,
        b = e.to;
      const value = pass(f.x - p.x, f.y - p.y, f.z - p.z, b.x - f.x, b.y - f.y, b.z - f.z, 1, e.width || 0, yaw);
      if (Math.abs(value) > Math.abs(this.pending)) this.pending = value;
      return;
    }
    const dealt = (e.type === 'damage' || e.type === 'navalHit') && e.a === a;
    const taken = (e.type === 'damage' && e.b === a) || (e.type === 'storyHit' && e.a === a);
    if (!dealt && !taken) return;
    if (taken) {
      this.pending = this.graze = 0;
      this.passAge = this.quiet = 0;
    }
    if (e.guard || e.screen || !(e.heavy || e.finish || e.broken)) return;
    // One punch per impact, not per pellet or every tick of a channel.
    const peak = dealt ? (e.finish ? 6.4 : 4.9) : 2.8;
    if (this.hitAge > 0.29 || peak > this.pulse) {
      this.hitAge = 0;
      this.pulse = peak;
    }
  }
  update(sim, dt, yaw, d, dy, narrow, settings) {
    const a = sim.player,
      b = a.target,
      h = a.act;
    const gain = clamp((settings.combatMotion ?? 100) / 100, 0, 1.25);
    // Dedicated shots own the lens. Don't replay queued impacts on exit.
    if (
      !gain ||
      sim.result ||
      sim.wide ||
      sim.cd > 0 ||
      a.dead ||
      a.down ||
      (a.deck >= 0 && sim.armada) ||
      a.beamBind ||
      h?.support ||
      h?.dragon === 4 ||
      h?.kind === 'collapse' ||
      h?.kind === 'gravity' ||
      h?.form === 'cleave' ||
      sim.entry?.solo ||
      sim.odessa?.cut ||
      sim.story?.nav
    ) {
      this.reset();
      return;
    }
    const room = gain * (1 - 0.72 * narrow);
    const range = Math.hypot(d, dy);
    const pursuing = b && (a.closing || h?.chaseLeft || a.lockRush || a.sprinting || a.dash);
    const closing = pursuing
      ? ((b.p.x - a.p.x) * a.v.x + dy * a.v.y + (b.p.z - a.p.z) * a.v.z) / Math.max(1, range)
      : 0;
    const speed = smoothstep(closing, a.st.speed * 0.94, a.st.speed * 2.06);
    const pull = room * speed * smoothstep(range, 13, 39);
    this.pull = damp(this.pull, pull, pull > this.pull ? 13 : 9, dt);

    // Hold one side of the action throughout the string. Ease down to blade
    // height before contact and let the follow-through run into the next cut.
    const engage = b && !b.dead && (striking(a, b) || a.bladeBind || striking(b, a));
    const flank = engage ? room * (1 - smoothstep(d, 10, 26)) * (1 - smoothstep(Math.abs(dy), 3, 12)) : 0;
    this.flank = damp(this.flank, flank, flank > this.flank ? 15 : 6, dt);

    this.hitAge += dt;
    this.passAge += dt;
    const elapsed = this.clock == null ? 0 : clamp(sim.t - this.clock, 0, 0.11);
    this.clock = sim.t;
    if (!settings.shake) {
      this.quiet = 1;
      this.pending = this.graze = this.roll = this.pan = this.zoom = this.pulse = 0;
      return;
    }
    const t = this.hitAge;
    this.zoom = room * this.pulse * smoothstep(t, 0, 0.045) * (1 - smoothstep(t, 0.065, 0.3));
    if (elapsed > 0) {
      for (const s of sim.shots || []) {
        if (!s.a || s.a.team === a.team || !s.v || !s.p) continue;
        const x = s.p.x - a.p.x,
          y = s.p.y - a.p.y,
          z = s.p.z - a.p.z;
        const vx = s.v.x - a.v.x,
          vy = s.v.y - a.v.y,
          vz = s.v.z - a.v.z;
        const speed2 = vx * vx + vy * vy + vz * vz;
        if (speed2 < 900 || x * x + z * z > 2 * speed2 * elapsed * elapsed + 128) continue;
        const span = Math.min(elapsed, s.age ?? elapsed);
        const value = pass(x - vx * span, y - vy * span, z - vz * span, vx, vy, vz, span, s.radius || 0, yaw);
        if (Math.abs(value) > Math.abs(this.pending)) this.pending = value;
      }
    }
    // A sustained stream should produce only one flinch. Wait for a gap
    // in the fire, even when a new projectile is present on every tick.
    if (this.pending && this.quiet >= 0.32) {
      this.graze = this.pending;
      this.passAge = dt;
    }
    this.quiet = this.pending ? 0 : this.quiet + dt;
    this.pending = 0;
    const u = this.passAge;
    const kick = room * this.graze * smoothstep(u, 0, 0.052) * (1 - smoothstep(u, 0.052, 0.245));
    this.roll = kick * 0.034;
    this.pan = kick * 0.012;
  }
}
