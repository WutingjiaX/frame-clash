// Layered over the two authored chassis poses. +Z is forward. All targets,
// including remote shields, stay in the frame of the simulation root.
import { T, V, clamp, sat, smoothstep as ease } from './common.js';
import { aimLimb, plantFoot, swingClip } from './swingMotion.js';
import { rxDrive } from './rig/rxDrive.js';
import { station, rushReach } from './rxMounts.js';

const down = V(0, -1, 0),
  Q = () => new T.Quaternion();
const rot = (x, y = 0, z = 0) => Q().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
const windowed = (x, a, b, c, d) => ease(x, a, b) * (1 - ease(x, c, d));
function orient(node, q, w) {
  node.quaternion.slerp(q, w);
}

// Solve in chest coordinates. Keep the pole outside the ribs even when
// the barrel crosses centre for the two-handed final shot.
function reach(rig, limb, target, rotation, w) {
  if (!w) return;
  const { arm, elbow, wrist, s } = limb;
  const inv = rig.hip.quaternion.clone().multiply(rig.body.quaternion).invert();
  const ray = rig.body.worldToLocal(rig.root.localToWorld(target.clone())).sub(arm.position);
  const l = -elbow.position.y,
    r = -wrist.position.y;
  const d = clamp(ray.length(), Math.abs(l - r) + 0.002, l + r - 0.002);
  const u = (d * d + l * l - r * r) / (2 * d);
  ray.normalize();
  const pole = V(s * 0.69, -1, -0.48).applyQuaternion(inv);
  const joint = pole
    .addScaledVector(ray, -pole.dot(ray))
    .normalize()
    .multiplyScalar(Math.sqrt(Math.max(0, l * l - u * u)))
    .addScaledVector(ray, u);
  const upper = Q().setFromUnitVectors(down, joint.clone().normalize());
  const lower = Q().setFromUnitVectors(down, ray.multiplyScalar(d).sub(joint).normalize());
  orient(arm, upper, w);
  orient(elbow, upper.invert().multiply(lower), w);
  if (rotation) orient(wrist, lower.invert().multiply(inv).multiply(rotation), w);
}
function place(rig, obj, pos, q, w) {
  if (!w) return;
  obj.position.lerp(obj.parent.worldToLocal(rig.root.localToWorld(pos.clone())), w);
  const inv = obj.parent.getWorldQuaternion(Q()).invert().multiply(rig.root.getWorldQuaternion(Q()));
  orient(obj, inv.multiply(q), w);
}

// Spend the approach in a loaded pose. Use the same hull radius and
// reach as the hit test, so an extended fist doesn't coast across the map.
function closure(a, h) {
  if (h.connected) return 1;
  const b = h.target;
  const gap = b?.p && a.p ? a.p.distanceTo(b.p) - (b.meleeRadius || 0) : 0;
  const remaining = Math.max(0, gap - rushReach(h.nt));
  const ready = ease(h.t, 0.012, 0.09);
  return ready * (1 - ease(remaining, 0, h.nt ? 16 : 8.5));
}

