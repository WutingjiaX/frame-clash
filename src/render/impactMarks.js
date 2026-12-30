import { Matrix4, Vector3, Vector4, Triangle } from 'three';
import { FACE } from './partLayout.js';

const inv = new Matrix4(),
  p = new Vector3(),
  near = new Vector3(),
  surface = new Vector3();
const tri = new Triangle();
function visible(link) {
  for (let n = link; n; n = n.parent) if (!n.visible) return false;
  return true;
}

// The damage event describes a point on the simulation hull. Choose the
// closest dressed joint in its CURRENT pose. Only that joint needs a surface
// search, capped even on a high-resolution workshop mesh. No per-frame rays.
export function closestPlate(links, point, out, section) {
  let mesh,
    best = Infinity,
    code = 0;
  for (const o of links) {
    const g = o.geometry,
      key = g.attributes.hullLink;
    if (!key || (section != null && section !== o.userData.raidSection) || !visible(o)) continue;
    const id = key.array[3];
    if (((id >> 3) & 7) === FACE) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    o.updateWorldMatrix(true, false);
    const m = o.matrixWorld;
    p.copy(point).applyMatrix4(inv.copy(m).invert());
    g.boundingBox.clampPoint(p, near).applyMatrix4(m);
    const d = near.distanceToSquared(point);
    if (d >= best) continue;
    best = d;
    code = id;
    mesh = o;
  }
  if (!mesh) return -1;
  const g = mesh.geometry,
    attr = g.attributes.position,
    ix = g.index;
  p.copy(point).applyMatrix4(inv.copy(mesh.matrixWorld).invert());
  const n = ix?.count || attr.count;
  const stride = Math.max(1, Math.ceil(n / 6144)) * 3;
  best = Infinity;
  for (let j = 0; j + 2 < n; j += stride) {
    tri.a.fromBufferAttribute(attr, ix ? ix.getX(j) : j);
    tri.b.fromBufferAttribute(attr, ix ? ix.getX(j + 1) : j + 1);
    tri.c.fromBufferAttribute(attr, ix ? ix.getX(j + 2) : j + 2);
    tri.closestPointToPoint(p, near);
    const d = near.distanceToSquared(p);
    if (d >= best) continue;
    best = d;
    surface.copy(near);
  }
  if (!Number.isFinite(best)) return -1;
  out.set(surface.x, surface.y, surface.z, mesh.geometry.attributes.plateId.getX(0) + 1);
  return code & 7;
}

// One fresh dent per section, old scorch and wear are carried by the
// section-wide material. Misses, guard hits and decorative beams leave none.
export class ImpactMarks {
  constructor() {
    this.links = [];
    this.marks = Array.from({ length: 7 }, () => new Vector4(0, 0, 0, 0));
    this.hit = new Vector4();
    this.point = new Vector3();
    this.amount = this.cooldown = 0;
  }
  request(e) {
    if (!e.pos || e.guard || e.screen || !(e.amount > this.amount) || this.cooldown > 0) return;
    this.section = e.b?.section;
    this.point.copy(e.pos);
    this.amount = e.amount;
  }
  apply(uniforms, dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.amount) return;
    const zone = closestPlate(this.links, this.point, this.hit, this.section);
    if (zone >= 0) {
      // Encode the hit's scale below the integer chart id. No additional
      // sampler, draw or per-link material change on a normal impact.
      this.hit.w += Math.min(0.88, 0.21 + this.amount * 0.0014);
      this.marks[zone].copy(this.hit);
      (zone < 4 ? uniforms.glowA : uniforms.glowB).value.setComponent(zone & 3, 1.45);
    }
    this.amount = 0;
    this.cooldown = 0.084;
  }
}
