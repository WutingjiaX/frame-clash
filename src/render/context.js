import { invalidateProbes } from '../reflections.js';

// On loss, the browser discards GPU storage. Notify Three while the OLD
// context is still current so it removes its resource disposal listeners.
// Retain the CPU attributes, textures, pose, camera and simulation for reuse.
export function releaseContext(app) {
  app.world.collect();
  const { renderer, optics } = app,
    resources = new Set();
  const collect = (o) => {
    if (!o || resources.has(o)) return;
    resources.add(o);
    if (o.isMaterial) {
      for (const t of Object.values(o)) if (t?.isTexture && !t.isRenderTargetTexture) collect(t);
      for (const u of Object.values(o.uniforms || {}))
        if (u.value?.isTexture && !u.value.isRenderTargetTexture) collect(u.value);
    }
  };
  for (const scene of [app.lobbyLand?.scene, app.land?.scene, app.cockpit.interior, optics.quad]) {
    scene?.traverse((o) => {
      if (o.isInstancedMesh) collect(o);
      if (o.geometry) {
        collect(o.geometry);
        for (const g of o.geometry.userData.pool?.geometry || []) collect(g);
      }
      if (Array.isArray(o.material)) o.material.forEach(collect);
      else collect(o.material);
      collect(o.customDepthMaterial);
      collect(o.shadow?.map);
    });
  }
  for (const record of app.fx?.rigs.values() || []) {
    collect(record.batch?.palette);
    for (const part of record.partsLOD || []) part.variants.forEach(collect);
  }
  for (const target of [
    optics.blur,
    optics.mix,
    optics.color,
    optics.small,
    optics.wide,
    optics.emission,
    optics.simple,
    app.land?.mirror?.rt
  ])
    collect(target);
  renderer.renderLists.dispose();
  for (const item of resources) item.dispose();
  invalidateProbes(renderer);
}
