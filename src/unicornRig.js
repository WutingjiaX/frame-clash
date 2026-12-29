import { T, V, group, sides, sat, smoothstep as ease } from './common.js';
import { hardMaterial } from './geometry.js';
import { installCradle, poseRecovery, settleRecovery } from './recoveryMotion.js';
import { library } from './resources/library.js';
import { shieldOffset } from './unicorn.js';

// Shared hard-surface attachments. The blade and its optical core rotate
// around the grip for a saber or the forearm hinge for a tonfa.
const steel = new T.MeshStandardMaterial({ color: 0x303843, metalness: 0.73, roughness: 0.36 });
const silver = new T.MeshStandardMaterial({ color: 0xabb7cc, metalness: 0.56 });
const plasma = new T.MeshBasicMaterial({
  color: 0xff227b,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  blending: T.AdditiveBlending
});
const core = new T.MeshBasicMaterial({ color: 0xffecf6, toneMapped: false });
const tubeGeo = new T.CylinderGeometry(1, 1, 1, 16);
const railGeo = new T.BoxGeometry();
function tube(p, y, r, len, mat, x = 0, z = 0, box = false) {
  const m = new T.Mesh(box ? railGeo : tubeGeo, mat);
  m.scale.set(r, len, r);
  m.position.set(x, y, z);
  p.add(m);
  return m;
}
function hardware(wrist) {
  const launcher = group(wrist);
  tube(launcher, 1.03, 0.26, 4.79, steel);
  tube(launcher, 0.13, 0.7, 1.79, steel, 0, 0, true);
  for (const y of [-1.23, -0.88, 1.12, 2.85, 3.22]) tube(launcher, y, 0.322, 0.14, silver);
  tube(launcher, 3.36, 0.322, 0.17, steel);
  tube(launcher, 0.75, 0.14, 1.37, silver, 0, 0.39);
  return launcher;
}
function bladeOf(wrist, s) {
  const node = group(wrist);
  tube(node, 0.06, 0.098, 0.78, silver);
  tube(node, 0.37, 0.138, 0.18, steel);
  tube(node, 2.86, 0.089, 4.86, core);
  tube(node, 2.86, 0.167, 4.86, plasma);
  return { s, node, base: group(node, 0, 0.47), tip: group(node, 0, 5.29), edgeColor: 0xff367e };
}
function armor(green) {
  const mat = hardMaterial({ env: 0.86 }),
    compile = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'rx-psychoframe';
  mat.onBeforeCompile = (shader) => {
    compile(shader);
    shader.uniforms.resonance = green;
    shader.fragmentShader =
      'uniform float resonance;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
   if(vFinish.z>0.05 && diffuseColor.r>diffuseColor.g*1.55){
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.015,1.,.45),resonance);
   }`
      );
  };
  return mat;
}

export class UnicornRig {
  constructor(parent, id, team) {
    this.id = id;
    this.team = team;
    this.root = group(parent);
    this.green = { value: 0 };
    this.mat = armor(this.green);
    this.parts = {};
    this.bones = [];
    this.arms = [];
    this.legs = [];
    this.blades = [];
    this.nozzles = [];
    const { nodes, animations } = library('unicorn'),
      p = this.parts;
    for (const [id, n] of nodes) {
      const bone = (p[id] = group());
      bone.name = id;
      if (n.geometry) bone.add(new T.Mesh(n.geometry, this.mat));
      bone.position.copy(n.position);
      bone.quaternion.copy(n.quaternion);
      bone.scale.copy(n.scale);
      this.bones.push(bone);
    }
    for (const [id, n] of nodes) (p[n.parent] || this.root).add(p[id]);
    // Sample the Blender mechanical tracks absolutely, then add pilot
    // motion. Rewinding and holding the same frame must never accumulate.
    const clip = T.AnimationClip.findByName(animations, 'NT-D');
    this.duration = clip.duration;
    this.tracks = clip.tracks.map((track) => {
      const [id, key] = track.name.split('.');
      return [p[id][key], track.createInterpolant()];
    });
    this.hip = p.pelvis;
    this.body = p.chest;
    this.head = p.head;
    this.baseH = p.pelvis.position.y;
    this.eye = group(p.head, 0, 0, 0.62);
    this.reactor = group(p.chest, 0, 1, 0.96);
    this.shield = p.shield;
    this.launcher = hardware(p.handR);
    const front = group(p.magnum, 0, 3.46, -0.37);
    this.guns = [{ s: -1, gun: p.magnum, front, muzzle: front }];
    for (const s of sides) {
      const l = s < 0 ? 'R' : 'L',
        wrist = p['hand' + l],
        elbow = p['forearm' + l],
        blade = bladeOf(wrist, s);
      this.blades.push(blade);
      this.arms.push({
        s,
        arm: p['upperArm' + l],
        elbow,
        wrist,
        gunRoot: s < 0 ? p.magnum : null,
        pauldron: p['pauldron' + l],
        blade: blade.node
      });
      this.legs.push({ s, leg: p['thigh' + l], knee: p['shin' + l], ankle: p['foot' + l] });
      this.nozzles.push({ s, thrust: group(p.backpack, s * 0.51, 0, -0.76) });
      const pair = group(p.shield, s * 0.37, 0.08, -0.41);
      tube(pair, 0.07, 0.165, 1.25, steel);
      for (let j = 0; j < 4; j++)
        tube(pair, -1.15, 0.041, 1.54, steel, 0.08 * Math.sin(j * 1.57), 0.08 * Math.cos(j * 1.57));
      for (const y of [-0.56, -1.52, -1.85]) tube(pair, y, 0.142, 0.097, silver);
    }
    this.remote = Array.from({ length: 3 }, () => {
      const obj = p.shield.clone();
      this.root.add(obj);
      return obj;
    });
    this.rest = this.bones.map((o) => [o, o.position.clone(), o.quaternion.clone()]);
    installCradle(this, p.Hull);
    this.open = 0;
    this.pose({}, 0, 0, true);
  }
  pose(a, t, dt, park = false) {
    const p = this.parts,
      h = a.act,
      i = h?.rx,
      nt = !!h?.nt,
      ult = i === 4,
      green = ult && nt;
    const u = h ? sat(h.t / h.len) : 0,
      run = park ? 0 : sat((a.speed || 0) / 28);
    const transform = !!(a.awake || ult || nt || h?.tonfa);
    this.open = park ? +transform : sat(this.open + (transform ? 1 : -1) * dt * (ult ? 2.4 : 1.64));
    this.green.value = green ? ease(u, 0.03, 0.16) * (1 - ease(u, 0.91, 1)) : 0;
    for (const [o, v, q] of this.rest) {
      o.position.copy(v);
      o.quaternion.copy(q);
    }
    for (const [v, k] of this.tracks) v.fromArray(k.evaluate(this.open * this.duration));
    this.mat.userData.flash.value = (a.flash || 0) * 0.7;
    const shot = sat((a.fired || 0) / 0.38),
      kick = ease(shot, 0, 0.85) * (1 - ease(shot, 0.87, 1));
    const launcher = i === 5 && !nt,
      gun = i === 0 || launcher || (green && h.t > 2.56);
    const aim = gun
      ? ease(h.t - (green ? 2.56 : 0), 0, launcher ? 0.28 : h.ignite || 0.17)
      : shot
        ? ease(shot, 0, 0.5)
        : 0;
    const slash = h?.kind === 'slash',
      rush = i === 3 || (i === 5 && nt);
    const cut = slash || (rush && nt) || (ult && h.t > (nt ? 1.08 : 0.51) && h.t < (nt ? 2.57 : 2.34));
    const cycle = ult ? Math.max(0, (h.t - (nt ? 1.1 : 0.6)) / 0.274) : u;
    const step = ult ? Math.floor(cycle) : h?.step || 0,
      turn = step % 2 ? 1 : -1;
    const sweep = 2 * ease(ult ? cycle % 1 : u, 0.07, 0.68) - 1;
    const wave = Math.sin(t * 13) * run,
      air = !!a.airborne;
    p.pelvis.position.y += 0.027 * Math.sin(t * 2.45) - 0.12 * run - 0.11 * kick;
    p.chest.rotateX(0.17 * run - 0.21 * kick + (rush ? 0.31 : 0) - (a.stun ? 0.18 : 0));
    p.chest.rotateY(cut ? turn * sweep * 0.77 : -aim * 0.12);
    p.head.rotateX(-0.12 * run + 0.12 * kick - (a.pitch || 0) * 0.5);
    p.head.rotateY(cut ? -turn * sweep * 0.46 : aim * 0.12);
    for (const { leg, knee, ankle, s } of this.legs) {
      leg.rotateX(air ? 0.18 + s * 0.31 : wave * s * 0.58 + 0.19 * kick * s);
      knee.rotateX(air ? 0.44 : Math.max(0, -wave * s) * 0.62);
      ankle.rotateX(air ? 0.42 : 0);
    }
    const tonfa = !!(h?.tonfa || ult || (i === 3 && nt));
    p.magnum.visible = !cut && !launcher;
    this.launcher.visible = launcher;
    this.launcher.quaternion.copy(p.magnum.quaternion);
    p.magnum.position.z -= kick * 0.22;
    if (a.reload > 0 && !cut && !gun) p.handR.rotateX(0.57 * Math.sin(Math.PI * sat(a.reload / a.st.reload)));
    p.shield.visible = !green;
    for (const { arm, elbow, wrist, blade, s } of this.arms) {
      const left = s > 0,
        active = cut && (ult || tonfa || !left || i === 5);
      blade.visible = active;
      if (active) {
        const mount = tonfa ? elbow : wrist;
        if (blade.parent !== mount) mount.add(blade);
        blade.position.set(tonfa ? s * 0.36 : 0, tonfa ? -1.06 : 0, tonfa ? 0.23 : 0);
        blade.rotation.set(tonfa ? 3.02 : 3.27, 0, s * 0.08);
        const lead = s === turn || rush;
        arm.rotation.set(
          lead ? -1.46 + sweep * 0.36 : -0.69,
          lead ? -s * sweep * 1.36 : s * 0.72,
          s * 0.26,
          'YXZ'
        );
        elbow.rotation.set(lead ? -0.22 : -0.82, 0, 0);
        wrist.rotation.set(0, 0, 0);
      } else if (!left && aim) {
        arm.rotation.set(
          -0.68 * aim - (a.pitch || 0) * aim - 0.21 * kick,
          0.12 * aim,
          -0.18 * (1 - aim),
          'YXZ'
        );
        elbow.rotation.set(-0.24 - 0.22 * aim - 0.09 * kick, 0, 0);
        wrist.rotation.set(0, 0, 0);
      } else if (left && ((green && aim) || (i === 2 && !nt) || (i === 3 && !nt) || a.guard)) {
        arm.rotation.set(-1.09 - 0.27 * kick, green ? -0.84 : -0.15, 0.12, 'YXZ');
        elbow.rotation.set(-0.46, -0.13, 0);
        if (i === 3 || a.guard) p.shield.rotation.set(1.54, 0.25, 0);
      } else {
        arm.rotateX(0.32 * s * wave + (rush ? 0.42 : 0));
        arm.rotateZ(s * (i === 2 && nt ? 1.08 : ult ? 0.52 : run * 0.12));
      }
    }
    this.remote.forEach((obj, j) => {
      obj.visible = green && h.t > 0.16 && h.t < 3.57;
      if (!obj.visible) return;
      obj.position.copy(shieldOffset(h.t, j));
      obj.rotation.set(-0.41, 0.32 * Math.sin(h.t * 3 + j), j * 2.094 + h.t * 1.6, 'ZXY');
      obj.children.forEach((o, k) => {
        if (o.isGroup) o.position.copy(p.shield.children[k].position);
      });
    });
    poseRecovery(this, a);
    settleRecovery(this, a);
  }
  destroy() {
    this.mat.dispose();
    this.root.removeFromParent();
  }
}