function ranged(rig, a, h, close) {
  const x = h?.t || 0,
    rx = h?.rx,
    nt = h?.nt,
    green = rx === 4 && nt;
  const launcher = rx === 5 && !nt;
  const p = rig.parts;
  const hold = !h && !a.guard && !a.stun && !a.down && a.aim > 0;
  const aim = launcher
    ? windowed(x, 0.035, 0.285, 0.48, 0.71)
    : green
      ? windowed(x, 2.54, 3, 3.29, 3.64)
      : rx === 0
        ? ease(x, 0, h.ignite)
        : hold
          ? ease(a.aim, 0, 0.29)
          : 0;
  const elapsed = launcher ? x - 0.31 : 0.38 - (a.fired || 0);
  const kick = aim * windowed(elapsed, 0.009, 0.079, 0.125, 0.372);
  const volley = rx === 2 && !nt ? windowed(x, 0, 0.163, 1.12, 1.28) : 0;
  const bash = rx === 3 && !nt ? windowed(x, 0, 0.09, h.len - 0.145, h.len) : 0;
  const jack = rx === 2 && nt ? windowed(x, 0, 0.19, 0.33, 0.68) : 0;
  const guard = Math.max(bash, h ? 0 : rig.drive.guard);
  const stow =
    launcher ||
    (rx === 3 && !nt) ||
    (rx === 4 && (!green || x < 2.54)) ||
    (rx === 3 && nt) ||
    (rx === 5 && nt);
  // Keep the rifle docked across chained slashes. It must not flash in
  // the hand between two swings or occupy the same grip as a saber.
  const dock = h?.kind === 'slash' || (!h && a.comboWait > 0 && !aim) || jack > 0 || stow;
  p.magnum.visible = !dock;
  rig.docked.visible = !!dock;
  rig.launcher.visible = !!launcher;
  rig.stowed.visible = !launcher;
  rig.launcher.quaternion.copy(p.magnum.quaternion);
  rig.launcher.position.copy(p.magnum.position);
  rig.slide.position.y = launcher ? -0.29 * kick : 0;
  if (aim) {
    const m = station(a, launcher ? 'launcher' : 'magnum');
    const weapon = launcher ? rig.launcher : p.magnum;
    const grip = m.hub.add(V(0, kick * 0.12, -kick * (launcher ? 0.69 : 0.94)));
    const rotation = m.q
      .multiply(rot((launcher ? -0.24 : -0.49) * kick))
      .multiply(weapon.quaternion.clone().invert());
    reach(
      rig,
      rig.arms[0],
      grip.clone().sub(weapon.position.clone().applyQuaternion(rotation)),
      rotation,
      aim
    );
    if (!green && !launcher && !guard) {
      // The shield arm sweeps back to balance the rising muzzle.
      orient(p.upperArmL, rot(0.82 * kick - 0.44, 0.35, 0.46 + 0.42 * kick), aim);
      orient(p.forearmL, rot(-1.23 + 0.71 * kick), aim);
    }
    if (green) reach(rig, rig.arms[1], grip.add(V(0.56, 0.01, 0.27)), rot(-1.52, -0.67), aim);
  }
  // Present the shield as a counterweight while shouldering the tube.
  // Let its mass settle later than the barrel on recoil.
  if (launcher) {
    const settle = windowed(elapsed, 0.036, 0.12, 0.14, 0.37);
    orient(p.upperArmL, rot(-0.56 + 0.32 * settle, 0.29, 0.41), aim);
    orient(p.forearmL, rot(-1.14 - 0.31 * settle), aim);
    // Draw over the outside of the shoulder and settle into the palm.
    const lift = windowed(x, 0, 0.25, 0.5, 0.72);
    const arc = Math.sin(Math.PI * lift);
    rig.slide.position.y -= 0.79 * (1 - lift);
    const rest = rig.root.worldToLocal(rig.rack.getWorldPosition(V()));
    const upright = rig.root.getWorldQuaternion(Q()).invert().multiply(rig.rack.getWorldQuaternion(Q()));
    place(
      rig,
      rig.launcher,
      rest.add(V(-3.48 * arc, 2.37 * arc, 1.51 * arc)),
      upright.slerp(rot(1.05, -0.13), arc),
      1 - lift
    );
  }
  if (volley || guard) {
    const m = station(a, 'shieldL');
    const w = Math.max(volley, guard);
    const thrust = bash * close;
    const ram = bash && h.connected ? windowed(x - h.contactTime, 0, 0.038, 0.058, 0.16) : 0;
    const hub = volley
      ? m.hub
      : V(0.83 - 0.71 * thrust, 6.36 - 1.32 * thrust, 1.91 + 2.32 * thrust - 0.68 * ram);
    reach(rig, rig.arms[1], hub.clone().add(volley ? V(-0.63, -0.4, 0.42) : V(0.12, -0.45, -0.54)), null, w);
    place(
      rig,
      p.shield,
      hub,
      volley ? m.q : rot(-0.14 + 0.24 * thrust, -0.16 + 0.18 * thrust, 0.15 - 0.27 * thrust),
      w
    );
  }
  if (bash) {
    // The right forearm counters the shield drive. No gun or blade on the punch.
    orient(p.upperArmR, rot(0.02 + 1.41 * close, -0.34, -0.82), bash);
    orient(p.forearmR, rot(-1.61 + 0.63 * close), bash);
  }
  if (jack) {
    for (const { arm, elbow, wrist, s } of rig.arms) {
      orient(arm, rot(-1.14, s * (0.37 + 1.08 * ease(x, 0.13, 0.39)), s * 0.38), jack);
      orient(elbow, rot(-0.8 + 0.67 * ease(x, 0.13, 0.27)), jack);
      wrist.rotateZ(s * 0.88 * jack);
    }
  }
  const fly = green ? windowed(x, 0.16, 0.46, 3.16, 3.59) : 0;
  p.shield.visible = !fly;
  rig.remote.forEach((obj, j) => {
    obj.visible = fly > 0;
    if (!fly) return;
    const { hub, q } = station(a, 'pod' + j + 'L');
    obj.scale.setScalar(j ? ease(fly, 0, 0.28) : 1);
    obj.position.copy(rig.root.worldToLocal(p.shield.getWorldPosition(V()))).lerp(hub, fly);
    obj.quaternion
      .copy(rig.root.getWorldQuaternion(Q()).invert().multiply(p.shield.getWorldQuaternion(Q())))
      .slerp(q, fly);
    for (const link of obj.children) {
      if (!link.name || !p[link.name]) continue;
      link.position.copy(p[link.name].position);
      link.quaternion.copy(p[link.name].quaternion);
    }
  });
}

