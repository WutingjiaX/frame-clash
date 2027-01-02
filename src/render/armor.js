import {units} from '../content/roster.js';
import { ImpactMarks } from './impactMarks.js';
import { Color, MeshStandardMaterial, Vector4 } from 'three';
import { CLERK, HINU, RX0, WATARU, XFRAME } from '../content/roster.js';
import { finishAtlas, finishFor } from './finishMaps.js';
import { plateShader } from './armorShader.js';
import { describePlate, socketSurface } from './partLayout.js';

// The motion layer writes the flash and resonance envelopes. The render
// adapter below supplies the same surface and lighting to every stock rig.
export function hullMaterial(envMapIntensity = 1.07, shared = false) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity });
  m.userData.flash = { value: 0 };
  m.userData.resonance = { value: new Vector4(0, 0, 0, 0) };
  m.userData.shared = shared;
  return m;
}

const remaining = (a) => (a?.max > 0 ? Math.max(0, Math.min(1, 1 - a.hp / a.max)) : 0);

// Per actor, never per frame or per shared model. The GPU palette and the
// individual joints reference precisely the same uniform objects.
export class HullFinish {
  constructor(id, coat, foe = false) {
    this.coat = coat;
    const { slot, rough, weather, ink } = finishFor(id);
    const color = new Color(ink);
    const kit = id === WATARU ? 0.16 : id === CLERK ? 0 : 0.87;
    this.impacts = new ImpactMarks();
    this.uniforms = {
      hotSpots: { value: this.impacts.marks },
      hullSpec: { value: new Vector4(slot % 4, Math.floor(slot / 4), rough, weather) },
      hullInk: { value: new Vector4(color.r, color.g, color.b, kit) },
      hullActive: {
        value: new Vector4(
          foe && id !== HINU && id !== RX0 && id !== WATARU && id !== CLERK ? 1 : 0,
          foe && id === CLERK ? 1 : 0,
          id >= units.length ? 0.033 : 1,
          0
        )
      },
      faultsA: { value: new Vector4(0, 0, 0, 0) },
      faultsB: { value: new Vector4(0, 0, 0, 0) },
      glowA: { value: new Vector4(0, 0, 0, 0) },
      glowB: { value: new Vector4(0, 0, 0, 0) }
    };
  }
  attach(m, mode = 'stock', hit, green) {
    const compile = m.onBeforeCompile,
      key = m.customProgramCacheKey();
    // Don't attach uniform state to material.userData. Three clones that
    // field by value when creating the plate and perforation materials.
    const pulse = m.userData.resonance || { value: new Vector4(0, 0, 0, 0) };
    m.customProgramCacheKey = () => 'hull-v1-' + mode + (mode === 'stock' ? '' : '-' + key);
    m.onBeforeCompile = (sh, renderer) => {
      if (mode !== 'stock') compile.call(m, sh, renderer);
      Object.assign(sh.uniforms, this.uniforms, {
        servicePage: { value: finishAtlas() },
        nuCoat: { value: this.coat?.() ?? finishAtlas() },
        hullPulse: pulse,
        hullHit: hit || { value: 0 },
        hullGreen: green || { value: 0 }
      });
      plateShader(sh, mode);
    };
  }
  update(a, dt) {
    const s = a.wear,
      ratio = remaining(a);
    const decay = Math.exp(-dt * 2.6);
    this.set(0, (s?.[0] || 0) * 0.001, decay);
    this.set(1, (s?.[1] || 0) * 0.001, decay);
    this.set(2, (s?.[2] || 0) * 0.001, decay);
    this.set(3, (s?.[3] || 0) * 0.001, decay);
    this.set(4, (s?.[4] || 0) * 0.001, decay);
    this.set(5, (s?.[5] ?? s?.[4] ?? 0) * 0.001, decay);
    this.set(6, ratio, decay);
    this.uniforms.faultsB.value.w = ratio;
    this.impacts.apply(this.uniforms, dt);
  }
  raid(sim) {
    const dt = Math.max(0, sim.t - (this.lastTime ?? sim.t));
    this.lastTime = sim.t;
    const [hull, right, left, pack, belt] = sim.parts;
    const core = remaining(hull),
      decay = Math.exp(-dt * 2.6);
    this.set(0, core, decay);
    this.set(1, remaining(left), decay);
    this.set(2, remaining(right), decay);
    this.set(3, remaining(belt), decay);
    this.set(4, remaining(pack), decay);
    this.set(5, remaining(pack), decay);
    this.set(6, core, decay);
    this.uniforms.faultsB.value.w = core;
    this.impacts.apply(this.uniforms, dt);
  }
  set(zone, value, retention) {
    const u = this.uniforms,
      i = zone & 3;
    const wear = (zone < 4 ? u.faultsA : u.faultsB).value;
    const heat = (zone < 4 ? u.glowA : u.glowB).value;
    const change = value - wear.getComponent(i);
    const decay = heat.getComponent(i) * retention;
    const repaired = change < 0;
    if (repaired) {
      this.impacts.marks[zone].w = 0;
      if (zone === 6 && value === 0) {
        for (const mark of this.impacts.marks) mark.w = 0;
        this.impacts.amount = this.impacts.cooldown = 0;
      }
    }
    heat.setComponent(i, repaired ? 0 : Math.min(1.65, decay + change * 5));
    wear.setComponent(i, value);
  }
}

export function dressRig(rig, coat) {
  const finish = (rig.finish = new HullFinish(rig.id, coat, !!rig.team));
  if (rig.custom) {
    for (const mat of rig.extMaterials.values()) {
      if (mat.isMeshStandardMaterial && !mat.transparent) finish.attach(mat, 'import');
    }
    return rig;
  }
  const material = rig.studio?.material ?? rig.motion?.material ?? rig.mat;
  const hit = rig.mat.userData.flash;
  finish.attach(material, rig.id === XFRAME ? 'livery' : 'stock', hit, rig.green);
  if (rig.motion?.fins) finish.attach(rig.motion.fins, 'stock', hit);
  const used = new Set();
  rig.root.traverse((o) => {
    if (!o.isMesh || (o.material !== material && o.material !== rig.motion?.fins)) return;
    const index = finish.impacts.links.length;
    describePlate(o.geometry, index);
    if (o.isInstancedMesh || !o.geometry.attributes.plateId) return;
    const id = o.geometry.attributes.plateId.getX(0);
    if (used.has(id)) {
      const name = o.name.endsWith('-plating') ? o.name.slice(0, -8) : o.geometry.name;
      o.geometry = socketSurface(o.geometry, name, index);
    }
    used.add(o.geometry.attributes.plateId.getX(0));
    finish.impacts.links.push(o);
  });
  return rig;
}
