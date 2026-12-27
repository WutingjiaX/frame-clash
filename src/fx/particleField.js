import * as T from 'three';
import { quadStream } from '../render/quadStream.js';
import { particleVertex, particleFragment } from './particleShaders.js';

// Each record is written at birth. The shader integrates the motion from
// the visual clock, including during hit stop, replays and slow motion.
const stride = 16;
const tint = new T.Color();
const kinds = new Map([['spark', 0], ['flash', 1], ['flame', 2], ['smoke', 3]]);

class Particles {
  constructor(parent, noise, limit, smoke) {
    this.limit = limit;
    this.count = this.next = this.replaced = 0;
    this.expires = new Float64Array(limit);
    this.firstDirty = limit;
    this.lastDirty = -1;
    const uniforms = {
      clock: { value: 0 }, gravity: { value: 1 }, noiseMap: { value: noise }, pixel: { value: 0 }
    };
    const mat = new T.ShaderMaterial({
      uniforms, defines: smoke ? { SMOKE: 1 } : {},
      vertexShader: particleVertex, fragmentShader: particleFragment,
      transparent: true, depthWrite: false, toneMapped: !smoke,
      blending: smoke ? T.NormalBlending : T.AdditiveBlending
    });
    const { mesh, instances } = quadStream(parent, mat, {
      name: smoke ? 'Plume · smoke' : 'Plume · embers',
      order: smoke ? 2 : 5,
      limit,
      fields: ['birth', 'motion', 'colourLife', 'shape']
    });
    this.mesh = mesh;
    this.stream = instances;
    this.data = instances.array;
  }

  dirty(i) {
    this.firstDirty = Math.min(this.firstDirty, i);
    this.lastDirty = Math.max(this.lastDirty, i);
  }

  emit(now, p, v, c, size, life, type, g, angle) {
    let i;
    if (this.count < this.limit) i = this.count++;
    else {
      i = this.next;
      this.next = (i + 1) % this.limit;
      this.replaced++;
    }
    this.expires[i] = now + life;
    const offset = i * stride, d = this.data;
    p.toArray(d, offset);
    d[offset + 3] = now;
    v.toArray(d, offset + 4);
    d[offset + 7] = g;
    tint.set(c).toArray(d, offset + 8);
    d[offset + 11] = life;
    d[offset + 12] = size;
    d[offset + 13] = angle;
    d[offset + 14] = type;
    // First impact with the deck, precomputed once per spark.
    d[offset + 15] = g > 0 ? (v.y + Math.sqrt(v.y * v.y + 2 * g * Math.max(0, p.y))) / g : life;
    this.dirty(i);
  }

  flush(now, orbit) {
    // Unordered dense prefix. Only newly created and moved records need
    // re-uploading. Several ticks without a render must retain dirty ranges.
    for (let i = this.count - 1; i >= 0; i--) {
      if (now < this.expires[i]) continue;
      if (--this.count === i) continue;
      this.expires[i] = this.expires[this.count];
      this.data.copyWithin(i * stride, this.count * stride, (this.count + 1) * stride);
      this.dirty(i);
    }
    const { mesh, count, stream } = this;
    mesh.geometry.instanceCount = count;
    mesh.visible = count > 0;
    mesh.material.uniforms.clock.value = now;
    mesh.material.uniforms.gravity.value = orbit ? 0 : 1;
    if (this.firstDirty < count) {
      let lo = this.firstDirty * stride, hi = Math.min(count, this.lastDirty + 1) * stride;
      for (const range of stream.updateRanges) {
        lo = Math.min(lo, range.start);
        hi = Math.max(hi, range.start + range.count);
      }
      stream.clearUpdateRanges();
      stream.addUpdateRange(lo, hi - lo);
      stream.needsUpdate = true;
    }
    this.firstDirty = this.limit;
    this.lastDirty = -1;
  }
}

export class ParticleField {
  constructor(root, noise) {
    this.time = 0;
    this.light = new Particles(root, noise, 1280, false);
    this.smoke = new Particles(root, noise, 500, true);
  }
  get count() {
    return this.light.count + this.smoke.count;
  }
  emit(p, v, c, size, life, kind, g, angle) {
    const type = kinds.get(kind);
    if (type === undefined) return false;
    if (life > 0 && size > 0) {
      const pool = kind === 'smoke' ? this.smoke : this.light;
      pool.emit(this.time, p, v, c, size, life, type, g, angle);
    }
    return true;
  }
  update(dt, orbit) {
    this.time += dt;
    this.light.flush(this.time, orbit);
    this.smoke.flush(this.time, orbit);
  }
}
