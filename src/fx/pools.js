import { T, V, lerp, clamp, sat, UP, rng } from '../common.js';
import { asset } from '../foundry.js';
import { flushInstances, updatePrefix } from '../render/instances.js';
const q = new T.Quaternion(),
  identity = new T.Quaternion(),
  matrix = new T.Matrix4(),
  scale = V(),
  v = V(),
  w = V(),
  col = new T.Color();

import { plain } from './palette.js';
// Cloud density and burnt debris share a seeded, mipmapped noise field.
const sprites = new Map();
export function dustMap(burnt = false) {
  if (sprites.has(burnt)) return sprites.get(burnt);
  const n = 192,
    rand = rng(4189),
    f = new Float32Array(n * n);
  for (const size of [4, 9, 19, 39, 80]) {
    const grid = Float32Array.from({ length: size * size }, () => rand() - 0.5);
    const read = (x, y) => grid[(y % size) * size + (x % size)];
    for (let i = 0; i < n * n; i++) {
      const u = ((i % n) * size) / n,
        v = (Math.floor(i / n) * size) / n,
        x = Math.floor(u),
        y = Math.floor(v);
      f[i] +=
        lerp(lerp(read(x, y), read(x + 1, y), u - x), lerp(read(x, y + 1), read(x + 1, y + 1), u - x), v - y) *
        Math.pow(4 / size, 0.46);
    }
  }
  const bytes = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) / n) * 2 - 1,
      y = (Math.floor(i / n) / n) * 2 - 1,
      r = Math.hypot(x, y),
      density = sat((0.83 - r + 0.49 * f[i]) * 1.95) * sat((1 - r) * 6);
    const lit = burnt ? 255 : clamp(156 + 99 * f[i] - 69 * y, 38, 255);
    bytes.set([lit, lit, lit, 255 * density * (burnt ? 0.62 + 0.38 * rand() : 1)], 4 * i);
  }
  const t = new T.DataTexture(bytes, n, n);
  t.minFilter = T.LinearMipMapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  t.userData.shared = true;
  sprites.set(burnt, t);
  return t;
}
export class Pool {
  constructor(parent, geo, material, count, order) {
    const mesh = (this.mesh = new T.InstancedMesh(geo, material, count));
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.count = 0;
    this.size = count;
    this.count = 0;
    parent.add(mesh);
  }
  add(pos, sx, sy, sz, c, rotation = null, alpha = 1) {
    let i = this.count;
    if (i >= this.size || alpha <= 0) return;
    matrix.compose(pos, rotation || identity, scale.set(sx, sy, sz));
    this.mesh.setMatrixAt(i, matrix);
    this.mesh.setColorAt(i, col.set(c).multiplyScalar(alpha));
    this.count++;
  }
  segment(p, to, r, c, gain = 1) {
    v.subVectors(to, p);
    const l = v.length();
    if (l < 0.001) return;
    w.copy(p).lerp(to, 0.5);
    this.add(w, r, l, r, c, q.setFromUnitVectors(UP, v.normalize()), gain);
  }
  flush() {
    this.mesh.count = this.count;
    flushInstances(this.mesh);
    this.count = 0;
  }
}
export class Ribbon {
  constructor(root, base, tip, color, len, alpha = 0.74, life = 0.117, curve = false) {
    this.life = life;
    this.curve = curve;
    this.base = base;
    this.tip = tip;
    this.nodes = [];
    this.len = len;
    const g = new T.BufferGeometry(),
      p = new Float32Array(len * 6),
      c = new Float32Array(len * 8),
      idx = [];
    for (let i = 0; i < len - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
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
                .setLength(length)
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
    let i = 0;
    for (const p of nodes) {
      const alpha = Math.max(0, 1 - p.t / this.life);
      p.from.toArray(this.P, 6 * i);
      p.to.toArray(this.P, 6 * i + 3);
      this.color.toArray(this.C, 8 * i);
      this.C[8 * i + 3] = alpha * 0.23;
      this.color.toArray(this.C, 8 * i + 4);
      this.C[8 * i + 7] = alpha * 0.65;
      i++;
    }
    g.setDrawRange(0, 6 * (nodes.length - 1));
    updatePrefix(g.attributes.position, nodes.length * 2);
    updatePrefix(g.attributes.color, nodes.length * 2);
  }
}
export function shield(root, color) {
  const mat = new T.ShaderMaterial({
    uniforms: { uColor: { value: new T.Color(color) }, uTime: { value: 0 } },
    vertexShader: `varying vec3 normalV;varying vec3 pos;varying vec2 vUv;void main(){vec4 p=modelViewMatrix*vec4(position,1.);normalV=normalMatrix*normal;pos=-p.xyz;vUv=uv;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform vec3 uColor;uniform float uTime;varying vec3 normalV;varying vec3 pos;varying vec2 vUv;
    void main(){
      float fres=pow(1.-abs(dot(normalize(pos),normalize(normalV))),2.);
      vec2 p=vUv*vec2(42.,24.)+uTime*.23;
      vec2 h=vec2(1.0,1.732);vec2 p1=mod(p,h)-h*.5,p2=mod(p-h*.5,h)-h*.5;
      vec2 v=abs(dot(p1,p1)<dot(p2,p2)?p1:p2);float a=max(dot(v,vec2(.5,.866)),v.x);
      float grid=smoothstep(.445,.491,a);
      float wave=pow(.5+.5*sin(vUv.y*19.+uTime*4.3),9.);
      gl_FragColor=vec4(uColor,.072+.5*fres+.15*grid+.146*wave+.1*step(.98,vUv.x));
      #include <colorspace_fragment>
    }`,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true
  });
  const m = new T.Mesh(asset('salvage', 'Aegis'), mat);
  m.renderOrder = 3;
  m.position.set(0, 4.24, 0.44);
  root.add(m);
  return m;
}
