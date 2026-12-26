import { Vector3 } from 'three';

const right = new Vector3(),
  up = new Vector3(),
  aim = new Vector3();

// Quantise in the light's own texel grid. Rounding the three world axes
// independently causes the shadow edge to swim with every camera movement.
export function aimSun(sun, direction, focus) {
  const { camera, mapSize } = sun.shadow;
  aim.copy(direction).normalize();
  right.crossVectors(camera.up, aim);
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  right.normalize();
  up.crossVectors(aim, right);
  const tx = (camera.right - camera.left) / mapSize.width;
  const ty = (camera.top - camera.bottom) / mapSize.height;
  const x = right.dot(focus),
    y = up.dot(focus);
  sun.target.position
    .copy(focus)
    .addScaledVector(right, Math.round(x / tx) * tx - x)
    .addScaledVector(up, Math.round(y / ty) * ty - y);
  sun.position.copy(sun.target.position).addScaledVector(aim, 123);
}
