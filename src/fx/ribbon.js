import { T, V, lerp } from '../common.js';
import { updatePrefix } from '../render/instances.js';
import { plain } from './palette.js';

const v = V(), w = V();

// Across the blade: a clear hilt, broad translucent fan, thin hot rim.
// Keep the fan in a single draw and leave the thruster ribbons at two rails.
const edgeRails = [
  [0, 0, 0], [0.66, 0.14, 0], [0.91, 0.37, 0.04],
  [0.958, 0.78, 0.36], [0.974, 0.9, 0.67], [1, 0, 0]
];
export class Ribbon {
  constructor(root, base, tip, color, len, alpha = 0.74, life = 0.117, curve = false) {
    this.life = life;
    this.curve = curve;
    this.base = base;
    this.tip = tip;
    this.nodes = [];
    this.len = len;
    const width = curve ? edgeRails.length : 2;
    const g = new T.BufferGeometry(),
      p = new Float32Array(len * width * 3),
      c = new Float32Array(len * width * 4),
      idx = [];
    for (let i = 0; i < len - 1; i++) {
      for (let j = 0; j < width - 1; j++) {
        const a = i * width + j;
        idx.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
      }
    }
    this.P = p;
    this.C = c;
    g.setAttribute('position', new T.BufferAttribute(p, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color', new T.BufferAttribute(c, 4).setUsage(T.DynamicDrawUsage));
    g.setIndex(idx);
    const m = plain(0xffffff, alpha, true);
    m.vertexColors = true;
    this.mesh = new T.Mesh(g, m);
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
    root.add(this.mesh);
    this.color = new T.Color(color);
  }
  update(on, dt) {
    const nodes = this.nodes,
      m = this.mesh,
      g = m.geometry;
    if (on) {
      const from = this.base.getWorldPosition(V()),
        to = this.tip.getWorldPosition(V());
      if (nodes.length && to.distanceToSquared(nodes[0].to) > 144) nodes.length = 0;
      if (this.curve && nodes.length) {
        // A fast cut may span several metres in a single rendered frame.
        // Rotate the blade direction around the interpolated grip to preserve
        // its length, including when the browser is running below 60 FPS.
        const prev = nodes[0];
        if (prev.t > 0.066) nodes.length = 0;
        else {
          // At the apex of a wind-up the tip doubles back. Never fold
          // the sweep over its own bright rim on the return stroke.
          if (nodes.length > 1) {
            v.copy(to).sub(prev.to);
            w.copy(prev.to).sub(nodes[1].to);
            if (v.dot(w) < -0.26 * Math.sqrt(v.lengthSq() * w.lengthSq())) nodes.length = 1;
          }
          const d0 = prev.to.clone().sub(prev.from),
            d1 = to.clone().sub(from);
          const length = d0.length(),
            angle = d0.angleTo(d1);
          if (angle > 0.203 && angle < 3.06) {
            const axis = d0.clone().cross(d1).normalize(),
              segments = Math.ceil(angle / 0.195);
            for (let j = 1; j < segments; j++) {
              const u = j / segments,
                p = prev.from.clone().lerp(from, u);
              const tip = d0
                .clone()
                .applyAxisAngle(axis, angle * u)
                .setLength(lerp(length, d1.length(), u))
                .add(p);
              nodes.unshift({ from: p, to: tip, t: (1 - u) * prev.t });
            }
          }
        }
      }
      if (!nodes.length || to.distanceToSquared(nodes[0].to) > 0.00025) nodes.unshift({ from, to, t: 0 });
    }
    for (const p of nodes) p.t += dt;
    if (nodes.length > this.len) nodes.length = this.len;
    while (nodes.length && nodes.at(-1).t > this.life) nodes.pop();
    m.visible = nodes.length >= 2;
    if (!m.visible) return;
    const width = this.curve ? edgeRails.length : 2;
    let i = 0;
    for (const p of nodes) {
      const alpha = Math.max(0, 1 - p.t / this.life);
      if (this.curve) {
        const age = 1 - alpha;
        for (const [offset, opacity, white] of edgeRails) {
          // Pin the leading edge to the tip; the tail peels off into a fine arc.
          const along = lerp(offset, 0.966, age * age);
          v.copy(p.from).lerp(p.to, along).toArray(this.P, i * 3);
          const hot = white * alpha;
          this.C[4 * i] = lerp(this.color.r, 1, hot);
          this.C[4 * i + 1] = lerp(this.color.g, 1, hot);
          this.C[4 * i + 2] = lerp(this.color.b, 1, hot);
          this.C[4 * i + 3] = alpha * opacity;
          i++;
        }
        continue;
      }
      p.from.toArray(this.P, 6 * i);
      p.to.toArray(this.P, 6 * i + 3);
      this.color.toArray(this.C, 8 * i);
      this.C[8 * i + 3] = alpha * 0.23;
      this.color.toArray(this.C, 8 * i + 4);
      this.C[8 * i + 7] = alpha * 0.65;
      i++;
    }
    g.setDrawRange(0, 6 * (width - 1) * (nodes.length - 1));
    updatePrefix(g.attributes.position, nodes.length * width);
    updatePrefix(g.attributes.color, nodes.length * width);
  }
}
