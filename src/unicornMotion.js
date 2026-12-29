// Layered over the two authored chassis poses. +Z is forward. All targets,
// including remote shields, stay in the frame of the simulation root.
import { T, V, clamp, sat, smoothstep as ease } from './common.js';
import { aimLimb, plantFoot, swingClip } from './swingMotion.js';
import { station } from './rxMounts.js';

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

function ranged(rig, a, h, dt) {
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
  const kick = aim * windowed(elapsed, 0.008, 0.064, 0.074, 0.35);
  const volley = rx === 2 && !nt ? windowed(x, 0, 0.163, 1.12, 1.28) : 0;
  const bash = rx === 3 && !nt ? windowed(x, 0, 0.09, h.len - 0.145, h.len) : 0;
  const jack = rx === 2 && nt ? windowed(x, 0, 0.19, 0.33, 0.68) : 0;
  const guard = Math.max(bash, (rig.guard = sat((rig.guard || 0) + (a.guard ? 1 : -1) * dt * 9)));
  const stow = launcher || (rx === 4 && (!green || x < 2.54)) || (rx === 3 && nt) || (rx === 5 && nt);
  // Keep the rifle docked across chained slashes. It must not flash in
  // the hand between two swings or occupy the same grip as a saber.
  const dock = h?.kind === 'slash' || (!h && a.comboWait > 0 && !aim) || jack > 0 || stow;
  p.magnum.visible = !dock;
  rig.docked.visible = !!dock;
  rig.launcher.visible = !!launcher;
  rig.launcher.quaternion.copy(p.magnum.quaternion);
  rig.launcher.position.copy(p.magnum.position);
  if (aim) {
    const m = station(a, launcher ? 'launcher' : 'magnum');
    const weapon = launcher ? rig.launcher : p.magnum;
    const grip = m.hub.add(V(0, -kick * 0.05, -kick * 0.35));
    const rotation = m.q.multiply(rot(-0.23 * kick)).multiply(weapon.quaternion.clone().invert());
    reach(
      rig,
      rig.arms[0],
      grip.clone().sub(weapon.position.clone().applyQuaternion(rotation)),
      rotation,
      aim
    );
    if (green) reach(rig, rig.arms[1], grip.add(V(0.56, 0.01, 0.27)), rot(-1.52, -0.67), aim);
  }
  if (launcher) {
    // Draw over the outside of the shoulder and settle into the palm.
    const lift = windowed(x, 0, 0.25, 0.5, 0.72);
    const arc = Math.sin(Math.PI * lift);
    place(
      rig,
      rig.launcher,
      V(-1.15 - 1.52 * arc, 6.52 + 1.66 * arc, -1.42 + 2.15 * arc),
      rot(0.46 * arc),
      1 - lift
    );
  }
  if (volley || guard) {
    const m = station(a, 'shieldL');
    const w = Math.max(volley, guard);
    const thrust = bash * ease(x, 0, 0.14);
    const hub = volley ? m.hub : V(0.53, 6.4, 1.92 + 0.56 * thrust);
    reach(rig, rig.arms[1], hub.clone().add(volley ? V(-0.63, -0.4, 0.42) : V(0.12, -0.45, -0.54)), null, w);
    place(rig, p.shield, hub, volley ? m.q : rot(-0.14, -0.16, 0.15), w);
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
function attack(h) {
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
        ? windowed(u, 0, 0.18, 0.69, 1)
        : 0;
  const strike = ult ? windowed(u, -0.083, 0.297, 0.55, 0.917) : envelope;
  const side = step % 2 ? 1 : -1;
  const arc = 2 * ease(u, 0.075, 0.76) - 1;
  const heavy = h?.heavy || (ult && step === 4);
  const direction = h?.style === 'flank' ? h.side || 1 : 1;
  const roll = rush ? (dual ? 0.51 : -0.32) * envelope : -side * arc * envelope * direction;
  return { u, step, side, arc, roll, heavy, dual, tonfa, thrust, rush, envelope, strike, ult };
}
function melee(rig, limb, b, m, h) {
  const { arm, elbow, wrist, blade, s } = limb;
  const { side, arc, u, heavy, dual, tonfa, thrust, rush, envelope: w, strike } = m;
  const active = w > 0 && (s < 0 || dual || (tonfa && !thrust));
  blade.visible = !!active;
  if (!active) return;
  const mount = tonfa ? elbow : wrist;
  if (blade.parent !== mount) mount.add(blade);
  blade.position.set(tonfa ? s * 0.36 : 0, tonfa ? -1.06 : 0, tonfa ? 0.23 : 0);
  blade.rotation.set(tonfa ? 3.02 : 3.24, 0, s * 0.08);
  blade.scale.y = ease(w, 0, 0.64);
  const lead = rush ? 1 : tonfa && s !== side ? 0 : 1;
  const sweep = side * arc;
  // The free hand chambers for its next pass, instead of teleporting
  // between consecutive contacts in the five-hit finisher.
  orient(arm, rot(0.13, s * 0.77, s * 0.48), w);
  orient(elbow, rot(-1.15, 0, s * 0.19), w);
  if (!lead) return;
  const force = rush
    ? ease(h.t, 0, Math.min(0.145, h.contactTime || 0.145))
    : windowed(u, 0.025, 0.385, 0.48, 0.93);
  // Opening diagonal, rising return, flat sweep, then a plunging finisher.
  const stab = h.style === 'stab' || h.style === 'counter';
  const angle =
    h.style === 'dive'
      ? 1.24
      : h.style === 'lift'
        ? -1.07
        : stab
          ? 0.06
          : heavy
            ? 1.18
            : [0.67, -0.47, 0.08, -0.72, 0.39, -0.15][m.step % 6];
  const cross = dual ? 1.17 - 1.5 * force : 0.37 - 0.3 * force;
  const pitch = rush ? -0.6 - 0.85 * force + (dual ? 0.24 * s : 0) : -1.16 + arc * angle;
  const span = h.style === 'flank' ? 1.03 * (h.side || 1) : Math.abs(angle) > 1 ? 0.38 : stab ? 0.15 : 0.82;
  const yaw = rush ? s * cross : -s * 0.22 - sweep * span;
  const weight = rush ? w : strike;
  orient(arm, rot(pitch, yaw, s * (0.4 - 0.31 * force)), weight);
  orient(elbow, rot(-0.13 - (stab ? 1.16 : 0.63) * (1 - force), 0.05 * s, 0.09 * s), weight);
  orient(wrist, rot(0.09 + 0.37 * arc, -sweep * 0.22), weight);
  aimLimb(rig.root, arm, b.tip, weight * (rush ? force : windowed(u, 0.08, 0.41, 0.43, 0.76)));
}

export function animateUnicorn(rig, a, t, dt, run, park) {
  const p = rig.parts,
    h = a.act,
    x = h?.t || 0,
    rx = h?.rx;
  const m = attack(h),
    cut = m.envelope;
  const lunge = rx === 3 || (rx === 5 && h.nt);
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
  const kick = armed * windowed(recoil, 0.009, 0.068, 0.082, 0.345);
  const load = rx === 4 ? windowed(x, 0, 0.27, h.nt ? 0.81 : 0.37, h.nt ? 1.1 : 0.62) : 0;
  const breathe = Math.sin(t * 2.45),
    air = !!a.airborne;
  const stride = Math.sin(t * 13) * run * (1 - 0.75 * cut);
  const snap = m.strike * windowed(m.u, 0.06, 0.4, 0.51, 0.86);
  const weight = Math.max(cut, armed, shield, load, rush);
  const twist = 0.65 * m.roll + 0.28 * armed - 0.32 * shield - 0.19 * kick - 0.17 * stride;
  p.pelvis.position.y += 0.032 * breathe - 0.15 * run - 0.31 * weight - 0.23 * snap - 0.14 * kick;
  p.pelvis.position.z += 0.22 * snap + 0.2 * rush - 0.14 * kick;
  p.pelvis.position.x += 0.14 * m.roll - 0.08 * stride + 0.15 * shield;
  p.pelvis.rotateY(twist * 0.37);
  p.chest.rotateY(twist * 0.63);
  p.chest.rotateX(0.21 * run + 0.27 * rush + 0.28 * snap - 0.24 * kick - 0.13 * load - (a.stun ? 0.22 : 0));
  p.chest.rotateZ(0.17 * m.roll + 0.12 * rush - 0.08 * armed + 0.11 * shield);
  p.head.rotateY(-twist * 0.82);
  p.head.rotateX(-0.16 * run - 0.18 * snap + 0.13 * kick - (a.pitch || 0) * 0.65);
  if (a.headGun) {
    const q = station(a, 'headL').q;
    orient(p.head, p.pelvis.quaternion.clone().multiply(p.chest.quaternion).invert().multiply(q), 1);
  }
  for (const limb of rig.legs) {
    const { s, leg, knee, ankle } = limb;
    leg.rotateX(air ? 0.16 + s * (0.39 + 0.39 * cut) - 0.18 * cut : s * stride * 0.61);
    knee.rotateX(air ? 0.48 + 0.28 * cut : Math.max(0, -stride * s) * 0.78);
    ankle.rotateX(air ? 0.34 : -stride * s * 0.22);
    if (!park) plantFoot(rig, a, limb, weight, dt);
  }
  for (const [i, limb] of rig.arms.entries()) {
    const { arm, elbow, pauldron, s } = limb;
    arm.rotateX(0.42 * s * stride + 0.29 * rush - 0.11 * breathe - 0.22 * load);
    arm.rotateZ(s * (0.13 * run + 0.04 * breathe + 0.84 * load));
    elbow.rotateX(-0.13 - 0.22 * run - 0.47 * load - 0.29 * cut);
    pauldron.rotateZ(s * (0.21 * weight + 0.12 * load + 0.04 * breathe));
    pauldron.rotateX(-0.18 * snap + 0.12 * kick);
    melee(rig, limb, rig.blades[i], m, h);
  }
  if (a.reload > 0 && !cut && !armed) p.handR.rotateX(0.57 * Math.sin(Math.PI * sat(a.reload / a.st.reload)));
  ranged(rig, a, h, dt);
}
