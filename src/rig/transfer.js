// Travel in chest space, not hand space: once released, a rifle must not
// follow a rotating sword wrist. Transfer the actual mesh and its
// sockets to a temporary pivot. Restore the grip before the next shot.
import { T, V, sat, smoothstep } from '../common.js';
const Q = () => new T.Quaternion();
const q = Q(),
  toChest = Q();
function tracks(r) {
  const out = [];
  for (const l of r.arms) {
    const node = r.docked && l.s < 0 ? r.parts.magnum : l.gunRoot;
    if (!node || ((r.impulse || r.pt) && l.s > 0) || r.custom) continue;
    out.push({
      node,
      s: l.s,
      last: V(),
      lastQ: Q(),
      start: V(),
      startQ: Q(),
      target: V(l.s * (r.sf ? 1.43 : 1.21), -0.62, -1.06),
      rack: Q().setFromEuler(new T.Euler(1.51, 0, -0.13 * l.s)),
      u: 1
    });
  }
  return out;
}
function returnToHand(w) {
  if (!w.carrier?.visible) return;
  w.node.add(...w.parts);
  w.carrier.visible = false;
}
export function clearTransfer(p) {
  for (const w of p.travel || []) {
    returnToHand(w);
    w.carrier?.removeFromParent();
  }
}
export function transferWeapons(r, p, a, dt) {
  const tracksNow = (p.travel ??= tracks(r));
  if (!tracksNow.length) return;
  const body = r.body;
  let ready = false;
  for (const w of tracksNow) {
    const { node, s } = w;
    const dock = !node.visible;
    if (w.dock == null) w.dock = dock;
    if (w.dock !== dock) {
      w.start.copy(w.last);
      w.startQ.copy(w.lastQ);
      w.u = 0;
      w.dock = dock;
    }
    // Return before the next actual shot, even after a cancelled combo.
    const h = a.act;
    const hurry = !dock && (h?.rx === 0 ? h.ignite - h.t : p.move === 'J' && a.fired ? 0 : 1);
    const draw =
      h?.kind === 'slash' || h?.kind === 'thrust' ? Math.min(0.155, h.len * (h.contact ?? 0.4) * 0.74) : 0.16;
    w.u = sat(w.u + dt / (dock ? draw : 0.19));
    if (!dock) w.u = Math.max(w.u, 1 - sat(hurry / 0.15));

    if (!dock && w.u === 1) {
      // Only evaluate the hierarchy on a transfer. The previous grip is
      // reconstructed from its local transform on the next release.
      returnToHand(w);
      w.inHand = true;
      continue;
    }
    if (!ready) {
      body.updateWorldMatrix(true, false);
      body.getWorldQuaternion(toChest).invert();
      ready = true;
    }
    if (w.inHand) {
      // Hand at the first frame of the draw, before the swing accelerates.
      body.worldToLocal(node.getWorldPosition(w.start));
      w.startQ.copy(toChest).multiply(node.getWorldQuaternion(q));
      w.inHand = false;
    }
    if (dock && r.docked) {
      body.worldToLocal(r.docked.getWorldPosition(w.target));
      w.rack.copy(toChest).multiply(r.docked.getWorldQuaternion(q));
      if (w.u === 1) {
        returnToHand(w);
        w.last.copy(w.target);
        w.lastQ.copy(w.rack);
        continue;
      }
      r.docked.visible = false;
    }
    if (dock) {
      w.last.copy(w.target);
      w.lastQ.copy(w.rack);
    } else {
      body.worldToLocal(node.getWorldPosition(w.last));
      w.lastQ.copy(toChest).multiply(node.getWorldQuaternion(q));
    }
    const u = smoothstep(w.u, 0, 1);
    const arc = Math.sin(u * Math.PI);
    w.last.lerp(w.start, 1 - u);
    w.last.x += s * arc * 1.04;
    w.last.y += arc * 0.54;
    w.lastQ.slerp(w.startQ, 1 - u);
    if (!w.carrier) {
      w.carrier = new T.Group();
      w.parts = node.children.slice();
      body.add(w.carrier);
      w.carrier.visible = false;
    }
    if (!w.carrier.visible) w.carrier.add(...w.parts);
    node.visible = false;
    w.carrier.visible = true;
    w.carrier.position.copy(w.last);
    w.carrier.quaternion.copy(w.lastQ);
    w.carrier.scale.copy(node.scale);
  }
}