// Contact is 10/24 in the baked blade tracks. The returning cut still
// uses the right hand in Unicorn mode. Only NT-D can alternate arms.
function attack(h, close) {
  const t = h?.t || 0;
  const ult = h?.rx === 4,
    dual = h?.rx === 5 && h.nt,
    thrust = h?.rx === 3 && h.nt;
  const slash = h?.kind === 'slash';
  const start = h?.nt ? 1.18 : 0.68;
  const chain = clamp((t - start) / 0.274, -0.8, 4.95);
  const step = ult ? clamp(Math.round(chain), 0, 4) : h?.step || 0;
  const tonfa = !!(h?.tonfa || ult || thrust);
  const rush = thrust || dual;
  const u = ult ? chain - step + 10 / 24 : slash ? swingClip(h) : 0;
  const envelope = ult
    ? windowed(chain, -0.8, -0.21, 4.36, 4.95)
    : rush
      ? windowed(t, 0, 0.085, h.len - 0.145, h.len)
      : slash
        ? windowed(u, !tonfa && step > 0 ? -0.18 : 0, tonfa ? 0.205 : 0.17, 0.69, 1)
        : 0;
  const strike = ult ? windowed(u, -0.083, 0.297, 0.55, 0.917) : envelope;
  const side = step % 2 ? 1 : -1;
  const heavy = h?.heavy || (ult && step === 4);
  const direction = h?.style === 'flank' ? h.side || 1 : 1;
  // Lead with the pelvis. The blade arrives after the hips have already
  // changed direction and the shoulders carry on past contact.
  // Hold the silhouette, accelerate through the target, then coast.
  // The shorter tonfa beats retain more of their incoming momentum.
  const snap = tonfa ? 0.38 : 0.68;
  const arc = 2 * ((1 - snap) * ease(u, 0.14, 0.704) + snap * ease(u, 0.267, 0.564)) - 1;
  const cut = strike * (2 * ease(u, 0.148, 0.572) - 1);
  const roll = rush
    ? (dual ? -0.32 + 0.51 * close : -0.48 + 1.16 * close) * envelope
    : -side * cut * direction * (heavy ? 0.54 : 1);
  const wind = strike * (1 - ease(u, 0.235, 0.418));
  const follow = strike * ease(u, 0.417, 0.615);
  // The fourth punch loads the other elbow for a continuous two-arm finish.
  const end = chain - 4;
  const lift = ult ? windowed(end, -1.18, -0.57, -0.31, 0) : 0;
  const drop = ult ? windowed(end, -0.28, 0, 0.49, 0.94) : 0;
  return {
    u,
    step,
    side,
    arc,
    roll,
    heavy,
    dual,
    tonfa,
    thrust,
    rush,
    envelope,
    strike,
    ult,
    wind,
    follow,
    close,
    end,
    lift,
    drop
  };
}

