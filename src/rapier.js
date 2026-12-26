// A single embedded WASM module serves both the local battle and Node rooms.
// Top-level await also covers command-line simulations and the offline build.
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
export const R=RAPIER;
export const version=R.version();
