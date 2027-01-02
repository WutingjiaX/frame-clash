import { V, sat } from '../common.js';
import { physicsReady } from '../rapier.js';

// A hit time is a fraction of the supplied displacement, never world metres.
// Solid casts include the origin. The pilot damage anchor is defined below.
// Ranged and swept melee contacts share the same standing hurt capsule.
function hurtVolume(low, high) {
  return Object.freeze({ low, high, center: (high + low) / 2, halfHeight: (high - low) / 2, radius: 1.78 });
}
export const standing = hurtVolume(1.62, 6.32);
const prone = hurtVolume(.72, 3.82);
let query;
physicsReady((api) => {
  // Four immutable local frames, shared across matches. Query colliders
  // directly: they need neither a simulation step nor a broad-phase rebuild.
  const world = new api.World(V());
  const capsule = (spec) => ({
    collider: world.createCollider(api.ColliderDesc.capsule(spec.halfHeight, spec.radius)),
    radius: spec.radius
  });
  query = {
    world,
    box: world.createCollider(api.ColliderDesc.cuboid(1, 1, 1)),
    ball: world.createCollider(api.ColliderDesc.ball(1)),
    upright: capsule(standing),
    down: capsule(prone),
    ray: new api.Ray(V(), V())
  };
});

// Reject most misses in JS before crossing the WASM boundary. In a fleet
// battle one moving round can have hundreds of candidate surfaces.
function outside(a, b, x, y, z, rx, ry, rz) {
  return (
    x + rx < Math.min(a.x, b.x) || x - rx > Math.max(a.x, b.x) ||
    z + rz < Math.min(a.z, b.z) || z - rz > Math.max(a.z, b.z) ||
    y + ry < Math.min(a.y, b.y) || y - ry > Math.max(a.y, b.y)
  );
}
function cast(collider) {
  const t = collider.castRay(query.ray, 1, true);
  return t >= 0 && t <= 1 ? t : Infinity;
}
// The flight hull banks around its spine. Trace the swept shot in the
// pilot's local axes so the folded legs cannot be hit at standing height.
const localA=V(), localB=V();
function flightHit(from,to,a,r){
  const {x,y,z}=a.p, bound=5.7+r;
  if(outside(from,to,x,y+3.77,z,bound,bound,bound))return Infinity;
  const cy=Math.cos(a.yaw),sy=Math.sin(a.yaw),pitch=(a.pitch||0)*.83;
  const cp=Math.cos(pitch),sp=Math.sin(pitch);
  function project(p,out){
    const dx=p.x-x,dy=p.y-y-3.77,dz=p.z-z,along=dx*sy+dz*cy;
    return out.set(dx*cy-dz*sy,dy*cp-along*sp,dy*sp+along*cp);
  }
  project(from,localA);project(to,localB);
  return Math.min(ellipsoidHit(localA,localB,0,0,0,1.93+r,1.29+r,4.45+r),
                  ellipsoidHit(localA,localB,0,0,-.55,2.94+r,.6+r,2.05+r));
}
export function actorHit(from, to, a, padding = 0) {
  if(a.wr&&!a.down)return flightHit(from,to,a,padding);
  const down = a.fall > 0.08;
  const spec = down ? prone : standing;
  const r = spec.radius + padding, y = a.p.y + spec.center;
  if (outside(from, to, a.p.x, y, a.p.z, r, spec.halfHeight + r, r)) return Infinity;
  const part = down ? query.down : query.upright;
  // Minkowski expansion of a capsule by a spherical shot is another
  // capsule. Reuse its Rapier shape even for variable-width beam sweeps.
  if (part.radius !== r) {
    part.collider.setRadius(r);
    part.radius = r;
  }
  query.ray.origin.set(from.x - a.p.x, from.y - y, from.z - a.p.z);
  query.ray.dir.subVectors(to, from);
  if (!Number.isFinite(cast(part.collider))) return Infinity;
  // Rapier decides whether the sweep enters the hurt volume. Damage,
  // explosion origin and parries are timed to the closest approach to the
  // chassis axis (or end cap), as in the recorded 120 Hz combat rules.
  const { x: vx, y: vy, z: vz } = query.ray.dir;
  const dx = from.x - a.p.x, dy = from.y - a.p.y, dz = from.z - a.p.z;
  const { low, high } = spec;
  const flat = vx * vx + vz * vz;
  const t = sat(-(dx * vx + dz * vz) / (flat || 1)), h = dy + t * vy;
  return h < low || h > high
    ? sat(-(dx * vx + dz * vz + (dy - (h < low ? low : high)) * vy) / (flat + vy * vy || 1))
    : t;
}

// Scale an anisotropic proxy into its local unit box / sphere. Scaling the
// entire ray (including its direction) preserves the first contact fraction.
function localRay(a, b, x, y, z, rx, ry, rz) {
  query.ray.origin.set((a.x - x) / rx, (a.y - y) / ry, (a.z - z) / rz);
  query.ray.dir.set((b.x - a.x) / rx, (b.y - a.y) / ry, (b.z - a.z) / rz);
  return query.ray;
}
export function ellipsoidHit(a, b, x, y, z, rx, ry, rz) {
  if (outside(a, b, x, y, z, rx, ry, rz)) return Infinity;
  const ray = localRay(a, b, x, y, z, rx, ry, rz);
  const length2 = ray.dir.lengthSq();
  if (length2 <= 16) return cast(query.ball);
  // The f32 discriminant loses precision for a long shot grazing a small
  // turret. Centre a short interval on the closest approach in f64, then
  // let Rapier test that segment and map its time back to the original ray.
  const radius = 2 / Math.sqrt(length2);
  const start = Math.max(0, -ray.origin.dot(ray.dir) / length2 - radius);
  if (start >= 1) return Infinity;
  const span = Math.min(1 - start, 2 * radius);
  ray.origin.addScaledVector(ray.dir, start);
  ray.dir.multiplyScalar(span);
  return start + span * cast(query.ball);
}
export function sphereHit(a, b, center, r) {
  return ellipsoidHit(a, b, center.x, center.y, center.z, r, r, r);
}

export function boxHit(a, b, c, r = 0) {
  const x = (c.left + c.right) * 0.5, y = (c.h - 0.22) * 0.5, z = (c.near + c.far) * 0.5;
  const rx = (c.right - c.left) * 0.5 + r, ry = y + 0.22 + r, rz = (c.far - c.near) * 0.5 + r;
  if (outside(a, b, x, y, z, rx, ry, rz)) return Infinity;
  const ray = localRay(a, b, x, y, z, rx, ry, rz);
  const hit = query.box.castRayAndGetNormal(ray, 1, true);
  if (!hit) return Infinity;
  if (hit.timeOfImpact === 0) return 0;
  // Reconstruct the selected face in double precision before clipping a
  // long sight line. The raw f32 fraction can drift a network grid cell.
  const n = hit.normal;
  if (n.x) return ((n.x < 0 ? c.left - r : c.right + r) - a.x) / (b.x - a.x);
  if (n.y) return ((n.y < 0 ? -.22 - r : c.h + r) - a.y) / (b.y - a.y);
  return ((n.z < 0 ? c.near - r : c.far + r) - a.z) / (b.z - a.z);
}