// Pitch of the loaded arm / follow-through, lateral sweep, chamber depth.
// A backhand, a rising cut and an overhead blow have different planes even
// at the same contact position. Keep the tip solver for the actual hit.
const saberCuts = [
  [-1.93, -0.49, 1.29, 0.82],
  [-0.16, -2.29, -1.26, 1.04],
  [-2.84, -0.27, 0.29, 0.38]
];
const tonfaCuts = [
  [-1.25, -1.18, 0.91, 1.21],
  [-0.39, -1.84, -0.56, 0.96],
  [-1.96, -0.62, 0.72, 0.86],
  [-1.29, -1.26, -0.17, 1.47],
  [-0.47, -2.08, 0.55, 0.95],
  [-1.69, -0.47, -0.92, 0.55],
  [-2.32, -0.35, 0.16, 0.77]
];
const finishCuts = [
  [-1.29, -1.18, 0.16, 1.37],
  [-0.38, -1.9, -0.68, 1.04],
  [-1.9, -0.71, 0.92, 0.89],
  [-1.41, -1.32, -0.94, 1.14],
  [-2.34, -0.36, 0.14, 0.58]
];
const variants = {
  dive: [-2.46, -0.41, 0.11, 0.55],
  lift: [-0.35, -2.12, 0.23, 0.86],
  stab: [-1.13, -1.31, 0.09, 1.44],
  counter: [-1.35, -1.21, -0.22, 1.45],
  flank: [-1.19, -1.23, 1.22, 0.77]
};
function melee(rig, limb, b, m, h) {
  const { arm, elbow, wrist, blade, s } = limb;
  const { side, arc, u, dual, tonfa, thrust, rush, envelope: w, strike, ult, step } = m;
  const final = ult && step === 4;
  const preload = ult && s < 0 && m.lift > 0;
  const relay = ult && !final && s !== side ? windowed(u, -0.08, 0.28, 0.55, 0.915) : 0;
  const lead = rush || !tonfa || s === side || final;
  const active = w > 0 && (s < 0 || dual || (tonfa && !thrust));
  blade.visible = !!active;
  if (!w) return;
  if (!active) {
    orient(arm, rot(0.32 + 0.92 * m.follow, 0.37, 0.53 + 0.52 * m.wind), w);
    orient(elbow, rot(-1.22), w);
    return;
  }
  const mount = tonfa ? elbow : wrist;
  if (blade.parent !== mount) mount.add(blade);
  blade.position.set(tonfa ? s * 0.36 : 0, tonfa ? -1.06 : 0, tonfa ? 0.23 : 0);
  blade.rotation.set(tonfa ? 3.02 : 3.24, 0, s * 0.08);
  // Only the striking elbow projects its blade. Do not drag a second,
  // idle pink rod along the hip while the other elbow winds up.
  const extend =
    tonfa && !rush
      ? Math.max(
          ease(lead ? strike : 0, 0.05, 0.72),
          ult ? Math.max(s < 0 ? m.lift : windowed(m.end, -0.52, -0.27, -0.2, 0), m.drop) : 0
        )
      : ease(w, 0, 0.64);
  blade.visible = extend > 0.01;
  blade.scale.y = extend;
  orient(arm, rot(-0.48, s * 0.26, s * 0.51), w);
  orient(elbow, rot(-1.53, 0, s * 0.19), w);
  if (relay) {
    orient(arm, rot(0.26, s * 0.39, s * 0.47), relay);
    orient(elbow, rot(-1.96), relay);
  }
  if (preload || final) {
    // One elbow can already be above the head during blow four. Let the
    // other clear its previous swing before lifting. NT-D opens out to
    // clear the rifle, the base variant carries both blades down low.
    const prep = s < 0 ? m.lift : windowed(m.end, -0.51, -0.24, -0.22, 0);
    const through = ease(m.end, 0, 0.46);
    orient(arm, h.nt ? rot(-0.97, s * 1.33, s * 0.75) : rot(-2.59, s * 0.29, s * 0.41), prep);
    orient(elbow, rot(h.nt ? -1.25 : -0.61), prep);
    orient(
      arm,
      rot(
        -1.56 + (h.nt ? 0.55 : 1.26) * through,
        s * (-0.45 + (h.nt ? 1.72 : 0.7) * through),
        s * (0.09 + 0.43 * through)
      ),
      m.drop
    );
    orient(elbow, rot(-0.09 - 0.55 * through), m.drop);
    aimLimb(rig.root, arm, b.tip, windowed(m.end, -0.26, -0.02, 0.055, 0.4));
    return;
  }
  if (!lead) return;
  if (rush) {
    const after = h.connected ? ease(h.t - h.contactTime, 0, 0.137) : 0;
    const drive = m.close;
    // L crosses two hand-held blades then cuts out. I drives one arm
    // straight through, using the forearm-mounted hinge, never a wrist.
    const yaw = dual ? s * (1.04 - 1.63 * drive + 1.87 * after) : -0.38 + 0.61 * drive;
    const pitch = dual ? -1.36 + s * (0.74 - 0.58 * drive + 0.42 * after) : -0.34 - 1.05 * drive;
    orient(arm, rot(pitch, yaw, s * (0.65 - 0.47 * drive + 0.46 * after)), w);
    orient(elbow, rot(-1.37 + 1.26 * drive - 0.62 * after), w);
    orient(wrist, rot(0.12, s * (0.48 - 0.61 * drive + 0.52 * after)), w);
    aimLimb(rig.root, arm, b.tip, w * drive * (1 - after) * (dual ? 0.36 : 1));
    return;
  }
  const [start, end, span, fold] = ult
    ? finishCuts[step]
    : tonfa
      ? tonfaCuts[step]
      : variants[h.style] || saberCuts[step] || saberCuts[0];
  const force = windowed(u, 0.105, 0.391, 0.455, 0.803);
  const pitch = start + (end - start) * (arc + 1) * 0.5;
  const yaw = -s * 0.23 + arc * span * (h.style === 'flank' ? h.side || 1 : 1);
  orient(arm, rot(pitch, yaw, s * (0.59 - 0.51 * force)), strike);
  orient(elbow, rot(-0.14 - fold * (1 - force), 0.05 * s, 0.09 * s), strike);
  orient(wrist, rot(0.09 + 0.46 * arc, 0.34 * arc * span), strike);
  aimLimb(rig.root, arm, b.tip, strike * windowed(u, 0.125, 0.403, 0.438, 0.696));
}

