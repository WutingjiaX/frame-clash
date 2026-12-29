import { loadCut } from './cutPlanes.js';
import { broken, LEGS } from '../wear.js';
import { lerp, smoothstep } from '../common.js';

// The torso establishes the common frame for foot placement and wrist IK.
export function poseTorso(sample) {
  const { rig, a, t, dt, showcase, nu, displayNu, ease, carry } = sample;
  const { raw, aim, setShoulder, shock, recoil, shot, support, braced, reach } = sample.weapons;
  const { impact, phaseHit, back, catchWeight, buckle, lateral, torque, recoilCut, tech, techRoll, block, stagger } =
    sample.hit;
  const {
    physics,
    glide,
    air,
    rush,
    bank,
    surge,
    load,
    leadLeg,
    stride,
    inertia,
    dash,
    brake,
    pivot,
    pitch,
    crouch,
    intoTurn,
    groundMove,
    readyWeight,
    idle
  } = sample.motion;
  const { attacking, u, phase, side, swing, arc, wind, drive, wide, settle, lunge, handed, follow, finish, dive } =
    sample.swing;
  const lean =
    0.12 * setShoulder +
    0.57 * reach +
    0.14 * braced +
    (nu ? -0.023 : 0.075) +
    idle * 0.46 +
    surge * (0.3 + rush * 0.28) +
    0.29 * (surge - inertia) +
    0.21 * glide * Math.abs(bank) +
    0.13 * load -
    stagger * 0.14 -
    block * 0.08 +
    0.31 * drive +
    0.19 * settle -
    0.12 * wind +
    0.33 * lunge +
    0.136 * readyWeight -
    0.39 * back +
    0.53 * buckle +
    0.29 * crouch -
    recoil;
  const yawGoal = displayNu
    ? 0
    : 0.127 * groundMove * Math.sin(stride) +
      swing * arc * (rig.motion ? 0.54 : 1.06) * wide -
      (showcase ? 0.21 : 0.12) * (0.75 + aim) +
      0.33 * torque +
      recoil * (a.gunSide || -1);
  const twist = ease(
    'twist',
    yawGoal -
      0.45 * bank * (1 - swing) * (1 - aim * 0.68) +
      0.22 * leadLeg * glide -
      0.23 * readyWeight +
      0.16 * pivot,
    attacking ? 72 : 33
  );
  const hip = rig.hip,
    body = rig.body;
  const stance = rig.custom ? 0 : rig.layout.stance * (1 - air * 0.84) * (1 - swing * 0.96);

  // Unload the damaged strut during its support phase, before solving feet.
  const sag =
    !attacking && !a.down && !showcase && broken(a, LEGS)
      ? groundMove * Math.max(0, a.partSide * Math.sin(stride))
      : 0;
  hip.position.set(
    -0.54 * reach - 0.37 * bank - 0.39 * lateral - 0.081 * sag * (a.partSide || 1),
    rig.baseH +
      idle -
      0.065 -
      stance -
      0.13 * groundMove -
      0.085 * Math.cos(stride * 2) * groundMove -
      0.126 * sag -
      0.145 * setShoulder -
      1.12 * reach -
      0.126 * braced -
      0.67 * crouch -
      0.04 * air -
      0.43 * dash -
      0.25 * block -
      0.22 * swing -
      0.25 * wind -
      0.38 * brake -
      0.16 * shock -
      0.69 * buckle -
      0.31 * catchWeight -
      0.36 * glide -
      0.12 * load -
      0.28 * readyWeight -
      0.48 * lunge,
    0.36 * drive - 0.28 * wind - 0.45 * back - recoil + 0.22 * surge + 0.58 * lunge
  );
  hip.rotation.set(
    0.075 * surge + 0.14 * dash * surge - 0.135 * back,
    twist * 0.33 - 0.31 * bank - 0.16 * pivot,
    intoTurn * 0.45 + lateral * 0.15 + 0.063 * pivot + 0.72 * techRoll - 0.049 * sag * (a.partSide || 1),
    'YXZ'
  );
  body.rotation.set(
    lean + stance * 0.297 - pitch * 0.41 * aim + 0.34 * tech,
    twist * 0.67 + 0.14 * bank,
    intoTurn * 0.69 +
      idle +
      swing * side * 0.145 * arc +
      0.36 * lateral -
      (recoilCut ? 0.24 : 0.11) * torque +
      0.12 * handed * follow,
    'YXZ'
  );
  rig.head.rotation.set(
    -pitch * 0.67 - lean * 0.59 + idle * 0.5 + (showcase ? -0.074 : 0.003) - back * 0.22 + buckle * 0.39,
    -twist * 0.9 - 0.078 * setShoulder + 0.19 * bank + (displayNu ? 0 : showcase ? 0.255 : 0),
    -idle + lateral * 0.2 - intoTurn * 0.55 + 0.17 * catchWeight * (impact?.side || 0),
    'YXZ'
  );
  const curves = rig.studio || rig.motion;
  curves?.sample(a, t, dt, showcase, { attacking, phase, impact, phaseHit, dash, block, swing, brake, aim });
  if (physics) {
    const v = physics.tilt,
      gain = (1 - 0.78 * swing) * (1 - 0.83 * braced);
    const load = physics.compression;
    hip.position.y -= load;
    hip.rotation.x += 0.27 * gain * v.x;
    hip.rotation.z += 0.36 * gain * v.z;
    body.rotation.x += 0.73 * gain * v.x + 0.29 * load;
    body.rotation.z += 0.64 * gain * v.z;
    // The pelvis follows the thrust vector before the shoulder line.
    const transfer = ease('weightShift', v.z, 12) * gain;
    hip.position.x += transfer * 0.86;
    hip.rotation.y += transfer * 0.79;
    body.rotation.y += gain * v.y - transfer * (0.48 + aim * 0.62);
    body.rotation.z -= transfer * 0.52 * aim;
    rig.head.rotation.x -= gain * v.x * 0.56;
    rig.head.rotation.z -= gain * v.z * 0.53;
    rig.head.rotation.y -= gain * v.y * 0.72;
  }
  const folded = rig.viewfinder
    ? ease(
        'folded',
        showcase ||
          (!raw && !a.down && !a.stun && !a.loop && !a.aim && !a.guard && !a.dash && !a.airborne && !(a.speed > 1))
          ? 1
          : 0,
        16
      )
    : 0;
  if (folded) {
    rig.head.rotation.x -= 0.13 * folded;
    rig.head.rotation.y -= 0.2 * folded;
  }
  // Put the acceleration into the hips first. The shoulders and the
  // off hand can counterbalance independently of the aiming wrist.
  const launch =
    showcase || support || a.down || swing > 0.01 || attacking || raw?.over
      ? 0
      : rush * (1 - block) * (1 - 0.8 * aim);
  const stop = showcase || a.down || attacking || support ? 0 : brake * (1 - swing);
  const coil = attacking && !raw.over ? wind * smoothstep(u, 0, 0.1) * (1 - smoothstep(phase, -0.285, -0.2)) : 0;
  // Leave the centre rail a plunging firing lane through the follow-through.
  const dorsal = a.rack?.cells?.[2];
  const overhead = dorsal?.phase === 'wind' && dorsal.aim && 'ABCDF'.includes(dorsal.id);
  if (!attacking || rig.laneCut !== a.attackNum) rig.clearLane = false;
  rig.laneCut = a.attackNum;
  if (attacking && overhead) rig.clearLane = true;
  // At knife range the next aim point can land inside the advancing
  // shoulder. Shift weight onto the rear foot before the dorsal shot.
  const space = overhead && attacking
    ? 1 - smoothstep(Math.hypot(a.p.x - dorsal.aim.x, a.p.z - dorsal.aim.z), 4.8, 7.8)
    : 0;
  const tuck = ease('railClearance', space, space ? 32 : 13);
  hip.rotation.x -= tuck * 0.29;
  hip.position.z -= tuck * 0.78;
  const cutFollow = rig.clearLane
    ? follow * smoothstep(phase, 0.205, 0.34)
    : smoothstep(phase, 0.201, 0.32) * (1 - 0.62 * smoothstep(u, 0.76, 1));
  const trail = attacking && !raw.over ? cutFollow : 0.38 * finish;
  const hitDrive = showcase || a.down ? 0 : catchWeight;
  if (dive) {
    body.rotation.x += 0.56 * settle - 0.38 * wind;
    hip.position.y -= 0.36 * settle;
    rig.head.rotation.x += 0.29 * wind;
  }
  hip.position.y -= 0.47 * coil + shot.sink + 0.34 * launch + 0.39 * stop + 0.34 * trail + 0.31 * hitDrive;
  hip.position.z -= 0.63 * coil + 0.39 * shot.pull + 0.21 * shot.brace + 0.31 * stop - 0.47 * trail;
  hip.position.x += 0.11 * shot.turn - 0.16 * bank * launch + 0.16 * side * trail;
  hip.rotation.y += 0.26 * shot.turn - 0.27 * bank * launch;
  body.rotation.x += 0.32 * surge * launch - 0.25 * stop - 0.32 * back - 0.12 * hitDrive - shot.rock + 0.23 * trail;
  body.rotation.y += 0.74 * shot.turn + 0.32 * torque + 0.52 * handed * trail;
  body.rotation.z += 0.37 * shot.turn + 0.27 * lateral + 0.21 * handed * trail;
  rig.head.rotation.x += 0.72 * shot.rock - 0.21 * surge * launch + 0.14 * stop - 0.15 * trail;
  rig.head.rotation.y -= 0.88 * shot.turn + 0.43 * handed * trail;
  rig.head.rotation.z -= 0.29 * shot.turn;
  loadCut(rig, sample.swing);
  if (attacking && raw.knife) {
    // Step into the cut with the hips, turn the shoulder through it,
    // then load the other leg. The stab finishes with the deepest lunge.
    const push = 1 - smoothstep(Math.abs(phase), 0.025, 0.28);
    const pivot = (raw.step % 2 ? -1 : 1) * (smoothstep(phase, -0.23, 0.21) - 0.5);
    const stab = raw.step === 3;
    hip.position.z += push * (stab ? 1.26 : 0.79);
    hip.position.y -= push * (stab ? 0.63 : 0.42);
    hip.position.x += 0.61 * pivot * push;
    body.rotation.y = lerp(body.rotation.y, (stab ? 0.68 : 0.44) + pivot * 1.41, push);
    body.rotation.x += push * (stab ? 0.36 : 0.19);
    body.rotation.z += pivot * push * 0.74;
    rig.head.rotation.y -= push * 0.47;
  }
  if (a.bladeBind || a.beamBind) {
    const lock = a.bladeBind || a.beamBind;
    const drive = a.bladeBind ? lock.duration - a.hitStop : t - lock.start;
    const shove = Math.sin(Math.min(1, Math.max(0, drive) * 10) * Math.PI);
    const strain = lock.heavy ? 0.16 : 0.089;
    hip.position.z -= 0.19 * shove;
    hip.position.y -= strain * (1 + 0.19 * Math.sin(49 * t));
    body.rotation.x += strain - 0.21 * shove + 0.026 * Math.sin(t * 61);
    body.rotation.z += 0.035 * Math.sin(t * 47);
    rig.head.rotation.x -= strain * 0.66;
  }
  carry.mix(hip);
  carry.mix(body);
  carry.mix(rig.head);
  rig.motion?.seatHelmet();
  return { hip, body, stance, curves, launch, twist, lean, stop, hitDrive, folded };
}
