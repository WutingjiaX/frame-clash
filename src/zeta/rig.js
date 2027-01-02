import { T, V, group, sides, sat, damp, smoothstep as ease, lerp } from '../common.js';
import { mountBranch } from '../foundry.js';
import { hullMaterial } from '../render/armor.js';
import { installCradle, poseRecovery, settleRecovery } from '../recoveryMotion.js';
import { contactPhase } from '../melee.js';
import { edge, launcher, rifle, shield, vanes } from './armory.js';
import { prism } from './combat.js';

const cableMat = new T.MeshBasicMaterial({ color: 0xc9dfea });
const cableGeo = new T.CylinderGeometry(0.032, 0.032, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const rim = new T.ShaderMaterial({
  side: T.BackSide,
  blending: T.AdditiveBlending,
  transparent: true,
  depthWrite: false,
  vertexShader: `varying float facing;
    void main(){
      vec3 n=normalize(normalMatrix*normal);
      vec4 p=modelViewMatrix*vec4(position,1.);
      facing=abs(dot(n,normalize(p.xyz)));
      gl_Position=projectionMatrix*vec4(p.xyz+n*.087,1.);
    }`,
  fragmentShader: `varying float facing;
    void main(){gl_FragColor=vec4(1.,.19,.49,.24+.53*pow(1.-facing,2.));}`
});
const local = (node, point) => node.worldToLocal(point.clone());
const hot = V(),
  axis = V(),
  bend = V();
// Solve in the chest's space so a rolled torso never separates hands from handles.
function grasp({ arm, elbow, wrist, s, upper, lower }, point) {
  axis.copy(point).sub(arm.position);
  const d = Math.max(0.55, Math.min(upper + lower - 0.001, axis.length()));
  axis.normalize();
  const x = (upper * upper - lower * lower + d * d) / (2 * d);
  bend.set(s * 0.54, -1, -0.22);
  bend
    .addScaledVector(axis, -axis.dot(bend))
    .normalize()
    .multiplyScalar(Math.sqrt(Math.max(0, upper * upper - x * x)))
    .addScaledVector(axis, x);
  arm.quaternion.setFromUnitVectors(hot.copy(elbow.position).normalize(), bend.normalize());
  bend.multiplyScalar(-upper).addScaledVector(axis, d).applyQuaternion(arm.quaternion.clone().invert());
  elbow.quaternion.setFromUnitVectors(hot.copy(wrist.position).normalize(), bend.normalize());
  wrist.quaternion.copy(arm.quaternion).multiply(elbow.quaternion).invert();
}
export class ZetaRig {
  constructor(parent, id, team) {
    this.id = id;
    this.team = team;
    this.root = group(parent);
    this.mat = hullMaterial(0.88);
    this.plateMaterial = this.mat;
    this.bones = [];
    this.legs = [];
    this.arms = [];
    this.nozzles = [];
    this.sockets = {};
    const deck = (this.deck = group(this.root));
    const ms = (this.ms = mountBranch(deck, 'zeta', 'MS', this.mat));
    const wr = (this.wr = mountBranch(deck, 'zeta', 'WR', this.mat));
    this.shell = [];
    for (const obj of [...ms.children, ...wr.children]) {
      const outline = new T.Mesh(obj.geometry, rim);
      outline.visible = false;
      obj.add(outline);
      this.shell.push(outline);
    }
    // The two display stands in the GLB have different origins.
    wr.position.set(0, 4.9, 0);
    this.nose = wr.getObjectByName('Nose');
    this.fin = wr.getObjectByName('DorsalFin');
    this.foils = sides.map((s) => {
      const panel = wr.getObjectByName(s < 0 ? 'Airfoil.R' : 'Airfoil.L');
      return { s, panel, q: panel.quaternion.clone() };
    });
    const pivot = (parent, name, x, y, z) => {
      const p = group(ms, x, y, z);
      p.name = name + ' hinge';
      p.attach(ms.getObjectByName(name));
      parent.attach(p);
      this.bones.push(p);
      return p;
    };
    const hip = (this.hip = pivot(ms, 'Hip', 0, 5.98, 0));
    const chest = (this.body = pivot(hip, 'Cockpit', 0, 6.91, 0));
    const head = (this.head = pivot(chest, 'Head', 0, 8.83, 0.17));
    chest.attach(ms.getObjectByName('Neck'));
    chest.attach(ms.getObjectByName('Stabilizer'));
    this.baseH = hip.position.y;
    this.reactor = group(chest, 0, 1, 1.04);
    this.eye = group(head, 0, 0.44, 0.57);
    for (const s of sides) {
      const side = s > 0 ? 'L' : 'R',
        key = '.' + side;
      const arm = pivot(chest, 'Bicep' + key, s * 1.58, 8.13, 0),
        elbow = pivot(arm, 'Forearm' + key, s * 1.88, 7.13, 0),
        wrist = pivot(elbow, 'Fist' + key, s * 2.06, 5.59, 0.16),
        pauldron = pivot(chest, 'Pauldron' + key, s * 1.58, 8.13, 0),
        wing = pivot(chest, 'Binder' + key, s * 0.86, 8.04, -1.32);
      this.arms.push({
        s,
        arm,
        elbow,
        wrist,
        pauldron,
        wing,
        upper: elbow.position.length(),
        lower: wrist.position.length()
      });
      const leg = pivot(hip, 'Thigh' + key, s * 0.86, 6.03, 0),
        knee = pivot(leg, 'Shin' + key, s * 1.19, 4.47, 0),
        ankle = pivot(knee, 'Foot' + key, s * 2.09, 0.76, 0.02);
      this.legs.push({ s, leg, knee, ankle });
      this.nozzles.push({ s, thrust: group(deck, s * 0.7, 6, -1.79) });
      this.sockets['head' + side] = group(head, s * 0.44, 0.48, 0.52);
      this.sockets['arm' + side] = group(elbow, s * 0.18, -1.23, 0.5);
      this.sockets['wing' + side] = group(wr, s * 2.29, -0.2, 2.26);
    }
    const grip = this.arms[0].wrist;
    this.shield = shield(this.arms[1].elbow);
    this.gun = rifle(grip);
    this.gun.position.y = -0.04;
    const front = (this.sockets.rifle = group(this.gun, 0, 0.41, 4.85));
    this.guns = [{ s: -1, gun: this.gun, front, muzzle: front }];
    this.dorsal = rifle(wr);
    this.dorsal.position.set(0, 0.48, 0.48);
    this.sockets.dorsal = group(this.dorsal, 0, 0.41, 4.85);
    this.mega = launcher(deck);
    this.vanes = vanes(this.mega);
    this.sockets.mega = group(this.mega, 0, 0.39, 7.79);
    this.saber = edge(grip, 6.64, true);
    this.pike = edge(front, 7.9);
    this.blades = [this.saber, this.pike];
    this.thrower = edge(this.root, 4.3, true);
    this.line = new T.Mesh(cableGeo, cableMat);
    this.root.add(this.line);
    deck.scale.setScalar(0.77);
    installCradle(this, deck);
    this.pose({}, 0, 0, true);
  }
  socketWorld(key, out) {
    return this.sockets[key]?.getWorldPosition(out);
  }
  pose(a, t, dt, park = false) {
    const h = a.act || {},
      z = h.z,
      u = h.len ? sat(h.t / h.len) : 0,
      slash = h.kind === 'slash',
      phase = slash ? u - contactPhase(h) : 0,
      beam = z === 'mega',
      giant = z === 'breaker',
      dive = z === 'dive',
      bayonet = z === 'bayonet',
      strike = slash || dive || giant,
      throwing = z === 'confuse',
      flight = !!a.wr;
    this.mat.userData.flash.value = (a.flash || 0) * 0.72;
    for (const mesh of this.shell) mesh.visible = !!a.awake;
    const morph =
      z === 'fold'
        ? h.wr
          ? 1 - u
          : u
        : dive
          ? flight
            ? 1 - ease(h.t, 0.12, 0.72) * 0.43
            : 0.46 * (1 - ease(h.t - (h.contactTime ?? 0.64), 0, 0.15))
          : +flight;
    const tuck = ease(morph, 0.02, 0.56),
      flying = morph > 0.5,
      deploy = ease(morph, 0.5, 1);
    this.ms.visible = !flying;
    this.wr.visible = flying;
    this.dorsal.position.z = lerp(-0.65, 0.48, deploy);
    this.nose.position.z = lerp(-2.33, 0, deploy);
    this.fin.rotation.x = lerp(2.88, 2.046, deploy);
    this.ms.rotation.x = tuck * 1.32;
    this.ms.position.set(
      0,
      5.4 * (1 - Math.cos(this.ms.rotation.x)) + 0.5 * tuck,
      -5.4 * Math.sin(this.ms.rotation.x)
    );
    this.bank = park ? 0 : damp(this.bank || 0, a.strafe || 0, 8, dt);
    const pitch = a.pitch || 0,
      run = sat((a.speed || 0) / 30),
      recoil = a.recoil || 0;
    this.wr.rotation.set(
      -pitch * 0.83 - 0.37 * (1 - deploy),
      0,
      this.bank * 0.54 + (z === 'ram' ? ease(h.t, 0.2, 0.94) * 6.283 : 0),
      'YXZ'
    );
    for (const { panel, q, s } of this.foils) {
      panel.quaternion.copy(q);
      panel.rotateY(s * 0.97 * (1 - deploy));
    }
    for (const { s, thrust } of this.nozzles)
      thrust.position.set(s * (flying ? 1.7 : 0.71), flying ? 5 : 6, flying ? -3.89 : -1.8);
    this.head.rotation.set(-pitch * 0.56 + 0.54 * tuck, -this.bank * 0.24, 0);
    const pressure = giant ? ease(h.t, 0.05, 0.72) - ease(h.t, 1.01, 1.23) : 0,
      slam = giant ? ease(h.t, 1.02, 1.22) * (1 - ease(h.t, 1.43, 1.91)) : 0;
    const weight = slash
      ? Math.sin(Math.PI * u)
      : giant
        ? pressure + slam
        : bayonet || dive
          ? Math.sin(Math.PI * u)
          : 0;
    const turn = slash ? (h.step % 2 ? 1 : -1) * Math.sin(phase * 6.1) * weight : 0;
    this.hip.position.y = this.baseH - 0.32 * weight + 0.027 * Math.sin(t * 2.7);
    this.hip.rotation.set(0, turn * 0.39, this.bank * 0.08);
    this.body.rotation.set(
      0.2 * run - 0.26 * pressure + 0.55 * slam - 0.095 * recoil + 0.2 * weight,
      turn * 0.56,
      -0.12 * turn
    );
    for (const { leg, knee, ankle, s } of this.legs) {
      const step = run * Math.sin(t * 12) * s;
      const lead = weight * (s < 0 ? 1 : -0.6);
      leg.rotation.set(-0.18 * run - 0.43 * step - 0.46 * lead - 1.16 * tuck, s * 0.11 * weight, 0);
      knee.rotation.x = 0.32 * run + 0.51 * Math.max(0, step) + 0.42 * weight + 1.52 * tuck;
      ankle.rotation.x = -0.2 * run - 0.23 * weight + 0.25 * step;
    }
    const lift = beam ? ease(h.t, 0, 0.45) * (1 - ease(u, 0.91, 1)) : 0;
    const aim = bayonet
      ? ease(u, 0, 0.18) * (1 - ease(u, 0.69, 1))
      : throwing
        ? ease(h.t, 0.28, 0.53) * (1 - ease(u, 0.79, 1))
        : sat((a.aim || 0) * 3.3);
    for (const link of this.arms) {
      const { arm, elbow, wrist, wing, s, pauldron } = link;
      const R = s < 0,
        hold = R ? aim : 0;
      const fire = z === 'grenades' || (!R && z === 'wire') ? ease(u, 0, 0.23) * (1 - ease(u, 0.81, 1)) : 0;
      wing.rotation.z = s * (0.46 * tuck + 0.047 * run);
      pauldron.rotation.z = s * (0.13 * weight + 0.2 * tuck + 0.1 * lift);
      arm.rotation.set(-0.17 - 0.94 * hold - 0.83 * fire + 0.6 * tuck, 0, s * (0.06 + 0.18 * tuck));
      elbow.rotation.set(-0.18 - 0.22 * hold - 0.51 * fire - 0.45 * tuck, 0, 0);
      wrist.rotation.set(0, 0, 0);
      if (beam || giant || (strike && R) || (slash && h.step === 2 && !R) || (a.guard && !R) || (throwing && !R)) {
        const point = V(s * 1.85, -1.26, 0.47);
        if (beam) point.lerp(V(s * 0.94, 0.37 - recoil * 0.08, 1.96 - recoil * 0.19), lift);
        else if (giant) point.set(s * 0.34, 1.15 + 2.15 * pressure - 0.89 * slam, 1.74 - 1.34 * pressure);
        else if (a.guard || !R) point.set(0.36, 1.13, 2.12);
        else if (dive) point.set(-0.6, 0.97, 2.1);
        else {
          const sweep = (h.step === 1 ? 1 : -1) * Math.sin(phase * 5.6);
          point.set(
            h.step === 2 ? -2 : -1 + sweep * 1.76,
            h.step === 3 ? 0.89 + 1.58 * sweep : 1.06 - 0.61 * sweep,
            h.step === 2 ? 0.3 : 2.38 - 1.42 * Math.abs(sweep)
          );
        }
        grasp(link, point);
      }
    }
    this.shield.rotation.x = 1.57 - (a.guard ? 0.7 : 0);
    // Counter-rotate the elbow: the long barrel follows the sight instead of
    // inheriting the wrist's rotation for a vertical saber grip.
    const rightHand = this.arms[0];
    if (!strike && !beam) {
      const level = this.hip.quaternion
        .clone()
        .multiply(this.body.quaternion)
        .multiply(rightHand.arm.quaternion)
        .multiply(rightHand.elbow.quaternion)
        .invert();
      rightHand.wrist.quaternion.slerp(level, aim);
    }
    this.gun.visible = !strike && !beam;
    this.gun.rotation.x = 1.14 * (1 - aim) - pitch * aim - 0.046 * recoil;
    this.saber.node.visible = strike;
    const sweep = slash ? (h.step === 1 ? 1 : -1) * Math.sin(phase * 5.3) : 0;
    this.saber.node.rotation.set(
      giant
        ? -1.38 * pressure + 0.39 * slam
        : slash && h.step === 3
          ? -sweep * 1.55
          : dive
            ? 0.8 - u * 1.38
            : 0.14 + sweep * 0.42,
      giant ? 0 : 1.44 * sweep + 0.2,
      0
    );
    this.saber.base.scale.set(
      giant ? 3.1 : 1,
      giant ? 3.1 : 1,
      giant ? 1 + 3.7 * ease(h.t, 0.21, 0.92) * (1 - ease(h.t, 1.43, 1.83)) : a.awake ? 1.25 : 1
    );
    this.pike.node.visible = bayonet;
    this.pike.node.scale.z = aim;
    if (giant) {
      this.saber.node.position.set(0.34, -0.04, 0.05);
      this.saber.node.rotation.x -= this.body.rotation.x;
    } else this.saber.node.position.setScalar(0);
    this.mega.visible = beam;
    if (beam) {
      const m = this.mega;
      for (const { hinge, s } of this.vanes) hinge.rotation.y = s * Math.PI * (1 - (flying ? 0 : 0.5 * lift));
      if (flying) {
        m.position.set(0, -1.69, 0.84);
        m.position.applyQuaternion(this.wr.quaternion).add(this.wr.position);
        m.quaternion.copy(this.wr.quaternion);
      } else {
        m.position.set(0, 7.28 - 0.08 * recoil, 1.96 - 0.19 * recoil);
        m.rotation.set(-pitch * lift + 0.58 * (1 - lift), 0, 0);
      }
      m.scale.setScalar(0.02 + 0.98 * ease(u, 0, 0.12) * (1 - ease(u, 0.93, 1)));
    }
    this.thrower.node.visible = throwing && h.t > 0.08 && h.t < 0.65;
    if (this.thrower.node.visible) {
      this.thrower.node.position.copy(local(this.root, prism(a, h))).multiplyScalar(ease(h.t, 0.07, 0.38));
      this.thrower.node.position.y = 5;
      this.thrower.node.rotation.set(1.57, h.t * 32, 0, 'ZXY');
    }
    this.line.visible = z === 'wire' && h.t < 0.48;
    if (this.line.visible) {
      this.line.position.copy(this.root.worldToLocal(this.sockets.armL.getWorldPosition(V())));
      const end = local(this.root, h.target.p)
        .add(V(0, 4, 0))
        .sub(this.line.position);
      this.line.scale.z = Math.min(62, end.length()) * ease(h.t, 0.04, 0.15) * (1 - ease(h.t, 0.39, 0.48));
      this.line.quaternion.setFromUnitVectors(V(0, 0, 1), end.normalize());
    }
    poseRecovery(this, a);
    settleRecovery(this, a);
  }
  destroy() {
    this.mat.dispose();
    this.root.removeFromParent();
  }
}
