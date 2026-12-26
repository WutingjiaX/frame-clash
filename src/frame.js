import { HINU, SIEGE, RAPTOR, PT30, poseFor } from './content/roster.js';
import { samplePose } from './rig/drive.js';
import { poseTorso } from './rig/torso.js';
import { plantLegs } from './rig/legs.js';
import { poseArms } from './rig/arms.js';
import { driveEquipment } from './rig/attachments.js';
import { fitImpulse } from './impulseRig.js';
import * as freedom from './freedomRig.js';
import * as pt from './thirtyRig.js';
import { serviceJoint } from './keelArt.js';
import { dorsalPack, mantle } from './eclipseArt.js';
import { asset, prop, mountBranch } from './foundry.js';
import { Employee } from './employee.js';
import { xArmor, xPalette } from './xArt.js';
import { installBazooka } from './bazooka.js';
import { installSupport } from './supportRig.js';
import * as hi from './hinu.js';
import { readyNu, mountNu } from './nuModel.js';
import { mountStudio, studioSlot } from './studioRig.js';
import { arrayRig } from './halo.js';
import { Chassis, armor, equipment, booster, shoulder } from './armor.js';
import { SwingBlend } from './swingMotion.js';
import { installCradle } from './recoveryMotion.js';
import { T, PI, sides, group, units, MARK42 } from './common.js';
import { hardMaterial, emitter, sprite, glowTexture } from './geometry.js';
import { DragonRig } from './dragonRig.js';

// All dimensions in common rig space, y up, +z forward.
const geomCache = new Map();
function built(key, g, m, build, shadow = true) {
  let geo = geomCache.get(key);
  if (!geo) {
    const b = new Chassis();
    build(b);
    geo = b.geo();
    geo.userData.shared = true;
    geomCache.set(key, geo);
  }
  const mesh = new T.Mesh(geo, m);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  g.add(mesh);
  return mesh;
}
function glowTube(parent, light, outer, radius, length, alpha = 1) {
  const mat = new T.MeshBasicMaterial({
    color: light,
    transparent: true,
    opacity: alpha,
    depthWrite: false,
    toneMapped: false,
    blending: outer ? T.AdditiveBlending : T.NormalBlending
  });
  const mesh = new T.Mesh(asset('salvage', 'Edge'), mat);
  mesh.scale.set(radius, length, radius);
  mesh.position.y = length / 2;
  mesh.renderOrder = outer ? 6 : 5;
  parent.add(mesh);
  return mesh;
}
// Sculpt the plume along the nozzle's local axis. The camera may look straight into it.
function plume(parent, color, side) {
  const mat = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(color) }, phase: { value: 0 } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    vertexShader: `
     varying vec2 p; varying float incidence;
     uniform float phase;
     void main(){
        p=uv;
        vec3 z=position;
        float r=1.+.045*sin(phase*2.+uv.y*22.+uv.x*12.566);
        z.xz*=r;
        vec4 v=modelViewMatrix*vec4(z,1.);
        incidence=abs(dot(normalize(normalMatrix*normal),normalize(v.xyz)));
        gl_Position=projectionMatrix*v;
     }`,
    fragmentShader: `
     varying vec2 p; varying float incidence;
     uniform vec3 tint; uniform float phase;
     void main(){
        // MSAA may extrapolate varyings beyond the triangle at the rim.
        // Negative input to a fractional power poisons both bloom passes.
        float t=clamp(p.y,0.,1.);
        float axis=pow(clamp(incidence,0.,1.),.72);
        float ripple=sin(phase+41.*t)+.43*cos(phase*1.75-73.*t+p.x*6.283);
        float cell=1.+.096*ripple;
        float fade=(1.-smoothstep(.04,.94,t))*(.25+.62*axis);
        vec3 cold=mix(tint,vec3(.81,.968,1.),(1.-smoothstep(.041,.57,t))*.62);
        vec3 outC=mix(cold,tint,.12+.16*t);
        gl_FragColor=vec4(outC,fade*cell*.86);
        #include <colorspace_fragment>
     }`
  });
  const craft = new T.Mesh(asset('salvage', 'Jet'), mat);
  craft.position.y = 1.69;
  craft.renderOrder = 6;
  parent.add(craft);
  const inner = glowTube(parent, 0xcdf6ff, true, 0.214, 1.55, 0.74);
  return mat.uniforms.phase;
}

