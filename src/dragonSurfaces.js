// Smooth closed sections, curved enamel inlays and swept fins. All use the
// existing Parts vertex layout so a joint still costs just one draw.
import { T, V, TAU } from './common.js';

function surface(b, p, mat) {
  const rings = p.map((row) => row.map((v) => b.pt(...v)));
  const cols = rings[0].length,
    rows = rings.length;
  const centre = (ring) => ring.reduce((s, x) => s.add(x), V()).multiplyScalar(1 / ring.length);
  const center = rings.map(centre);
  const start = b.positions.length / 3;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const v = rings[i][j];
      const u = rings[i][(j + 1) % cols].clone().sub(rings[i][(j + cols - 1) % cols]);
      const d = rings[Math.min(i + 1, rows - 1)][j].clone().sub(rings[Math.max(i - 1, 0)][j]);
      const n = u.cross(d).normalize();
      const outward = v.clone().sub(center[i]);
      if (n.dot(outward) < 0) n.negate();
      if (n.lengthSq() < 0.1) n.copy(outward).normalize();
      b.positions.push(v.x, v.y, v.z);
      b.normals.push(n.x, n.y, n.z);
      b.colors.push(...mat.c);
      b.fins.push(...mat.p);
    }
  for (let i = 1; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const k = (j + 1) % cols,
        o = start + (i - 1) * cols,
        a = o + j,
        c = o + k;
      const e = rings[i - 1][j],
        n = rings[i - 1][k].clone().sub(e).cross(rings[i][j].clone().sub(e));
      if (n.dot(e.clone().sub(center[i - 1])) < 0) b.indices.push(a, a + cols, c, c, a + cols, c + cols);
      else b.indices.push(a, c, a + cols, c, c + cols, a + cols);
    }
  b.face(rings[0], mat, center[1]);
  b.face(rings[rows - 1], mat, center[rows - 2]);
}

// Rows are [height, width radius, depth radius, depth offset, lateral offset].
// Equal angular samples across adjacent profiles keep curvature continuous.
export function section(b, rows, m, n = 28, axis = 'y', exp = 1) {
  const coord = (v) => Math.sign(v) * Math.pow(Math.abs(v), exp);
  const p = rows.map(([y, w, d, z = 0, x = 0]) =>
    Array.from({ length: n }, (_, j) => {
      const a = (j * TAU) / n,
        X = x + w * coord(Math.cos(a)),
        Z = z + d * coord(Math.sin(a));
      return axis === 'z' ? [X, Z, y] : axis === 'x' ? [y, X, Z] : [X, y, Z];
    })
  );
  surface(b, p, m);
}
export function dome(b, x, y, z, w, h, d, m, n = 24, k = 12) {
  n = Math.round(n * 1.32);
  k = Math.round(k * 1.253);
  const p = Array.from({ length: k + 1 }, (_, i) => {
    const a = (Math.PI * (i + 0.012)) / (k + 0.024),
      r = Math.sin(a);
    return [y - h * Math.cos(a), r * w, r * d, z, x];
  });
  section(b, p, m, n);
}

// Sweep a hollow-looking curved ridge with elliptic cross sections. The
// minor radius follows depth so the gold quills can turn in profile.
export function quill(b, path, m, segments = 14, n = 12, depth = [0, 0, 1]) {
  segments = Math.ceil(segments * 1.25);
  n = Math.ceil(n * 1.26);
  const c = new T.CatmullRomCurve3(
    path.map((p) => V(...p.slice(0, 3))),
    false,
    'catmullrom',
    0.46
  );
  const p = Array.from({ length: segments + 1 }, (_, i) => {
    const t = i / segments,
      x = c.getPoint(t),
      dir = c.getTangent(t),
      s = t * (path.length - 1),
      j = Math.min(path.length - 2, Math.floor(s));
    const a = path[j],
      u = path[j + 1],
      f = s - j,
      r = Math.max(0.003, a[3] * (1 - f) + u[3] * f);
    const d = Math.max(0.003, (a[4] ?? a[3]) * (1 - f) + (u[4] ?? u[3]) * f);
    const ortho = V(...depth).cross(dir);
    if (ortho.lengthSq() < 1e-6) ortho.set(1, 0, 0);
    ortho.normalize();
    const deep = dir.clone().cross(ortho).normalize();
    return Array.from({ length: n }, (_, k) => {
      const theta = (k * TAU) / n;
      return x
        .clone()
        .addScaledVector(ortho, r * Math.cos(theta))
        .addScaledVector(deep, d * Math.sin(theta))
        .toArray();
    });
  });
  surface(b, p, m);
}

