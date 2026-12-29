import { RAPTOR, SIEGE } from '../content/roster.js';
import { broken, WEAPON, SHIELD } from '../wear.js';
import { foldArms } from '../xArt.js';
import { facing } from '../simulation/rules.js';
import { aimLimb, braceArm } from '../swingMotion.js';
import { T, V, PI, UP, lerp, smoothstep } from '../common.js';

const q1 = new T.Quaternion(),
  q2 = new T.Quaternion(),
  q3 = new T.Quaternion(),
  e1 = new T.Euler();
// Begin with the authored swing. Resolve guards, weapon alignment and
// two-handed grip targets against the just-computed spine.
export function poseArms(sample, spine) {
  const { rig, a, t, dt, showcase, nu, displayNu, carry } = sample;
  const { raw, fixedGun, aim, releasing, setShoulder, shot, support, seat, braced, reach } = sample.weapons;
  const { pulse, back, buckle, lateral, tech, block, stagger } = sample.hit;
  const { glide, speed, rush, bank, sweepBack, stride, brake, pitch, crouch, groundMove, readyWeight, idle } =
    sample.motion;
  const { plane, attacking, phase, side, cut, swing, stab, high, arc, wind, drive, wide, liftHit, follow } =
    sample.swing;
  const { hip, body, curves, launch, twist, lean, stop, hitDrive, folded } = spine;
  // Clear the hip rails with both arms. The torso absorbs the chest pulse.
  const clearance = fixedGun
    ? smoothstep(raw.t, 0, 0.16) * (1 - smoothstep(raw.t, raw.len - 0.18, raw.len))
    : 0;
  if (fixedGun)
    body.rotation.x += clearance * (0.075 - (raw.kind === 'calidus' ? 0.108 : 0.065) * (a.mountKick || 0));
  for (const { s, arm, elbow, wrist, mount, gunRoot, blade, pauldron } of rig.arms) {
    const use = !!gunRoot,
      trigger = use ? aim : 0,
      recoil = (a.recoil || 0) * ((!rig.sf && rig.id !== RAPTOR) || a.gunSide === s ? 1 : 0);
    const natural = (use ? 0.117 : 0.097) + idle * (s + 1.2) + s * Math.cos(stride) * groundMove * 0.49;
    let ax =
      lerp(
        natural +
          0.49 * sweepBack +
          s * 0.29 * bank -
          0.29 * glide * (s < 0 ? 1 : 0) +
          readyWeight * (s < 0 ? -0.32 : 0.22),
        -1.033 - pitch * 0.49 - lean * 0.67,
        trigger
      ) +
      recoil * 0.17;
    let az =
      s *
      (0.148 + 0.053 * speed + (showcase ? 0.071 : 0) + rush * 0.31 + glide * 0.14) *
      (1 - trigger * 0.72);
    let ay = -twist * 0.76 - 0.29 * bank * (1 - trigger);
    let ex =
      lerp(
        -0.446 -
          (showcase ? 0.142 : 0) -
          groundMove * 0.37 -
          sweepBack * (s < 0 ? 0.49 : 0.19) -
          readyWeight * (s < 0 ? 0.36 : 0.21),
        -0.55,
        trigger
      ) -
      recoil * 0.269;
    if (clearance) {
      ax += 0.14 * clearance;
      az += s * 0.28 * clearance;
      ex += 0.13 * clearance;
    }
    if (use && setShoulder) {
      ax += 0.13 * setShoulder;
      az += s * 0.11 * setShoulder;
      ex -= 0.08 * setShoulder;
    }
    if (rig.pt && raw?.kind === 'collapse') {
      ax = -0.89;
      az = s * 0.06;
      ay = -0.32 * s;
      ex = -0.85;
    }
    if (rig.impulse && showcase) {
      ax += s < 0 ? -0.027 : 0.085;
      az = s * (s < 0 ? 0.39 : 0.44);
      ex = -0.378;
    }
    if (displayNu) {
      ax = 0.249;
      az = s * (s < 0 ? 0.237 : 0.204);
      ay = s < 0 ? -0.231 : 0;
      ex = s < 0 ? -1.147 : -0.312;
    }
    if (!use) {
      ax -= block * 1.02;
      az += s * block * 0.236;
      ex -= block * 0.96;
      ay -= block * 0.84;
    } else {
      ax += block * 0.26;
      az += s * block * 0.5;
      ex -= block * 0.71;
    }
    ax += stagger * 0.12 + 0.47 * back - 0.47 * buckle + 0.15 * crouch;
    az += s * (tech * 0.42 + stagger * 0.28 + 0.36 * pulse + 0.16 * brake) + lateral * 0.28;
    ex += 0.26 * pulse - 0.18 * buckle;
    if (attacking || swing > 0.01) {
      const useBlade = s === side;
      const actArm = liftHit
        ? -0.51 - cut * 1.29
        : stab
          ? -0.61 - cut * 0.879
          : high
            ? -2.68 + cut * 2.16
            : -1.32 - arc * 0.36 - 0.15 * drive;
      ax = lerp(ax, useBlade ? actArm : 0.72 - arc * 0.47 + 0.33 * drive, swing);
      ay = lerp(ay, useBlade ? arc * (rig.motion ? 0.53 : 1.12) * wide - side * 0.13 : -arc * 0.244, swing);
      az = lerp(az, useBlade ? (high ? s * 0.277 : s * (0.64 - 0.41 * cut)) : 0.72 * s, swing);
      ex = lerp(ex, useBlade ? -0.92 + 0.74 * cut + 0.29 * drive : -0.92, swing);
    }
    if (plane && s === side) {
      const stroke = 2 * cut - 1;
      const press = swing * (1 - drive);
      ax = lerp(ax, -1.38 - 0.45 * plane.rise * stroke, press * 0.64);
      ay += (0.43 * plane.span * stroke - 0.27 * arc * wide) * swing;
      ex -= plane.fold * press * 0.57;
      // The interceptor closes several metres during the wind-up. Fold
      // the leading elbow back inside the shoulder line on the first pass.
      if (rig.id === RAPTOR && raw.step < 2) {
        ay -= s * 0.51 * drive;
        az -= s * 0.28 * drive;
        ex -= 0.47 * drive;
      }
    }
    if (support) {
      ax = lerp(ax, s < 0 ? -0.56 : 0.238, seat);
      ex = lerp(ex, s < 0 ? -0.36 : -0.887, seat);
      az += s * (0.24 * braced + 0.63 * reach);
      ay += s * 0.18 * braced;
    }
    const palmAim = rig.reactor && !showcase && !attacking && !a.guard && !raw && a.gunSide === s ? aim : 0;
    if (rig.reactor) {
      ax = lerp(ax, -1.36 - pitch * 0.57 - lean * 0.65, palmAim);
      ex = lerp(ex, -0.22, palmAim);
      ay = lerp(ay, -twist, palmAim);
      if (showcase) {
        ax = 0.07;
        ex = -0.21;
        az = s * 0.138;
        ay = s * 0.08;
      }
      if (raw?.kind === 'unibeam' || raw?.kind === 'assemble') {
        az = s * (raw.kind === 'assemble' ? 0.69 : 0.39);
        ax = 0.15;
        ex = -0.31;
      }
      if (attacking && s === side) {
        ax = -0.49 - 1.01 * drive;
        ex = -1.35 + 1.27 * drive;
      }
    }
    const active = s === shot.side;
    if (active) {
      ax += 0.36 * shot.pull;
      ex -= 0.53 * shot.pull;
      az += s * 0.22 * shot.pull;
      ay -= 0.81 * shot.turn;
    } else {
      ax += 0.48 * shot.brace;
      az += s * 0.55 * shot.brace;
      ex -= 0.37 * shot.brace;
      ay -= 0.36 * shot.turn;
    }
    ax += 0.71 * launch + 0.38 * back;
    az += s * (0.35 * launch + 0.37 * stop + 0.34 * hitDrive);
    if (rig.id !== RAPTOR && attacking && s !== side && !raw.over) {
      ax += 0.76 * wind - 0.68 * follow;
      az += s * (0.59 * wind + 0.55 * drive);
      ex -= 0.32 * wind;
    }
    if (broken(a, s > 0 ? SHIELD : WEAPON) && !support && !attacking && !rig.custom) {
      const droop = (1 - swing) * (1 - block) * (1 - aim) * (1 - stagger * 0.75);
      ax = lerp(ax, 0.22 + 0.08 * Math.sin(t * 3.43 + s), droop * 0.89);
      az = lerp(az, s * 0.08, droop * 0.84);
      ex = lerp(ex, -0.13, droop * 0.87);
    }
    if (pauldron) pauldron.rotation.set(ax * 0.214, ay * 0.33, az * 0.32 - s * 0.092, 'YXZ');
    const smoothArm = 1 - Math.exp(-dt * (attacking ? 69 : 39));
    const smoothing = dt > 0.2 ? 1 : releasing && active ? Math.max(0.77, smoothArm) : smoothArm;
    q1.setFromEuler(e1.set(ax, ay, az, 'YXZ'));
    q2.setFromEuler(e1.set(ex, 0, 0, 'XYZ'));
    if (curves) {
      curves.arm(arm, q1);
      curves.arm(elbow, q2);
      curves.arm(pauldron, pauldron.quaternion);
    }
    carry.mix(arm, q1);
    carry.mix(elbow, q2);
    carry.mix(pauldron);
    arm.quaternion.slerp(q1, smoothing);
    elbow.quaternion.slerp(q2, smoothing);
    wrist.rotation.set(0, 0, 0);
    if (
      !showcase &&
      !raw &&
      !a.down &&
      !a.guard &&
      !a.stun &&
      !a.tech &&
      setShoulder < 0.01 &&
      (palmAim || (use && (!rig.pt || s < 0)))
    ) {
      const weight = (palmAim || aim) * (1 - swing) * (1 - block);
      braceArm(
        hip,
        body,
        arm,
        elbow,
        wrist,
        s,
        pitch + (active ? shot.rise * 0.43 : 0),
        active ? shot.pull : 0,
        weight
      );
    }
    if (folded > 0.002) foldArms(arm, elbow, s, folded);
    if (rig.reactor) {
      wrist.rotation.y = -s * 0.96 * (1 - palmAim);
      if (attacking && s === side)
        aimLimb(rig.root, arm, wrist, 1 - smoothstep(Math.abs(phase), 0.026, 0.193));
      if (palmAim > 0) {
        q1.copy(hip.quaternion)
          .multiply(body.quaternion)
          .multiply(arm.quaternion)
          .multiply(elbow.quaternion)
          .invert();
        wrist.quaternion.slerp(q1.multiply(q2.setFromEuler(e1.set(-pitch - shot.rise, 0, 0))), palmAim);
      }
    }
    if (nu && s > 0) {
      const inv = q1
        .copy(hip.quaternion)
        .multiply(body.quaternion)
        .multiply(arm.quaternion)
        .multiply(elbow.quaternion)
        .invert();
      const rot = q2.setFromEuler(
        e1.set(
          0.025 + 0.24 * speed - 0.37 * braced,
          1.369 - 1.21 * block + 0.168 * braced,
          0.144 - 0.14 * block + 0.291 * braced,
          'ZXY'
        )
      );
      rig.buckler.quaternion.copy(inv.multiply(rot));
    }
    // Align emitters in world space with the simulated aim vector.
    if (use) {
      gunRoot.visible = !support && !(attacking || swing > 0.32);
      blade.visible =
        !support && !gunRoot.visible && (s === side || rig.id === RAPTOR || rig.sf || rig.impulse);

      q1.copy(hip.quaternion)
        .multiply(body.quaternion)
        .multiply(arm.quaternion)
        .multiply(elbow.quaternion)
        .invert();
      if (blade.visible) {
        // The keyed shoulders already supply part of the cut. Keep the
        // hand in front of the fin racks even during the backswing.
        const theta = plane
          ? (2 * cut - 1) * plane.span
          : arc * (high ? 0.52 : rig.motion ? 1.49 : 1.98) * wide;
        const towards = V(
          Math.sin(theta),
          plane
            ? (2 * cut - 1) * plane.rise
            : liftHit
              ? -1.12 + 2.38 * cut
              : stab
                ? 0.04
                : high
                  ? 1.27 - 2.45 * cut
                  : 0.02 - arc * 0.53,
          Math.cos(theta)
        ).normalize();
        if (s !== side) towards.set(s * 0.52, -0.48 + follow * 0.37, -0.79).normalize();
        // Steer the blade through the actual contact point, even on a rising target.
        const align =
          attacking && s === side && raw.target && (raw.aimVector || facing(a, raw.target) < 1)
            ? 1 - smoothstep(Math.abs(phase), 0.028, 0.161)
            : 0;
        if (align) {
          const goal = raw.aimVector
            ? a.p.clone().add(raw.aimVector)
            : raw.target.p.clone().add(V(0, 4.28, 0));
          rig.root.worldToLocal(goal);
          const grip = rig.root.worldToLocal(mount.getWorldPosition(V()));
          towards.lerp(goal.sub(grip).normalize(), align).normalize();
        }
        q3.copy(q1).multiply(q2.setFromUnitVectors(UP, towards));
        carry.mix(blade, q3);
        blade.quaternion.slerp(q3, Math.max(align, smoothing));
      }
      q2.setFromEuler(e1.set(-pitch - recoil * 0.047 - (active ? shot.rise : 0), 0, 0, 'YXZ'));
      q1.multiply(q2);
      q3.setFromEuler(e1.set(PI * 0.5 - (showcase ? 0.38 : 0.117) + idle, s * 0.123, -s * 0.046, 'YXZ'));
      if (nu)
        q3.copy(q1).multiply(
          q2.setFromEuler(e1.set(showcase ? 0.674 : 0.752, showcase ? -0.443 : -0.107, 0.015, 'YXZ'))
        );
      if (rig.id === SIEGE && !rig.custom) {
        // The long siege muzzle needs clearance even at the lowest point of the stance.
        q3.copy(q1).multiply(
          q2.setFromEuler(e1.set((showcase ? 0.709 : 0.586) + pitch, -0.189, 0.043, 'YXZ'))
        );
      }
      gunRoot.quaternion.copy(q3).slerp(q1, trigger);
    }
  }
}