export class Frame {
  constructor(parent, id, team = 0, custom = null, options = {}) {
    if (units[id].dragon)
      return custom ? new Frame(parent, 0, team, custom, options) : new DragonRig(parent, id, team);
    if (units[id].office)
      return custom ? new Frame(parent, 0, team, custom, options) : new Employee(parent, id, team);
    this.id = id;
    this.layout = poseFor(id);
    this.team = team;
    this.custom = custom;
    this.root = group(parent);
    this.parts = {};
    this.bones = [];
    const impulse = (this.impulse = units[id].sword && !custom);
    this.sf = units[id].sf && !custom;
    const sf = this.sf || impulse;
    const bird = units[id].pt30 && !custom;
    const nu = (this.nu = id === HINU && !custom),
      x = (this.viewfinder = units[id].code === 'X' && !custom);
    const studio = !custom && studioSlot(id);
    const authored = (this.authored = studio || (nu && readyNu()));
    const mark = id === MARK42,
      original = mark && !custom;
    this.baseH = sf ? 4.5 : bird ? 4.696 : nu ? 4.89 : 4.214;
    this.mat = hardMaterial({ plating: !original, enamel: original, field: true, env: nu ? 0.72 : 0.98 });
    this.nozzles = [];
    this.arms = [];
    this.legs = [];
    this.guns = [];
    this.blades = [];
    const color = team ? 0xff493a : units[id].glow,
      light = emitter(color);
    this.color = color;
    const link = (parent, k, offsetX, y, z, s = 0) => {
      const name = k + (s < 0 ? 'R' : s > 0 ? 'L' : '');
      const g = group(parent, offsetX, y, z);
      g.name = name;
      this.parts[name] = g;
      this.bones.push(g);
      if (!custom && !authored)
        built('rig/' + id + '/' + color + '/' + name, g, this.mat, (b) =>
          b.flip(s || 1, () => {
            if (x && xArmor(b, k, s)) return;
            nu ? hi.armor(b, k, s) : armor(b, k, x ? 0 : id, team, light, s, x ? xPalette : undefined);
          })
        );
      const joint = k === 'shin' && !original,
        band = options.livery ?? color;
      if (!custom && id !== HINU && (joint || (k === 'chest' && id < 3))) {
        built('keel/' + id + '/' + name + '/' + band, g, this.mat, (b) =>
          b.flip(s || 1, () => {
            if (joint) serviceJoint(b, band);
            else dorsalPack(b, id);
          })
        );
      }
      return g;
    };
    this.hip = link(this.root, 'pelvis', 0, this.baseH, 0);
    this.body = link(this.hip, 'chest', 0, nu ? 0.38 : original ? 0.54 : 0.653, 0);
    this.head = link(
      this.body,
      'head',
      0,
      custom ? 2.012 : original ? 2.035 : nu ? 1.997 : impulse ? 1.964 : 1.895,
      custom ? 0.067 : original ? 0.072 : nu ? 0.403 : 0.31
    );
    const base = this.body;
    if (bird) pt.equip(this);
    this.mounts = [];
    if (!custom && !nu && !mark && !bird && !x && !sf)
      for (const side of sides) {
        const hinge = group(base, side * 0.83, 1.04, -1.29);
        if (!authored)
          built('kit/' + id + '/' + side + '/' + color, hinge, this.mat, (b) =>
            b.flip(side, () => b.at(-0.83, -1.04, 1.29, null, () => equipment(b, id, team, light, side)))
          );
        this.mounts.push({ side, hinge });
      }
    if (mark) {
      this.reactor = group(this.body, 0, original ? 1.128 : 1.032, original ? 0.657 : 0.73);
      this.arcHalo = sprite(this.reactor, 0, 0, 0, color, 0.58, 0.2);
    }
    if (!custom && !mark && !bird && !x && !sf) {
      this.eye = sprite(this.head, -0.092, 0.103, 1.243, color, 0.582, 0.95);
      this.eye.scale.x = 1.19;
      if (studio) {
        this.eye.position.set(
          id === SIEGE ? -0.211 : id === RAPTOR ? 0 : -0.146,
          id === SIEGE ? 0.172 : 0.132,
          id === RAPTOR ? 0.88 : 0.984
        );
        this.eye.scale.set(0.83, 0.369, 1);
        this.eye.material.opacity = 0.619;
      }
      if (id === HINU) {
        this.eye.position.set(0, 0.033, 0.405);
        this.eye.scale.set(0.428, 0.114, 1);
        this.eye.material.opacity = 0.16;
      }
    }
    for (const s of sides) {
      const leg = link(
          this.hip,
          'thigh',
          s * (sf ? 0.562 : bird ? 0.642 : nu ? 0.542 : original ? 0.428 : 0.685),
          bird ? 0.533 : -0.024,
          0,
          s
        ),
        knee = link(leg, 'shin', 0, -1.834, 0, s),
        ankle = link(knee, 'foot', 0, sf ? -2.104 : bird ? -2.936 : nu ? -2.346 : -1.963, 0, s);
      let contact;
      if (options.display && !custom) {
        contact = new T.Mesh(
          new T.PlaneGeometry(3.8, 5.3),
          new T.MeshBasicMaterial({
            color: 0x010205,
            transparent: true,
            opacity: 0.96,
            map: glowTexture(),
            depthWrite: false
          })
        );
        contact.rotation.x = -PI / 2;
        contact.renderOrder = 3;
        this.root.add(contact);
      }
      this.legs.push({ s, leg, knee, ankle, contact });
      const arm = link(base, 'upperArm', s * (custom ? 1.626 : this.layout.armOffset), nu ? 1.228 : 1.376, -0.048, s),
        elbow = link(arm, 'forearm', 0, bird ? -1.057 : nu ? -0.924 : original ? -1.14 : -1.361, 0, s),
        wrist = link(elbow, 'hand', 0, bird ? -1.217 : nu ? -1.275 : original ? -1.21 : -1.487, 0, s);
      const mount = group(wrist);
      const hasGun = s < 0 || id === RAPTOR || !!bird || sf;
      let gunRoot = null,
        blade = null;
      if (mark) {
        const front = group(wrist, 0, -0.2, 0.16);
        this.guns.push({ node: wrist, front, flash: sprite(front, 0, 0, 0, color, 1.4, 0), s });
      } else if (hasGun) {
        gunRoot = group(mount);
        if (!authored) {
          if (id === HINU) built('caster/' + color + '/' + id, gunRoot, this.mat, hi.rifle);
          else if (!x) {
            const kit =
              id === SIEGE
                ? 'pilot_siege'
                : id === RAPTOR
                  ? 'pilot_raptor'
                  : id === PT30
                    ? 'pilot_30th'
                    : 'pilot_ranger';
            const shell = mountBranch(gunRoot, kit, 'rifleR');
            shell.rotation.set(0, 0, 0);
          }
        }
        const front = group(gunRoot, 0, sf ? 0.334 : id === HINU ? 0.409 : 0.516, this.layout.barrel),
          flash = sprite(front, 0, 0, 0, color, 1.7, 0);
        this.guns.push({ node: gunRoot, front, flash, s });
        gunRoot.userData.front = front;
        if (custom?.options?.weapons === false) gunRoot.children[0].visible = false;
        blade = group(mount);
        const edge = group(blade, 0, 0.47, 0.02);
        prop(blade, 'arsenal', 'Hilt');
        const L = id === SIEGE ? 4.6 : id === RAPTOR ? 4.4 : 5.07;
        const edgeColor = nu && authored ? (team ? 0xff655c : 0xff54d5) : bird || sf ? 0xff40bc : color;
        if (id === SIEGE) {
          prop(edge, 'arsenal', 'PileDriver');
        } else {
          glowTube(edge, 0xfffeee, false, 0.106, L);
          glowTube(edge, edgeColor, true, 0.261, L + 0.12, 0.89);
          glowTube(edge, edgeColor, true, 0.44, L + 0.33, 0.175);
        }
        const tip = group(edge, 0, L, 0);
        sprite(edge, 0, 0.15, 0, authored ? edgeColor : color, 1.31, 0.92);
        this.blades.push({ node: blade, base: edge, tip, s, edgeColor });
      }
      let pauldron;
      if (!custom) {
        pauldron = group(base, ...arm.position.toArray());
        if (!authored)
          built('shield/' + id + '/' + color + '/' + s, pauldron, this.mat, (b) =>
            b.flip(s, () =>
              x
                ? b.box(0.05, 0.03, -0.03, 1.01, 0.47, 1.1, xPalette[0], 0.17)
                : nu
                  ? hi.shoulder(b)
                  : shoulder(b, id, s, team, light)
            )
          );
        const band = options.livery ?? color;
        if (id < 3)
          built('eclipse/' + id + '/' + team + '/' + s + '/' + band, pauldron, this.mat, (b) =>
            b.flip(s, () => mantle(b, s, id, team, band))
          );
      }
      if (nu && s > 0) {
        this.buckler = group(elbow, 1.031, -0.534, -0.321);
        if (!authored) built('nuShield', this.buckler, this.mat, hi.shield);
      }
      this.arms.push({ s, arm, elbow, wrist, mount, gunRoot, blade, pauldron });
      const jet = mark
        ? group(ankle, 0, -0.37, 0.02)
        : group(base, s * (nu ? 0.32 : 0.527), nu ? 0.915 : 1.05, nu ? -1.931 : -1.361);
      if (!custom && !mark && !authored)
        built('drive/' + id + '/' + color, jet, this.mat, (b) =>
          nu ? hi.booster(b) : booster(b, x ? 0 : id, team, light)
        );
      const thrust = group(jet, 0, mark || nu ? 0 : -0.398, mark ? 0 : custom ? -0.49 : nu ? -0.53 : -1.027),
        exhaust = group(thrust);
      exhaust.rotation.x = -PI * 0.5;
      const phase = plume(exhaust, color, s);
      const halo = sprite(thrust, 0, 0, -0.21, color, 1.72, 0.88);
      this.nozzles.push({ jet, thrust, exhaust, halo, s, phase });
    }
    if (id === HINU) {
      arrayRig(this, built);
      if (!options.display) {
        installSupport(this);
        if (nu) installBazooka(this);
      }
    }
    if (nu && authored) this.motion = mountNu(this);
    if (studio) this.studio = mountStudio(this);
    if (this.sf) freedom.fit(this);
    if (impulse) fitImpulse(this);
    if (custom) custom.mount(this);
    installCradle(this);
    this.carry = new SwingBlend([...this.bones, ...this.arms.flatMap((p) => [p.pauldron, p.blade])]);
    this.breathe = 0;
    this.step = 0;
    this.air = 0;
    this.firing = 0;
    this.burst = 0;
    this.swing = 0;
    this.guard = 0;
    this.speed = 0;
    this.stagger = 0;
    this.crouch = 0;
  }
  pose(a, t, dt, showcase = false) {
    if (showcase && this.sf) return freedom.park(this, t);
    if (showcase && this.pt) return pt.park(this, t);
    const sample = samplePose(this, a, t, dt, showcase);
    const spine = poseTorso(sample);
    plantLegs(sample, spine);
    poseArms(sample, spine);
    driveEquipment(sample, spine);
  }
  destroy() {
    this.root.traverse((o) => {
      if (o.userData.shared) return;
      if (o.geometry && !o.isSprite && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.material && o.material !== this.mat && !o.material.userData?.shared) o.material.dispose();
    });
    if (this.sf) freedom.dispose(this);
    this.studio?.dispose();
    this.motion?.dispose();
    this.custom?.unmount(this);
    this.mat.dispose();
    this.root.removeFromParent();
  }
}
