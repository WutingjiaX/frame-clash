import { cutPlane } from './cutPlanes.js';
import { RAPTOR, SIEGE } from '../content/roster.js';
import { shotMotion } from '../shotMotion.js';
import { launcherAge } from '../shoulderLauncher.js';
import { landAt, mount, release } from '../support.js';
import { contactPhase } from '../melee.js';
import { forward, right } from '../simulation/rules.js';
import { swingProgress } from '../swingMotion.js';
import { PI, units, sat, clamp, damp, smoothstep } from '../common.js';

// Sample smoothed movement, recovery and attack phases once per actor.
// Motion filters belong to the rig. The sample is discarded after this pose.
export function samplePose(rig, a, t, dt, showcase) {
  const raw = a.act,
    attacking = raw?.kind === 'slash' || raw?.kind === 'thrust',
    special = raw?.kind === 'cannon' || raw?.kind === 'ult';
  const u = raw ? swingProgress(raw) : 0;
  const carry = rig.carry;
  carry.begin(a, attacking ? raw : null, dt);
  const support = raw?.support,
    seat = support ? 1 - release(raw.t) : 0;
  const braced = support ? seat * smoothstep(raw.t, 0.19, landAt) : 0;
  const reach = support ? braced * (1 - mount(raw.t)) : 0;

  const hit = a.stun > 0 ? 1 : 0;
  const tech = a.tech > 0 ? Math.sin((PI * a.tech) / a.techDuration) : 0;
  const techRoll = tech * (a.techSide || 1);
  const impact = a.reaction > 0 ? a.impact : null;
  // First the chassis absorbs the blow, then the torso and head spring back.
  const phaseHit = impact ? 1 - a.reaction / impact.duration : 0;
  const recoilCut = impact?.cut && !a.down;
  const pulse = impact
    ? impact.power *
      (recoilCut
        ? (0.42 + 0.71 * smoothstep(phaseHit, 0, 0.15)) * Math.exp(-phaseHit * 2.05) * Math.cos(phaseHit * 5.48)
        : (0.31 + Math.min(1, phaseHit * 8)) * Math.exp(-phaseHit * 3.8) * Math.cos(phaseHit * 5.4)) *
      sat(4 * (1 - phaseHit))
    : 0;
  const catchWeight = recoilCut
    ? impact.power * smoothstep(phaseHit, 0.05, 0.32) * (1 - smoothstep(phaseHit, 0.32, 0.96))
    : 0;
  const back = impact ? -impact.dir.dot(forward(a.yaw)) * pulse : 0;
  const lateral = impact ? impact.dir.dot(right(a.yaw)) * pulse : 0;
  const torque = impact ? impact.side * pulse * (recoilCut ? 1.42 : 1) : 0;
  const buckle = (rig.buckle = damp(rig.buckle || 0, a.broken > 0 ? 1 : 0, 12, dt));
  const firedAgo = rig.rocketMount ? launcherAge(a) : 10;
  const braceGoal = raw?.kind === 'bazooka' ? smoothstep(u, 0.02, 0.77) : 1 - smoothstep(firedAgo, 0.03, 0.34);
  const setShoulder = rig.rocketMount ? (rig.shoulder = damp(rig.shoulder || 0, braceGoal, 33, dt)) : 0;
  const shock = smoothstep(firedAgo, 0, 0.058) * (1 - smoothstep(firedAgo, 0.058, 0.304));
  const fixedGun = rig.sf && (raw?.kind === 'calidus' || raw?.kind === 'xiphias');
  const launching = rig.sf && a.wings > 9.5 && !a.aim;
  const shot = shotMotion(
    rig,
    a,
    dt,
    fixedGun ||
      launching ||
      showcase ||
      attacking ||
      support ||
      setShoulder > 0.01 ||
      ['gravity', 'collapse', 'overdriveCut', 'unibeam', 'assemble'].includes(raw?.kind)
  );
  const fire = showcase ? 0.15 : a.aim > 0 || special ? 1 : shot.hold;
  // The shot has already left the simulated muzzle. Don't spend its
  // first few frames firing through the floor at high refresh rates.
  const releasing = shot.age < 0.038;
  if (releasing) rig.firing = Math.max(0.94, rig.firing || 0);
  const recoil = shock * 0.126 + (a.recoil || 0) ** 2 * rig.layout.recoil;
  const physics = !showcase && !a.down && a.motion;
  const landing = a.landing > 0 ? (a.landPower || 1) * Math.sin(PI * (1 - a.landing / 0.205) ** 0.59) : 0;
  const airborne = showcase ? 0 : a.airborne || a.alt > 0.08 ? 1 : 0;
  const boost = showcase
    ? 0
    : a.dash > 0 || raw?.kind === 'orbit' || (attacking && raw.catch && u < contactPhase(raw))
      ? 1
      : a.sprinting
        ? 0.76
        : 0;
  const actual =
    physics && !a.hitStop
      ? Math.hypot(physics.velocity.x - physics.support.x, physics.velocity.z - physics.support.z)
      : a.speed;
  const move = showcase ? 0 : sat((actual || 0) / units[rig.id].speed);
  const pitch = showcase ? 0 : clamp(a.pitch || 0, -1.18, 1.18);
  const roll = clamp(a.strafe || 0, -1, 1),
    fwd = clamp(a.forward || 0, -1, 1);
  const ease = (k, v, d = 14) => (rig[k] = damp(rig[k] ?? 0, v, d, dt));
  const air = ease('air', airborne, 19),
    speed = ease('speed', move, 32),
    dash = ease('burst', boost, boost ? 44 : 21),
    aim = ease('firing', fire, fire ? 62 : 23),
    block = ease('guard', a.guard ? 1 : 0, 33),
    stagger = ease('stagger', hit, 18);
  const fan = ease('deploy', Math.max(special ? 1 : 0, air * 0.46, dash * 0.92, aim * 0.28), 24);
  for (const { side, hinge } of rig.mounts)
    hinge.rotation.set(
      (rig.id === RAPTOR ? -0.12 : rig.id === SIEGE ? 0.127 : 0.179) * fan,
      side * 0.058 * fan,
      -side * (rig.id === RAPTOR ? 0.197 : 0.067) * fan
    );
  if (attacking) rig.lastCut = raw;
  const h = attacking ? raw : rig.lastCut;
  // Unwind the shoulders during the tail without holstering between blows.
  const unwind = attacking ? smoothstep(u, contactPhase(raw) + 0.31, 1) : 0;
  // Finish the arc after input unlock. Yield instantly to a new action.
  const finishing =
    !attacking &&
    h &&
    !h.over &&
    swingProgress(h) > 0.68 &&
    !raw &&
    !showcase &&
    !a.aim &&
    !a.down &&
    !a.dead &&
    !a.stun &&
    !a.guard &&
    !boost &&
    !a.tech;
  rig.finishTime = attacking ? 0 : finishing ? (rig.finishTime ?? 1) + dt : 1;
  const finish = finishing ? 1 - smoothstep(rig.finishTime, 0, h.heavy ? 0.35 : 0.24) : 0;
  const swing = ease(
    'swing',
    attacking ? 1 - unwind * (raw.heavy ? 0.38 : 0.25) : finish * (h?.heavy ? 0.62 : 0.75),
    attacking ? 50 : finish ? 33 : 24
  );
  const dive = h?.style === 'dive',
    flank = h?.style === 'flank';
  const stab =
      (rig.id === SIEGE && !dive && !flank && h?.style !== 'lift') ||
      h?.kind === 'thrust' ||
      h?.style === 'stab' ||
      h?.style === 'counter',
    liftHit = h?.style === 'lift';
  const high =
      dive ||
      (!flank && rig.id !== SIEGE && (h?.heavy || (h?.step === 2 && !h?.target) || (rig.pt && h?.step === 0))),
    side = rig.pt
      ? h?.heavy || h?.step === 1
        ? -1
        : 1
      : (rig.id === RAPTOR || rig.reactor || rig.sf || rig.impulse) && h?.step % 2 === 1
        ? 1
        : -1;
  const handed = h?.step % 2 ? -1 : 1,
    wide = stab ? 0.17 : high ? 0.31 : liftHit ? 0.45 : 1;
  const phase = attacking ? u - contactPhase(raw) : 1;
  // Expose the wind-up, whip through contact and coast past the hit.
  const cut = smoothstep(phase, -0.16, 0.16) * 0.84 + smoothstep(phase, -0.24, 0.36) * 0.16;
  const wind = swing * (1 - smoothstep(phase, -0.19, 0.02)),
    drive = swing * Math.sin(PI * cut);
  const settle = swing * smoothstep(phase, 0.17, 0.48);
  const arc = (cut * 2 - 1) * handed * (flank ? (h.side || 1) * 1.15 : 1);
  const crouch = ease('crouch', physics ? landing * 0.46 : landing, 31);
  const idle = Math.sin(t * 1.82) * 0.026;
  // Legs cycle with travel at low speed and transition into a braced power slide.
  const skate = ease('skate', smoothstep(move, 0.34, 0.9), 26);
  const brake = ease(
    'braking',
    Math.max(sat((a.brake || 0) / 0.17), !attacking && physics ? physics.braking * 0.67 : 0),
    38
  );
  const bank = ease('bank', roll, 31),
    surge = ease('surge', fwd, 32);
  const inertia = ease('inertia', surge, 9),
    drift = ease('drift', bank, 9);
  const glide = skate * (1 - air) * (1 - dash) * (1 - swing);
  const rush = dash * (1 - swing * 0.67),
    turn = clamp(bank - drift, -0.75, 0.75);
  const load = ease('load', sat((a.v?.y || 0) / 28), 23);
  const sweepBack = (skate * 0.41 + rush * 0.55 + air * 0.28) * (1 - block) * (1 - swing);
  const bankScale = rig.id === SIEGE ? 0.76 : rig.id === RAPTOR ? 1.09 : 1;
  const intoTurn = bankScale * (bank * (0.21 + 0.32 * rush) + 0.34 * turn);
  const leadLeg = bank * 0.64 + 0.36 * Math.cos(rig.step * 0.45);
  // Loaded stance between inputs. Keep the torso pointed at the target as the hips turn.
  const ready = showcase ? 0 : (1 - air) * (1 - speed) * (1 - block) * (1 - stagger) * (1 - swing);
  const readyWeight = ready * rig.layout.readyWeight;
  const follow = swing * smoothstep(phase, 0.01, 0.19) * (1 - smoothstep(phase, 0.28, 0.58));
  const plant = (rig.id === RAPTOR ? handed : 1) * swing;
  const lunge = drive * (h?.heavy ? 0.46 : 0.29) + follow * 0.34;
  const pivot = (a.spin || 0) / units[rig.id].turn;
  rig.step += dt * speed * (glide > 0.48 ? 6.9 : 19);
  const stride = rig.step,
    groundMove = speed * (1 - air) * (1 - dash) * (1 - skate * 0.91);
  const nu = rig.nu,
    displayNu = nu && showcase;
  return {
    rig,
    a,
    t,
    dt,
    showcase,
    nu,
    displayNu,
    ease,
    carry,
    weapons: {
      raw,
      special,
      fixedGun,
      aim,
      releasing,
      setShoulder,
      shock,
      recoil,
      shot,
      support,
      seat,
      braced,
      reach
    },
    hit: {
      impact,
      phaseHit,
      pulse,
      back,
      catchWeight,
      buckle,
      lateral,
      torque,
      recoilCut,
      tech,
      techRoll,
      block,
      stagger
    },
    motion: {
      physics,
      glide,
      speed,
      skate,
      air,
      rush,
      bank,
      surge,
      sweepBack,
      load,
      leadLeg,
      stride,
      fwd,
      inertia,
      dash,
      brake,
      pivot,
      pitch,
      crouch,
      intoTurn,
      groundMove,
      readyWeight,
      idle,
      plant
    },
    swing: {
      plane: cutPlane(rig,raw),
      attacking,
      u,
      phase,
      side,
      cut,
      swing,
      stab,
      high,
      arc,
      wind,
      drive,
      wide,
      settle,
      lunge,
      handed,
      liftHit,
      follow,
      finish,
      dive
    }
  };
}
