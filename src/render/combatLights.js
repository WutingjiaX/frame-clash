import { Color, Vector3 } from 'three';

const axis = new Vector3(),
  at = new Vector3(),
  point = new Vector3();
const amber = new Color(0xff4011);

// Transient sources compete by projected contribution, not peak wattage.
// Keep the renderer's two point lights and existing jet lamp. No shader
// recompiles or new light objects when sixteen pilots or an entire fleet fire.
export class CombatLights {
  constructor(lights) {
    this.lights = lights;
    this.slots = Array.from({ length: 24 }, () => ({
      p: new Vector3(),
      color: new Color(),
      power: 0,
      decay: 0,
      score: 0,
      track: null,
      fire: false,
      age: 0,
      active: false
    }));
    this.eye = new Vector3();
    this.forward = new Vector3(0, 0, -1);
  }
  rank(p, energy) {
    at.subVectors(p, this.eye);
    const distance2 = at.lengthSq();
    const behind = at.dot(this.forward) < -4;
    return (energy / (68 + distance2)) * (behind ? 0.12 : 1);
  }
  emit(p, color, power, decay = 21, track = null, fire = false) {
    if (!(power > 0)) return;
    let vacancy, weak, target;
    for (const item of this.slots) {
      if (!item.power) {
        vacancy ||= item;
        continue;
      }
      if (track ? item.track === track : !item.track && item.p.distanceToSquared(p) < 3.2) {
        if (!track && item.power > power) return;
        target = item;
        break;
      }
      if (!weak || item.score < weak.score) weak = item;
    }
    if (!target && !vacancy && this.rank(p, power) < weak.score) return;
    const slot = target || vacancy || weak;
    slot.p.copy(p);
    slot.color.set(color);
    slot.power = power;
    slot.decay = decay;
    slot.track = track;
    slot.fire = fire;
    slot.age = 0;
    slot.active = !!target && slot.active;
    slot.score = this.rank(p, power);
  }
  beam(light) {
    if (!light?.gain) return;
    // The HDR pass integrates the length of a beam. A short-range source by
    // the nearest point also lights opaque geometry and the low-tier path.
    axis.subVectors(light.b, light.a);
    const t = at.subVectors(this.eye, light.a).dot(axis) / Math.max(0.001, axis.lengthSq());
    point.copy(light.a).addScaledVector(axis, Math.min(1, Math.max(0, t)));
    if (this.eye.distanceToSquared(point) > 75 * 75) return;
    this.emit(point, light.color, Math.min(235, (50 + light.radius * 13) * light.gain), 28, light);
  }
  resolve(camera, dt) {
    this.eye.copy(camera.position);
    camera.getWorldDirection(this.forward);
    let first, second;
    for (const item of this.slots) {
      if (!item.power) continue;
      item.score = this.rank(item.p, item.power) * (item.active ? 1.18 : 1);
      item.active = false;
      if (!first || item.score > first.score) {
        second = first;
        first = item;
      } else if (!second || item.score > second.score) second = item;
    }
    // Two co-located effects must not consume both slots or double the
    // exposure. Keep an opposite blade or a remote impact visible instead.
    if (second && first.p.distanceToSquared(second.p) < 6.25) {
      second = null;
      for (const item of this.slots) {
        if (!item.power || item.p.distanceToSquared(first.p) < 6.25) continue;
        if (!second || item.score > second.score) second = item;
      }
    }
    for (let i = 0; i < 2; i++) {
      const lamp = this.lights[i],
        item = i ? second : first;
      if (!item) {
        lamp.intensity = 0;
        continue;
      }
      item.active = true;
      lamp.position.copy(item.p);
      lamp.color.copy(item.color);
      if (item.fire) lamp.color.lerp(amber, Math.min(0.86, item.age * 4.2));
      lamp.intensity = item.power;
      lamp.distance = Math.min(34, 10 + Math.sqrt(item.power) * 0.61);
    }
    for (const item of this.slots) {
      if (!item.power) continue;
      item.age += dt;
      item.power *= Math.exp(-dt * item.decay);
      if (item.power < 0.45) {
        item.power = 0;
        item.track = null;
      }
    }
  }
}
