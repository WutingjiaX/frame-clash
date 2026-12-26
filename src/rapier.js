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
// A failed ESM import can stay rejected for that URL for the life of a
// document. Only retry the download, never repeat world initialization.
let attempt = 0;
async function importEngine() {
  if (typeof __PHYSICS_URL__ === 'undefined') return import('@dimforge/rapier3d-compat');
  const url = __PHYSICS_URL__;
  const fetchModule = () => {
    const id = attempt++;
    return import(id ? url + '?retry=' + id : url);
  };
  try {
    return await fetchModule();
  } catch (error) {
    if (!navigator.onLine || !(error instanceof TypeError)) throw error;
    return fetchModule();
  }
}
export function physics() {
  return (task ??= importEngine()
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
