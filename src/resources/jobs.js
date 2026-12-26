import { bytes, streaming } from './bytes.js';

// One decoder limits transient RAM on machines with a small memory budget.
// On error disable the worker for the page and retry with the portable loader.
let decoder,
  ticket = 0,
  unavailable = false,
  idle;
const tasks = new Map();
function stop() {
  decoder?.terminate();
  decoder = null;
}
function startDecoder() {
  if (!streaming || unavailable || typeof Worker === 'undefined' || decoder) return;
  try {
    decoder = new Worker(__ASSET_WORKER__, { type: 'module', name: 'Frame Clash • Assets' });
  } catch {
    unavailable = true;
    return;
  }
  decoder.onmessage = ({ data: { ticket, data, error } }) => {
    const task = tasks.get(ticket);
    if (!task) return;
    tasks.delete(ticket);
    clearTimeout(task.timeout);
    if (!tasks.size) idle = setTimeout(stop, 45000);
    if (error) task.reject(Error(error));
    else task.resolve(data);
  };
  decoder.onerror = decoder.onmessageerror = fail;
  idle = setTimeout(stop, 45000);
}
function send(kind, packed) {
  clearTimeout(idle);
  return new Promise((resolve, reject) => {
    const id = ++ticket;
    decoder.postMessage({ ticket: id, kind, packed }, [packed.buffer]);
    tasks.set(id, { resolve, reject, timeout: setTimeout(fail, 60000) });
  });
}
function fail() {
  unavailable = true;
  stop();
  for (const task of tasks.values()) {
    clearTimeout(task.timeout);
    task.reject(Error('Assets decoder unavailable'));
  }
  tasks.clear();
}
export async function decodeAsset(kind, source, fallback) {
  startDecoder();
  let data = await bytes(source);
  // A slow network may have outlived the decoder's idle lease.
  if (!decoder) startDecoder();
  if (decoder) {
    try {
      return await send(kind, data);
    } catch (error) {
      console.warn(kind === 'rig' ? '模型解码回退到主线程' : '音效解码回退到主线程', error);
      // Transfer moved ownership to the failed job. A cached read restores
      // just this packet. A malformed packet need not cancel unrelated jobs.
      if (!data.byteLength) data = await bytes(source);
    }
  }
  return fallback(data);
}