// Quadratic paths are sampled before triangulation. Concave notches and
// heraldic silhouettes cannot be triangulated with a fan around one vertex.
function contour(points, steps = 7) {
  const p = [points[0]];
  for (const row of points.slice(1)) {
    if (row.length === 2) {
      p.push(row);
      continue;
    }
    const [x, y] = p.at(-1);
    for (let k = 1; k <= steps; k++) {
      const t = k / steps,
        s = 1 - t;
      p.push([s * s * x + 2 * s * t * row[0] + t * t * row[2], s * s * y + 2 * s * t * row[1] + t * t * row[3]]);
    }
  }
  if (Math.hypot(p.at(-1)[0] - p[0][0], p.at(-1)[1] - p[0][1]) < 1e-6) p.pop();
  return p;
}
export function badge(b, path, z, m, thickness = 0.06, steps = 6) {
  const p = contour(path, steps);
  const poly = p.map(([x, y]) => new T.Vector2(x, y));
  const F = p.map(([x, y]) => b.pt(x, y, typeof z === 'number' ? z : z(x, y)));
  const B = p.map(([x, y]) => b.pt(x, y, (typeof z === 'number' ? z : z(x, y)) - thickness));
  const index = T.ShapeUtils.triangulateShape(poly, []);
  for (const [a, c, d] of index) {
    b.face([F[a], F[c], F[d]], m, B[a]);
    b.face([B[a], B[c], B[d]], m, F[a]);
  }
  const reverse = T.ShapeUtils.isClockWise(poly);
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length;
    const arr = [B[i], B[j], F[j], F[i]];
    if (reverse) arr.reverse();
    b.face(arr, m);
  }
}

// A wing panel has a sculpted top, undercut and rolled edge. Rows run
// across its span. Each one records x, lower y, upper y, z and camber.
export function vane(b, rows, m, n = 20) {
  const p = rows.map(([x, lo, hi, z, r]) =>
    Array.from({ length: n }, (_, j) => {
      const a = (TAU * j) / n,
        t = 0.5 + 0.5 * Math.cos(a);
      return [x, lo + (hi - lo) * t, z + r * Math.sin(a) * (0.95 + t * 0.1)];
    })
  );
  surface(b, p, m);
}

// Convex plates flow between authored contour stations. The ridge at the
// centre catches the hangar lights even when the head faces the camera.
export function crown(b, rows, m, n = 42) {
  n = Math.round(n * 1.68);
  const p = rows.map(([y, w, z, back, slope = 0, peak = 0]) =>
    Array.from({ length: n }, (_, j) => {
      const a = (TAU * j) / n,
        t = Math.cos(a),
        u = Math.abs(t),
        v = Math.sin(a);
      return [t * w, y + slope * u, (z + back) * 0.5 + v * (z - back) * 0.5 - peak * u];
    })
  );
  surface(b, p, m);
}
export function torus(b, x, y, z, r, w, m, n = 40, k = 10) {
  const p = Array.from({ length: k + 1 }, (_, i) => {
    const a = (TAU * i) / k;
    return Array.from({ length: n }, (_, j) => {
      const q = (TAU * j) / n;
      return [x + (r + w * Math.cos(a)) * Math.cos(q), y + (r + w * Math.cos(a)) * Math.sin(q), z + w * Math.sin(a)];
    });
  });
  // Inner wall has inward normals, so use the centreline of the torus.
  const start = b.positions.length / 3;
  for (let i = 0; i <= k; i++)
    for (let j = 0; j < n; j++) {
      const q = (TAU * j) / n,
        v = b.pt(...p[i][j]),
        normal = v
          .clone()
          .sub(b.pt(x + r * Math.cos(q), y + r * Math.sin(q), z))
          .normalize();
      b.positions.push(...v.toArray());
      b.normals.push(...normal.toArray());
      b.colors.push(...m.c);
      b.fins.push(...m.p);
      if (i > 0) {
        const a = start + (i - 1) * n + j,
          c = start + (i - 1) * n + ((j + 1) % n);
        b.indices.push(...(b.rev ? [a, a + n, c, c, a + n, c + n] : [a, c, a + n, c, c + n, a + n]));
      }
    }
}
