import { T } from '../common.js';
import { white } from './palette.js';

const q = new T.Quaternion(), euler = new T.Euler();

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
  fx.field.update(dt, !!sim.fleet);
  for (let i = fx.shards.length - 1; i >= 0; i--) {
    const a = fx.shards[i];
    a.t += dt;
    if (a.t > a.life) {
      fx.shards[i] = fx.shards.at(-1);
      fx.shards.pop();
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
    const z = a.rot + a.t * 9,
      paper = a.kind === 'paper';
    (paper ? fx.tickets : a.kind === 'plate' ? fx.spalls : fx.fragments).add(
      p,
      s * k,
      s * k * 1.61,
      s * k,
      paper ? white : a.c,
      q.setFromEuler(euler.set(z * 0.44, z, a.rot))
    );
  }
}
