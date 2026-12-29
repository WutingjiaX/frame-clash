import { T, V, lerp, clamp, sat, UP, rng } from '../common.js';
import { asset } from '../foundry.js';
import { flushInstances } from '../render/instances.js';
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
