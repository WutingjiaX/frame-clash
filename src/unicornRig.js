import { clearDeck } from './rig/rxDrive.js';
import { launcherOn } from './rig/rxLauncher.js';
import { beginPerformance, finishPerformance } from './rig/performance.js';
import { T, group, sides, damp, sat, smoothstep as ease } from './common.js';
import { hardMaterial } from './geometry.js';
import { installCradle, poseRecovery, settleRecovery } from './recoveryMotion.js';
import { library } from './resources/library.js';
import { magTip, tubeTip, gatTip, browTip } from './rxMounts.js';
import { animateUnicorn } from './unicornMotion.js';
import { SwingBlend } from './swingMotion.js';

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
    this.docked = p.magnum.clone();
    p.backpack.add(this.docked);
    this.docked.position.set(-0.66, 0.74, -1.01);
    this.docked.rotation.set(Math.PI, 0, -0.18);
    this.launcher = launcherOn(p.handR);
    this.slide = this.launcher.children[0];
    this.rack = group(p.backpack, .38, -.41, -.73);
    this.rack.rotation.set(0,0,.09);
    this.stowed = this.launcher.clone();
    this.stowed.children[0].position.y = -.79;
    this.rack.add(this.stowed);
    const front = group(p.magnum, ...magTip.toArray());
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
    this.sockets = { magnum: front, launcher: group(this.slide, ...tubeTip.toArray()) };
    for (const side of sides) {
      const suffix = side < 0 ? 'R' : 'L';
      this.sockets['head' + suffix] = group(p.head, ...browTip(side).toArray());
      this.sockets['shield' + suffix] = group(p.shield, ...gatTip(side).toArray());
      this.remote.forEach((pod, i) => {
        this.sockets['pod' + i + suffix] = group(pod, ...gatTip(side).toArray());
      });
    }
    this.links = [
      p.pelvis,
      p.chest,
      p.head,
      p.shield,
      ...this.arms.flatMap(({ arm, elbow, wrist, pauldron }) => [arm, elbow, wrist, pauldron])
    ];
    this.transition = new SwingBlend(this.links);
    this.rest = this.bones.map((o) => [o, o.position.clone(), o.quaternion.clone()]);
    installCradle(this, p.Hull);
    this.open = 0;
    this.pose({}, 0, 0, true);
  }
  socketWorld(key, out) {
    const node = this.sockets[key];
    for (let link = node; link; link = link.parent) {
      if (!link.visible) return null;
      if (link === this.root) return node.getWorldPosition(out);
    }
    return null;
  }
  pose(a, t, dt, park = false) {
    beginPerformance(this, a, dt, park);
    const p = this.parts,
      h = a.act,
      i = h?.rx,
      nt = !!h?.nt,
      ult = i === 4,
      green = ult && nt;
    const u = h ? sat(h.t / h.len) : 0,
      run = (this.run = park ? 0 : damp(this.run || 0, sat((a.speed || 0) / 28), 15, dt));
    const transform = !!(a.awake || ult || nt || h?.tonfa);
    this.open = park ? +transform : sat(this.open + (transform ? 1 : -1) * dt * (ult ? 2.4 : 1.64));
    this.green.value = green ? ease(u, 0.03, 0.16) * (1 - ease(u, 0.91, 1)) : 0;
    this.transition.begin(a, h?.kind === 'slash' ? h : null, dt);
    for (const [o, v, q] of this.rest) {
      o.position.copy(v);
      o.quaternion.copy(q);
    }
    for (const [v, k] of this.tracks) v.fromArray(k.evaluate(this.open * this.duration));
    this.mat.userData.flash.value = (a.flash || 0) * 0.7;
    animateUnicorn(this, a, t, dt, run, park);
    for (const node of this.links) this.transition.mix(node);
    finishPerformance(this, a, dt, park);
    clearDeck(this, a);
    poseRecovery(this, a);
    settleRecovery(this, a);
  }
  destroy() {
    this.mat.dispose();
    this.root.removeFromParent();
  }
}
