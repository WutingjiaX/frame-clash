import { T, V, UP } from '../common.js';
const q = new T.Quaternion(),
  v = V(),
  w = V();

import { white } from './palette.js';
export function particles(fx, sim, t, dt) {
  for (let i = fx.rays.length - 1; i >= 0; i--) {
    const r = fx.rays[i];
    r.t += dt;
    if (r.t >= r.d) {
      fx.rays.splice(i, 1);
      continue;
    }
    const gain = 1 - (r.t / r.d) ** 2;
    fx.lightPaths.guide(r.from, r.to, r.w, r.c, gain * 0.93);
    if (r.w > 0.26) {
      fx.glow(r.from, r.w * 4.46, r.c, gain);
      fx.glow(r.to, r.w * 4.92, r.c, gain);
    }
  }
  for (let i = fx.waves.length - 1; i >= 0; i--) {
    const a = fx.waves[i];
    a.t += dt;
    if (a.t > a.d) {
      fx.waves.splice(i, 1);
      continue;
    }
    const f = a.t / a.d,
      r = a.r * (1 - (1 - f) ** 2);
    fx.wheel.add(a.pos, r, r, r, a.c, a.rot, (1 - f) * 1.5);
  }
  for (let i = fx.particles.length - 1; i >= 0; i--) {
    const a = fx.particles[i];
    a.t += dt;
    if (a.t > a.life) {
      fx.particles[i] = fx.particles.at(-1);
      fx.particles.pop();
      continue;
    }
    const age = a.t / a.life,
      k = 1 - age,
      s = a.s,
      p = a.p;
    if (!sim.fleet) a.v.y -= a.g * dt;
    p.addScaledVector(a.v, dt);
    if (!sim.fleet && p.y < 0 && a.g > 0) {
      p.y = 0.02;
      a.v.y *= -0.32;
    }
    if (a.kind === 'spark') {
      const l = Math.min(2.8, a.v.length() * 0.049) * k;
      fx.sparks.add(p, s * k, l, s * k, a.c, q.setFromUnitVectors(UP, w.copy(a.v).normalize()), 1.48 * k);
    } else if (a.kind === 'flame') {
      fx.glow(p, s * (1 + age * 2.71), a.c, k * 1.775);
      if (age < 0.48) fx.glow(p, s * 0.62, white, k);
    } else if (a.kind === 'flash') {
      fx.glow(p, s * (0.79 + age * 0.65), a.c, k * 1.702);
    } else if (a.kind === 'smoke') {
      const turn = q.setFromAxisAngle(v.set(0, 0, 1), a.rot + age * 0.72).premultiply(fx.cameraQ);
      if (fx.dust.count < fx.dust.size) fx.dust.mesh.geometry.attributes.fade.setX(fx.dust.count, k);
      fx.dust.add(p, s * (1 + age * 1.72), s * (1 + age * 1.421), 1, a.c, turn);
      a.v.multiplyScalar(Math.exp(-dt * 1.98));
    } else {
      const z = a.rot + a.t * 9,
        paper = a.kind === 'paper';
      (paper ? fx.tickets : a.kind === 'plate' ? fx.spalls : fx.fragments).add(
        p,
        s * k,
        s * k * 1.61,
        s * k,
        paper ? white : a.c,
        q.setFromEuler(new T.Euler(z * 0.44, z, a.rot))
      );
    }
  }
}
