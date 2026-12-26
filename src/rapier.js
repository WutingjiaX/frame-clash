const streaming = typeof __STREAM__ !== 'undefined' && __STREAM__;

// The server and file build are ready before their first simulation. A web
// hangar needs no collision engine. Resolve this barrier before creating a room.
export let R, version;
let task;
const shapes = [];
export function physicsReady(fn) {
  if (R) fn(R);
  else shapes.push(fn);
}
export function physics() {
  return (task ??= import('@dimforge/rapier3d-compat')
    .then(async ({ default: api }) => {
      await api.init();
      R = api;
      version = api.version();
      for (const bind of shapes.splice(0)) bind(R);
    })
    .catch((error) => {
      task = null;
      throw error;
    }));
}
if (!streaming) await physics();
