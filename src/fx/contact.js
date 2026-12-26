import { SIEGE } from '../content/roster.js';
import { sfBeam } from '../freedomLight.js';
import { V, rand, UP, MARK42 } from '../common.js';
import { right, forward, centerOf } from '../simulation/rules.js';
import { white, blue } from './palette.js';
export function contact(fx, e, posed, c) {
  const { a, b, pos } = e;
  const cut = e.kind === 'slash' || e.kind === 'thrust',
    normal = e.dir;
  if (cut && !posed && !e.guard && !a.breed && e.stage != null && fx.cutQueue.length < 32) {
    fx.cutQueue.push(e);
    return;
  }
  // Each of the thirteen emitters already draws its own contact flare.
  // Keep the common heavy hit flash for the finisher only.
  if (a.st?.sf && e.kind === 'ult' && !e.guard && !e.finish) return;
  if (!cut) fx.lightPaths.impact(e, c);
  const weapon = a.st?.sf ? sfBeam(e.kind) : undefined;
  const tint = e.guard ? blue : (weapon ?? (e.heavy ? 0xff8132 : cut ? 0xffb441 : c));
  const power = e.power;
  fx.shine(
    pos.clone().addScaledVector(normal, -2.3),
    tint,
    cut ? 109 * power : e.heavy ? 440 : 78 + power * 104,
    cut ? 20 : e.heavy ? 14 : 24
  );
  const across = right(a.yaw).multiplyScalar(-e.sweep);
  const blow =
    cut && (a.id === SIEGE || a.id === MARK42 || e.kind === 'thrust' || e.style === 'stab' || e.style === 'counter');
  if (cut) {
    // The return cut sheds sparks the other way. Breakers bite down,
    // uppercuts kick up and a ram sheds armour along the thrust axis.
    across.y = e.style === 'lift' ? 1.79 : e.finish ? -2.3 : -0.83 * e.sweep;
    across.addScaledVector(normal, blow ? 2.47 : 0.32);
    if (blow) across.y = e.finish ? -0.79 : 0.27;
  }
  across.normalize();
  // A narrow fan of white-hot sparks carries the direction of the swing.
  for (let i = 0; i < 5 + power * 17; i++) {
    const vel = V()
      .randomDirection()
      .multiplyScalar(rand(5, 18 + power * 7));
    vel.addScaledVector(normal, rand(-20, 7));
    if (cut) vel.addScaledVector(across, rand(-18, 48));
    fx.chunk(pos, vel, i % 3 ? tint : 0xfff5c1, rand(0.027, 0.082), rand(0.135, 0.391), 'spark', 40);
  }
  fx.chunk(pos, V(), tint, cut ? 2.9 + power : 3.8 + power * 2.3, 0.127, 'flash');
  fx.chunk(pos, V(), white, cut ? 1.06 + power * 0.61 : 1.32 + power, 0.074, 'flash');
  if (!e.guard && e.assault && !e.form) {
    if (e.stage) {
      // The two edges open away from the reactor on the upstroke.
      for (const side of [-1, 1]) {
        const axis = right(a.yaw).multiplyScalar(side * 4.24);
        axis.y = 3.5;
        fx.rays.push({
          from: pos.clone().addScaledVector(axis, -0.85),
          to: pos.clone().add(axis),
          t: 0,
          d: 0.265,
          w: 0.32,
          c: 0xff174c
        });
      }
      fx.ring(pos, 8.3, 0xff2554, 0.29, UP);
    } else fx.ring(pos, 6.7, 0xff3851, 0.184, normal);
  }
  if (!e.guard && e.knife) {
    const stab = e.stage === 3;
    const axis = stab ? forward(a.yaw).multiplyScalar(3.4) : right(a.yaw).multiplyScalar(e.stage === 1 ? -2.6 : 2.11);
    axis.y = [1.67, -0.35, -2.03, -0.22][e.stage];
    fx.rays.push({
      from: pos.clone().sub(axis),
      to: pos.clone().add(axis),
      t: 0,
      d: stab ? 0.215 : 0.15,
      w: stab ? 0.24 : 0.145,
      c: 0xffbd51
    });
    if (stab) fx.ring(pos, 4.5, 0xffbe54, 0.18, normal);
    if (e.stage)
      for (let j = 0; j < (stab ? 14 : 6); j++) {
        const v = axis.clone().multiplyScalar(rand(-5, 6)).addScaledVector(normal, -rand(4, 14));
        v.y += rand(3, 12);
        fx.chunk(pos, v, j % 2 ? 0x8997a8 : 0xffb14b, rand(0.063, 0.16), rand(0.23, 0.41), 'metal', 39);
      }
  }
  if (e.form === 'cleave' && !e.guard) {
    const p = centerOf(b, 4.29);
    fx.rays.push({
      from: p.clone().addScaledVector(UP, 8.7),
      to: p.clone().addScaledVector(UP, -4.88),
      t: 0,
      d: 0.34,
      w: 0.48,
      c: 0xff113c
    });
    const foot = p.clone().addScaledVector(UP, -3.93);
    fx.ring(foot, 13.2, 0xff1743, 0.43, UP);
    const v = forward(a.yaw);
    for (let i = 0; i < 19; i++) {
      const x = foot.clone().addScaledVector(v, (i - 7) * 0.61);
      fx.chunk(x, V(rand(-4, 4), rand(4, 21), rand(-4, 4)), i % 3 ? 0xff2949 : white, 0.09, 0.45, 'spark', 32);
    }
  } else if (a.act?.over && e.finish) {
    const v = right(a.yaw).multiplyScalar(9);
    v.y = 6;
    fx.rays.push({ from: pos.clone().sub(v), to: pos.clone().add(v), t: 0, d: 0.39, w: 0.69, c: 0xff4288 });
  }
  if (cut && !e.guard && power > 0.4) {
    const edge = fx.rigs.get(a.key)?.rig.blades?.[0]?.edgeColor;
    // Hot shear at entry, then a second spray on the actual release
    // of the frozen pair. No damage or collision is simulated here.
    fx.impacts.push({
      p: pos.clone(),
      n: normal.clone(),
      axis: across,
      age: 0,
      release: e.pause || 0.025,
      color: blow ? 0xff922c : edge || c,
      power,
      blow,
      finish: e.finish,
      desk: !!a.desk
    });
  }
  if (cut || e.guard || e.heavy) fx.ring(pos, e.heavy ? 7 : 3.9, tint, 0.21, normal);
  if (e.heavy && !e.guard) {
    for (let i = 0; i < 9; i++) {
      const vel = V()
        .randomDirection()
        .multiplyScalar(rand(6, 22))
        .addScaledVector(normal, 6)
        .addScaledVector(across, cut ? 12 : 0);
      vel.y += 6;
      fx.chunk(pos, vel, i % 2 ? 0x2d3440 : 0x697780, rand(0.07, 0.2), rand(0.24, 0.68), 'metal', 52);
    }
    fx.ring(pos, 5.6, 0xffdb87, 0.305, UP);
  }
}
