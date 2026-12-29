import { plantFoot } from '../swingMotion.js';
import { PI, sat, lerp, clamp } from '../common.js';

// Resolve the feet after pelvis and weight transfer, before the arm pass.
export function plantLegs(sample, spine) {
  const { rig, a, t, dt, showcase, nu, displayNu, carry } = sample;
  const { setShoulder, shot, braced } = sample.weapons;
  const { catchWeight, buckle, lateral, tech, stagger } = sample.hit;
  const {
    physics,
    glide,
    skate,
    air,
    rush,
    bank,
    surge,
    load,
    stride,
    fwd,
    dash,
    brake,
    groundMove,
    readyWeight,
    plant
  } = sample.motion;
  const { attacking, swing, wind, drive, lunge } = sample.swing;
  const { hip, stance, curves, launch, twist } = spine;
  // Deep ready poses already lower the hips. Let the knees take the
  // extra compression instead of pushing both feet farther apart.
  const baseStep = showcase ? stance : Math.min(stance, 0.3);
  const planted =
    !showcase && !rig.custom && !a.airborne && !a.down && !a.dash && a.p && a.v && a.kick
      ? attacking
        ? 1
        : Math.max(
            shot.brace,
            swing,
            setShoulder,
            catchWeight,
            sat((physics?.compression || 0) * 7),
            a.landing > 0 ? 0.87 : 0
          )
      : 0;
  for (const limb of rig.legs) {
    const { s, leg, knee, ankle, contact } = limb;
    const ph = stride + (s < 0 ? PI : 0),
      sweep = Math.cos(ph),
      lift = Math.max(0, -Math.sin(ph));
    const parked = showcase && rig.impulse;
    const dz = displayNu
      ? 0.027
      : s * 0.64 * braced +
        (s * ((parked ? 0.08 : showcase ? 0.327 : 0.232) + baseStep * 0.97) + sweep * groundMove * fwd * 1.26) * (1 - swing * 0.4) +
        s * (plant * (0.9 + 0.69 * lunge) + skate * 0.9 + brake * 0.48 + readyWeight * 0.58) +
        drive * 0.42 -
        brake * 0.59 -
        0.32 * glide * surge;
    const dx = displayNu
      ? s * (rig.motion ? 0.926 : 1.232)
      : s * ((showcase ? (rig.impulse ? 0.895 : 0.45) : 0.33) + baseStep * 1.86) -
        bank * sweep * groundMove * 0.995 +
        s * (0.51 * skate + 0.17 * buckle + 0.31 * brake + 0.19 * readyWeight) +
        bank * 0.76;
    const h =
      hip.position.y +
      (rig.pt ? leg.position.y : 0) -
      (nu ? 0.667 : 0.54) -
      lift * groundMove * 0.58 -
      0.39 * wind * (s * plant > 0 ? 1 : 0);
    const thigh = -knee.position.y,
      shin = -ankle.position.y;
    const dist = clamp(Math.hypot(h, dz, dx), 1.23, thigh + shin);
    const bend = Math.acos(clamp((dist * dist - thigh ** 2 - shin ** 2) / (2 * thigh * shin), -1, 1));
    const fold =
      rig.pt || rig.impulse ? Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend)) : bend * 0.514;
    const ax = -Math.atan2(dz, h) - fold - hip.rotation.x,
      az = Math.atan2(dx, h) - hip.rotation.z;
    // Tuck one knee and extend the trailing leg. Reverse the tuck when side-stepping.
    const tuck = sat(0.5 - 0.44 * s + 0.42 * s * bank);
    const hover =
      lerp(0.38, -0.81, tuck) +
      0.22 * stagger -
      0.24 * drive +
      0.11 * Math.sin(t * 5 + s * 1.4) * air +
      surge * (0.32 + 0.25 * rush) -
      load * 0.14;
    const raised = 0.32 + 1.03 * tuck + 0.13 * Math.sin(t * 5 + s) + load * 0.12;
    const free = sat(Math.max(air, dash * 0.9));
    const legX = lerp(
      ax,
      hover - 0.48 * tech + s * 0.21 * lateral + launch * (0.32 - 0.75 * tuck) + s * 0.21 * shot.brace,
      free
    );
    leg.rotation.set(legX, s * 0.071 - twist * 0.22, lerp(az, s * 0.265 + bank * 0.45, free), 'ZXY');
    knee.rotation.set(
      lerp(bend, raised + 0.49 * tech + 0.12 * dash + 0.29 * launch * tuck + s * 0.21 * drive, free),
      0,
      0
    );
    ankle.rotation.set(
      lerp(-ax - bend - hip.rotation.x, -0.254, free) + lift * 0.21 * groundMove,
      s * (displayNu ? 0.351 : parked ? 0.553 : 0.076),
      -leg.rotation.z - hip.rotation.z,
      'YXZ'
    );
    curves?.lower(s, leg, knee, ankle, showcase);
    carry.mix(leg);
    carry.mix(knee);
    carry.mix(ankle);
    plantFoot(rig, a, limb, sat(planted), dt);
    if (contact) {
      contact.visible = showcase;
      if (showcase) {
        rig.root.worldToLocal(ankle.getWorldPosition(contact.position));
        contact.position.y = 0.025;
        contact.position.z += 0.177;
      }
    }
  }
}