export function animateUnicorn(rig, a, t, dt, run, park) {
  const p = rig.parts,
    h = a.act,
    x = h?.t || 0,
    rx = h?.rx;
  const lunge = rx === 3 || (rx === 5 && h.nt);
  const close = lunge ? closure(a, h) : 0;
  const m = attack(h, close),
    cut = m.envelope;
  rig.cutIndex = m.step;
  const rush = lunge ? windowed(x, 0, 0.095, h.len - 0.16, h.len) : 0;
  const armed =
    rx === 5 && !h.nt
      ? windowed(x, 0, 0.24, 0.48, 0.72)
      : rx === 0
        ? ease(x, 0, h.ignite)
        : rx === 4 && h.nt
          ? windowed(x, 2.57, 3, 3.28, 3.64)
          : !h
            ? ease(a.aim || 0, 0, 0.29)
            : 0;
  const shield = rx === 2 && !h.nt ? windowed(x, 0, 0.155, 1.12, 1.28) : rx === 3 && !h.nt ? rush : 0;
  const recoil = rx === 5 && !h.nt ? x - 0.31 : 0.38 - (a.fired || 0);
  const kick = armed * windowed(recoil, 0.009, 0.079, 0.125, 0.372);
  const load = rx === 4 ? windowed(x, 0, 0.27, h.nt ? 0.81 : 0.37, h.nt ? 1.1 : 0.62) : 0;
  const breathe = Math.sin(t * 2.45),
    air = !!a.airborne;
  const stride = Math.sin(t * 13) * run * (1 - 0.75 * cut);
  const snap = m.strike * windowed(m.u, 0.06, 0.4, 0.51, 0.86);
  const jack = rx === 2 && h.nt ? windowed(x, 0, 0.18, 0.4, 0.68) : 0;
  const spread = jack * ease(x, 0.12, 0.34);
  const weight = Math.max(cut, armed, shield, load, rush, jack);
  // Preload, a sharp pull and a later catch at the knees. Keep the
  // IK target untouched at ignition, including the last NT-D blast.
  const brace = armed * windowed(recoil, 0.045, 0.145, 0.193, 0.38);
  const pump = rx === 2 && !h.nt ? shield * Math.sin((Math.max(0, x - 0.17) * Math.PI) / 0.062) : 0;
  const sweep = m.tonfa ? 1 : 1.24;
  const coil = m.wind * sweep,
    pass = m.follow * sweep;
  const step = (pass - coil) * (m.heavy ? 0.13 : 0.25) * -m.side;
  const recoilLean = 0.37 * kick + 0.085 * brace;
  const bash = rx === 3 && !h.nt ? rush : 0;
  const tube = rx === 5 && !h.nt ? armed : 0;
  const heavy = m.heavy ? 1 : 0;
  const fireLine = rx === 2 && !h.nt ? shield : 0;
  const windup = rush * (1 - close);
  const impact = rush * close;
  const recoilCatch = lunge && h.connected ? rush * ease(x - h.contactTime, 0, 0.092) : 0;
  const twist =
    1.08 * m.roll +
    0.095 * pump +
    0.38 * armed -
    0.52 * shield -
    0.44 * kick -
    0.17 * stride -
    0.27 * bash +
    0.17 * tube +
    0.52 * bash * (1 - close);
  const bend =
    0.31 * rush +
    0.29 * impact -
    0.24 * recoilCatch -
    (h?.nt ? 0.17 : 0.43) * m.lift +
    (h?.nt ? 0.13 : 0.36) * m.drop +
    0.19 * bash +
    0.38 * snap -
    recoilLean +
    0.36 * jack -
    0.65 * spread -
    0.31 * load -
    (0.26 + 0.18 * heavy) * coil +
    (0.32 + 0.13 * heavy) * pass +
    0.16 * fireLine;
  const drive =
    0.69 * snap +
    0.62 * pass -
    0.65 * coil -
    0.33 * windup +
    0.91 * impact -
    0.43 * recoilCatch -
    0.42 * kick -
    0.18 * brace +
    0.21 * m.drop;

  p.pelvis.position.y +=
    0.032 * breathe -
    0.15 * run -
    0.32 * weight -
    0.44 * snap -
    0.16 * kick -
    0.33 * brace -
    0.42 * jack +
    0.62 * spread -
    0.36 * bash -
    0.28 * windup -
    0.24 * recoilCatch +
    0.42 * m.lift -
    0.59 * m.drop -
    0.32 * coil -
    0.43 * pass -
    0.18 * tube;
  p.pelvis.position.z += drive;
  p.pelvis.position.x += 0.41 * m.roll - 0.08 * stride + 0.24 * shield - 0.18 * tube;
  p.pelvis.rotateY(twist * 0.37 + step);
  p.chest.rotateY(twist * 0.63 - 0.54 * step);
  p.chest.rotateX(0.21 * run + bend - (a.stun ? 0.22 : 0));
  p.chest.rotateZ(0.4 * m.roll + 0.22 * rush - 0.11 * armed + 0.16 * shield);
  p.head.rotateY(-twist * 0.82);
  p.head.rotateX(-0.16 * run - 0.71 * bend - (a.pitch || 0) * 0.65);
  const motion = rxDrive(rig, a, dt, park, m);
  if (a.headGun) {
    const q = station(a, 'headL').q;
    orient(p.head, p.pelvis.quaternion.clone().multiply(p.chest.quaternion).invert().multiply(q), 1);
  }
  // Choose one leading foot. Locomotion yields to the weapon step, so
  // running, flying and lunging cannot all lengthen the same stride.
  const travel = air ? 0.26 : stride * 0.48;
  const tuck = sat(motion.tuck);
  const stepPose = 0.18 * m.drop + 0.26 * m.roll + 0.13 * armed - 0.1 * shield;
  const lead = (bash ? -1 : 1) * (0.29 + 0.09 * close);
  const stridePose = travel * (1 - tuck) + 0.26 * tuck;
  const split = rush * lead + (1 - rush) * (stepPose + (1 - weight) * stridePose);
  for (const limb of rig.legs) {
    const { s, leg, knee, ankle } = limb;
    const forward = Math.max(0, -s * split);
    leg.rotateX(s * split - 0.22 * weight - 0.22 * tuck - (air ? 0.1 : 0));
    leg.rotateZ(-0.2 * motion.bank + s * (0.065 * weight + 0.035 * rush));
    knee.rotateX((air ? 0.46 : 0) + 0.39 * weight + tuck * (0.39 - 0.16 * s) + 0.64 * forward);
    ankle.rotateX((air ? 0.27 : -s * split * 0.26) - 0.23 * weight);
    if (!park) plantFoot(rig, a, limb, Math.max(weight, motion.plant), dt);
  }
  for (const [i, limb] of rig.arms.entries()) {
    const { arm, elbow, pauldron, s } = limb;
    arm.rotateX(
      0.42 * s * stride +
        0.58 * motion.thrust +
        0.32 * motion.shock +
        0.29 * rush -
        0.11 * breathe -
        0.22 * load
    );
    arm.rotateZ(s * (0.13 * run + 0.04 * breathe + 1.25 * load + 0.54 * motion.tuck));
    elbow.rotateX(-0.13 - 0.22 * run - 0.47 * load - 0.29 * cut);
    pauldron.rotateZ(s * (0.21 * weight + 0.12 * load + 0.04 * breathe));
    pauldron.rotateX(-0.18 * snap + 0.12 * kick);
    melee(rig, limb, rig.blades[i], m, h);
  }
  if (a.reload > 0 && !cut && !armed) p.handR.rotateX(0.57 * Math.sin(Math.PI * sat(a.reload / a.st.reload)));
  ranged(rig, a, h, close);
}
