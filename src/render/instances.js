import { DynamicDrawUsage } from 'three';

// The front of each pool is rebuilt every frame. Three uploads the entire
// backing array if the range is empty, including thousands of inactive slots.
// Clear any unconsumed ranges from a pass that was hidden or culled.
export function updatePrefix(attribute, count) {
  if (!attribute || count <= 0) return;
  attribute.clearUpdateRanges();
  if (count < attribute.count) attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
export function flushInstances(mesh) {
  const count = mesh.count;
  mesh.visible = count > 0;
  if (!count) return;
  if (mesh.instanceColor?.version === 0) mesh.instanceColor.setUsage(DynamicDrawUsage);
  updatePrefix(mesh.instanceMatrix, count);
  updatePrefix(mesh.instanceColor, count);
  updatePrefix(mesh.geometry.attributes.fade, count);
}
