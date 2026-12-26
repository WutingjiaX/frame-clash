import { T } from './common.js';
import { gunzipSync } from 'fflate';
import { bytes } from './resources/bytes.js';
import { probeWidth as width, probeHeight as height, probeBytes as length, probeCount } from './resources/probes.js';
import source from '../assets/foundry/light.rgbm.gz';

// Each environment uses a probe from its own Blender scene, filtered once by
// roughness. A weak key keeps the cache local to the lifetime of a renderer.
const caches = new WeakMap();
const planes = [];
function probesFor(renderer) {
  let probes = caches.get(renderer);
  if (!probes) {
    // Keep the generator's shader programs and ping-pong buffers alive
    // across sky changes. Release them together with their WebGL context.
    probes = { pm: new T.PMREMGenerator(renderer), cache: [] };
    caches.set(renderer, probes);
  }
  return probes;
}
export async function prepareProbe(id) {
  if (id == null || planes[id] || !Array.isArray(source)) return;
  const data = gunzipSync(await bytes(source[id]));
  if (data.length !== length) throw Error('Incomplete environment probe ' + id);
  planes[id] = data;
}
function probe(id) {
  if (!Array.isArray(source) && !planes.length) {
    const strip = gunzipSync(source);
    if (strip.length !== probeCount * length) throw Error('Incomplete environment probes');
    for (let i = 0; i < probeCount; i++) planes[i] = strip.subarray(i * length, (i + 1) * length);
  }
  if (!planes[id]) throw Error('Environment probe not prepared ' + id);
  return planes[id];
}
export function reflectEnv(renderer, id) {
  const { pm, cache } = probesFor(renderer);
  if (!cache[id]) {
    const probes = probe(id);
    const values = new Uint16Array(length);
    for (let i = 0; i < length; i += 4) {
      const j = i,
        k = probes[j + 3] * (8 / (255 * 255));
      for (let offset = 0; offset < 3; offset++) values[i + offset] = T.DataUtils.toHalfFloat(probes[j + offset] * k);
      values[i + 3] = 0x3c00;
    }
    const t = new T.DataTexture(values, width, height, T.RGBAFormat, T.HalfFloatType);
    t.mapping = T.EquirectangularReflectionMapping;
    t.colorSpace = T.LinearSRGBColorSpace;
    t.magFilter = t.minFilter = T.LinearFilter;
    t.needsUpdate = true;
    try {
      cache[id] = pm.fromEquirectangular(t);
    } finally {
      t.dispose();
    }
  }
  return cache[id].texture;
}

// Capture the same planet, horizon, clouds and sun used by the live sky.
// Use a second mesh to leave the camera-relative sky in its original scene.
// Only the two background variants are baked. Moving ships stay out of the
// probe, so the six cube faces never need to be redrawn during a battle.
export function orbitalEnv(renderer, sky) {
  const { uEarthOrbit, uTime, uLean } = sky.material.uniforms;
  const id = probeCount + Number(uEarthOrbit.value);
  const { pm, cache } = probesFor(renderer);
  if (!cache[id]) {
    const scene = new T.Scene();
    const dome = new T.Mesh(sky.geometry, sky.material);
    dome.frustumCulled = false;
    scene.add(dome);
    // Draw the dome directly. PMREM.fromScene also compiles and immediately
    // discards a background box for each sky, even when the dome covers it.
    const cube = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType, depthBuffer: false });
    const camera = new T.CubeCamera(0.1, 1600, cube);
    const clock = uTime.value,
      lean = uLean.value;
    try {
      uTime.value = 0;
      uLean.value = false;
      camera.update(renderer, scene);
      cache[id] = pm.fromCubemap(cube.texture);
    } finally {
      uTime.value = clock;
      uLean.value = lean;
      cube.dispose();
    }
  }
  return cache[id].texture;
}

// Render targets only exist on the GPU. They cannot be re-uploaded from a
// retained image like normal textures after the browser restores a context.
export function invalidateProbes(renderer) {
  const previous = caches.get(renderer);
  caches.delete(renderer);
  if (!previous) return;
  previous.pm.dispose();
  for (const target of previous.cache) target?.dispose();
}
