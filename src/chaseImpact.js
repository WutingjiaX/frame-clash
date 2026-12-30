import { V, clamp } from './common.js';

// Exact underdamped response. dt is the view clock, so a hit can read even
// during hit stop. No per-frame noise or simulation RNG.
export function advanceSpring(offset, velocity, dt, damping, frequency) {
  const decay = Math.exp(-damping * dt);
  const cos = Math.cos(frequency * dt);
  const sin = Math.sin(frequency * dt) / frequency;
  const stiffness = damping * damping + frequency * frequency;
  for (const axis of ['x', 'y', 'z']) {
    const x = offset[axis],
      v = velocity[axis];
    offset[axis] = decay * (x * cos + (v + damping * x) * sin);
    velocity[axis] = decay * (v * cos - (stiffness * x + damping * v) * sin);
  }
}

const settle = 0.33,
  burstWindow = 0.06;

export class ChaseImpact {
  angle = V();
  speed = V();
  remaining = 0;
  peak = 0;
  reset() {
    this.angle.setScalar(0);
    this.speed.setScalar(0);
    this.remaining = this.peak = 0;
  }

  hit(event, yaw) {
    // Intersecting beams and shotgun pellets can resolve together. Spend only
    // the strongest hit's impulse in the first 60 ms, even across net packets.
    const power = clamp(event.power ?? 0.55, 0, 1.65);
    const strength = event.guard ? 0.24 : Math.min(2.55, 0.22 + power * 1.5 + (event.heavy ? 0.24 : 0));
    if (this.remaining <= settle - burstWindow) this.peak = 0;
    const impulse = strength - this.peak;
    if (impulse <= 0) return;
    this.peak = strength;
    this.remaining = settle;
    const { x, y, z } = event.dir;
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    const side = clamp(z * s - x * c + (event.sweep || 0) * 0.44, -1, 1);
    const front = -x * s - z * c;
    const pitch = event.style === 'lift' ? 0.95 : Math.abs(y) > 0.65 ? y : 0.9 * front;
    this.speed.x += impulse * pitch;
    this.speed.y -= impulse * side * 0.78;
    this.speed.z -= impulse * side * 0.76;
    this.speed.clampLength(0, 2.85);
  }

  apply(camera, dt) {
    if (!this.remaining) return;
    this.remaining -= dt;
    if (this.remaining <= 0) return this.reset();
    advanceSpring(this.angle, this.speed, dt, 16, 44);
    this.angle.clampLength(0, 0.042);
    // Apply after framing so lookAt cannot cancel the hit. Leave the camera
    // origin, target selection, weapon aim and collision rays unchanged.
    camera.rotateX(this.angle.x);
    camera.rotateY(this.angle.y);
    camera.rotateZ(this.angle.z);
  }
}
