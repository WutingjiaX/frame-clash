import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  Vector3
} from 'three';
import { flushInstances } from './instances.js';

const under = new Vector3(),
  xf = new Matrix4();
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// One soft occluder per chassis plus one per planted foot. The old fixed
// pair of dark spots would stay between the feet during strides and rolls.
// No sampled depth or render target, including on the low quality setting.
export class GroundContacts {
  constructor(parent, capacity = 24) {
    const geometry = new PlaneGeometry().rotateX(-Math.PI / 2);
    const count = capacity * 3;
    this.fade = new InstancedBufferAttribute(new Float32Array(count), 1).setUsage(DynamicDrawUsage);
    geometry.setAttribute('fade', this.fade);
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      vertexShader: `
        attribute float fade;
        varying float strength;
        varying vec2 disk;
        void main(){
          strength=fade;
          disk=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying float strength;
        varying vec2 disk;
        void main(){
          float k=max(0.,1.-dot(disk,disk));
          gl_FragColor=vec4(.002,.005,.012,strength*k*k);
          #include <colorspace_fragment>
        }`
    });
    const mesh = (this.mesh = new InstancedMesh(geometry, mat, count));
    mesh.name = 'Occlusion / planted soles';
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.renderOrder = 2;
    parent.add(mesh);
  }
  begin() {
    this.mesh.count = 0;
  }
  stamp(x, y, z, yaw, width, depth, opacity) {
    const i = this.mesh.count;
    if (i >= this.fade.count || opacity < 0.01) return;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    xf.set(c * width, 0, s * depth, x, 0, 1, 0, y, -s * width, 0, c * depth, z, 0, 0, 0, 1);
    this.mesh.setMatrixAt(i, xf);
    this.fade.setX(i, opacity);
    this.mesh.count++;
  }
  add(rig, ground, height = 0, down = false) {
    if (height > 12 || !rig.root.visible) return;
    const { position: p, rotation } = rig.root;
    const k = 1 + Math.max(0, height) * 0.15;
    this.stamp(p.x, ground, p.z, rotation.y, (down ? 8 : 6.9) * k, (down ? 6.5 : 4.86) * k, 0.44 / (k * k));
    if (height > 2 || down) return;
    for (const leg of rig.legs) {
      const foot = leg.ankle;
      const shoe = foot.isMesh ? foot : foot.children.find((o) => o.isMesh && o.geometry?.attributes.finish);
      const link = shoe || foot;
      link.updateWorldMatrix(true, false);
      const bounds = shoe?.geometry.boundingBox;
      let width = 1.44,
        depth = 2.34;
      const m = link.matrixWorld.elements;
      if (bounds) {
        bounds.getCenter(under);
        under.y = bounds.min.y;
        width = clamp((bounds.max.x - bounds.min.x) * Math.hypot(m[0], m[2]), 0.91, 2.1);
        depth = clamp((bounds.max.z - bounds.min.z) * Math.hypot(m[8], m[10]), 1.42, 3.7);
      } else under.set(0, -0.7, 0.28);
      under.applyMatrix4(link.matrixWorld);
      const gap = Math.max(0, under.y - ground);
      const spread = 1.56 + gap * 0.65;
      this.stamp(
        under.x,
        ground,
        under.z,
        Math.atan2(m[8], m[10]),
        width * spread,
        depth * spread,
        0.93 / (1 + gap * gap * 5)
      );
    }
  }
  finish() {
    flushInstances(this.mesh);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
