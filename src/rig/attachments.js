import { poseImpulse } from '../impulseRig.js';
import * as freedom from '../freedomRig.js';
import { broken, DRIVE } from '../wear.js';
import * as pt from '../thirtyRig.js';
import { poseBazooka } from '../bazooka.js';
import { poseSupport } from '../supportRig.js';
import { poseArray } from '../halo.js';
import { forward, right } from '../simulation/rules.js';
import { poseRecovery, settleRecovery } from '../recoveryMotion.js';
import { T, V, PI, units, sat, smoothstep } from '../common.js';

const q1 = new T.Quaternion();
// Apply the final hardpoint poses after both wrists, then settle recovery.
export function driveEquipment(sample, spine) {
  const { rig, a, t, dt } = sample;
  const { raw, special, shot } = sample.weapons;
  const { impact, tech } = sample.hit;
  const { physics, speed, skate, air, bank, surge, load, dash } = sample.motion;
  const { wind } = sample.swing;
  const { hip, body } = spine;
  for (const gun of rig.guns) {
    const amount = a.gunSide === gun.s || special ? a.recoil || 0 : 0;
    const heat = gun.s === shot.side ? shot.brace * (1 - smoothstep(shot.age, 0.1, 0.36)) : 0;
    gun.flash.material.opacity = special ? 0.64 + Math.sin(t * 44) * 0.29 : sat(amount * 1.65 - 0.4 + 0.86 * heat);
    gun.flash.scale.setScalar(1.24 + 2.25 * amount + 0.84 * heat);
  }
  if (rig.arcHalo) {
    const charge = raw?.kind === 'unibeam' ? sat(raw.t / 0.45) : 0;
    rig.arcHalo.scale.setScalar(0.46 + charge * 2.7);
    rig.arcHalo.material.opacity = 0.15 + charge * 0.7;
  }
  poseRecovery(rig, a);
  const thrust = physics?.thrust,
    output = thrust ? sat(thrust.length() / 430) : 0;
  const reverse = thrust ? sat(-thrust.dot(forward(a.yaw)) / 300) : 0;
  const demand = a.down
    ? rig.jetPulse
    : tech > 0
      ? 0.72 + tech
      : a.retreat && a.forward < -0.1
        ? 0.17
        : (a.overdrive ? 0.61 : 0) +
          dash * (1.09 + 0.48 * sat((a.dash || 0) / units[rig.id].dashTime)) +
          air * 0.3 +
          speed * 0.16 +
          skate * 0.39 +
          (a.rising ? 0.37 : 0) +
          wind * 0.22;
  const jetStrength = Math.max(demand, output * 0.89) * (1 - 0.89 * reverse);
  const axis = output
    ? V(-thrust.dot(right(a.yaw)), -thrust.y, Math.min(-108, -thrust.dot(forward(a.yaw)))).normalize()
    : null;
  for (const { jet, thrust, exhaust, halo, s, phase } of rig.nozzles) {
    jet.rotation.x = -0.28 - air * 0.329 + dash * 0.29;
    // Gimbal the plumes opposite the travel vector rather than following a twisting torso.
    const jetAxis = V(bank * 0.94 + s * 0.12, -0.42 - load * 0.85 + dash * 0.24, -1 - 0.59 * surge).normalize();
    q1.copy(hip.quaternion).multiply(body.quaternion).multiply(jet.quaternion).invert();
    if (axis) jetAxis.lerp(axis, 0.8 * output).normalize();
    if (tech) jetAxis.set(-a.ddir.dot(right(a.yaw)), -0.64, -a.ddir.dot(forward(a.yaw))).normalize();
    jetAxis.applyQuaternion(q1);
    thrust.quaternion.setFromUnitVectors(V(0, 0, -1), jetAxis);
    phase.value = t * 39.3 + s;
    exhaust.visible = jetStrength > 0.04;
    exhaust.scale.set(
      0.736 + jetStrength * 0.39,
      jetStrength * (0.99 + 0.145 * Math.sin(t * 67 + s)) + 0.069,
      0.736 + jetStrength * 0.39
    );
    halo.material.opacity = 0.18 + 0.31 * jetStrength;
    halo.scale.setScalar(0.86 + 1.35 * jetStrength);
    if (s < 0 && broken(a, DRIVE)) {
      const thrustLoss = 0.11 + 0.56 * (0.5 + 0.5 * Math.sin(37 * t)) ** 4;
      exhaust.scale.y *= thrustLoss;
      halo.material.opacity *= thrustLoss;
    }
    if (rig.reactor) {
      jet.rotation.set(-PI / 2 + 0.28 * dash, 0, 0);
      thrust.quaternion.identity();
      halo.visible = exhaust.visible;
      exhaust.scale.multiplyScalar(0.65);
      halo.scale.multiplyScalar(0.54);
    }
  }
  rig.mat.userData.flash.value = (a.flash || 0) ** 2 * (impact?.cut ? 0.275 : 0.5);
  if (rig.launcher) poseSupport(rig, a);
  if (rig.satellites) poseArray(rig, a, t, dt);
  if (rig.rocketMount) poseBazooka(rig, a);
  if (rig.impulse) poseImpulse(rig, a, dt);
  if (rig.sf) freedom.pose(rig, a, t, dt);
  if (rig.pt) pt.pose(rig, a, t, dt);
  if (rig.custom) rig.custom.animate(rig, a, t, dt);
  settleRecovery(rig, a);
}
