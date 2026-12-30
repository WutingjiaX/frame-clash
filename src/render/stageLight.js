import { Color, Vector3, Vector4 } from 'three';

// Wide emitters for reflections too sharp for the small PMREM. RGB is
// linear luminance, A selects the shape (strip light, horizon, planet).
const bank = (sky, energy, shape, deck, bounce, strip) => {
  const radiance = new Color(sky).multiplyScalar(energy);
  const ground = new Color(deck).multiplyScalar(bounce);
  return {
    sky: new Vector4(radiance.r, radiance.g, radiance.b, shape),
    ground: new Vector4(ground.r, ground.g, ground.b, strip)
  };
};
const booth = bank(0xc3defa, 2.32, 1, 0xffd298, 1.35, 1);
const stages = [
  bank(0xc9e4fc, 1.97, 0.29, 0x8ea8c4, 0.72, 0.32), // exposed harbour
  bank(0xffe6c2, 1.64, 0.12, 0xff9452, 1.02, 0.15), // dusty canyon
  bank(0x78caff, 2.45, 0.68, 0xfd8a4c, 0.89, 0.9), // night floodlights
  bank(0x799bff, 1.52, 0, 0xff9446, 0.54, 0) // Jupiter
];
const earth = bank(0x91cfff, 1.71, 0, 0x659dff, 0.85, 0);
const uniforms = {
  skyBank: { value: booth.sky },
  deckBank: { value: booth.ground },
  keyAxis: { value: new Vector3(-0.5, 0.7, 0.5).normalize() },
  surfaceTier: { value: 2 }
};

export function selectStage(terrain) {
  const band = terrain.lobby
    ? booth
    : terrain.idx === 3 && terrain.sky.material.uniforms.uEarthOrbit.value
      ? earth
      : stages[terrain.idx] || booth;
  uniforms.skyBank.value = band.sky;
  uniforms.deckBank.value = band.ground;
  uniforms.keyAxis.value.copy(terrain.sunDir);
  uniforms.surfaceTier.value = terrain.tier ?? (terrain.renderer.shadowMap.enabled ? 2 : 0);
}
export function stageShader(shader) {
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader =
    'uniform vec4 skyBank,deckBank; uniform vec3 keyAxis; uniform float surfaceTier;\n' + shader.fragmentShader;
}
