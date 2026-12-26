// Offline imports are already byte arrays. Remote downloads share a single
// in-flight request. Consumers, not this cache, own the decoded resource.
export const streaming = typeof __STREAM__ !== 'undefined' && __STREAM__;
const requests = new Map(),
  watchers = new Set();
let transferred = 0;
export function watchDownloads(fn) {
  const start = transferred;
  const listener = () => fn(transferred - start, requests.size);
  watchers.add(listener);
  return () => watchers.delete(listener);
}
function report(delta = 0) {
  transferred += delta;
  for (const listener of watchers) listener();
}
async function download(url) {
  const ctrl = new AbortController();
  let timer;
  const reset = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctrl.abort(), 30000);
  };
  try {
    reset();
    const response = await fetch(url, { signal: ctrl.signal, credentials: 'same-origin' });
    if (!response.ok)
      throw Object.assign(new Error('HTTP ' + response.status + ' ' + url), { status: response.status });
    if (!response.body) {
      const raw = new Uint8Array(await response.arrayBuffer());
      report(raw.byteLength);
      return raw;
    }
    const stream = response.body.getReader();
    const size = response.headers.has('content-encoding') ? 0 : Number(response.headers.get('content-length'));
    const chunks = [],
      data = size > 0 && size <= 128 * 1024 * 1024 ? new Uint8Array(size) : null;
    let offset = 0;
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      if (data) data.set(value, offset);
      else chunks.push(value);
      offset += value.length;
      report(value.length);
      reset();
    }
    if (data && offset !== data.length) throw new Error('Incomplete response ' + url);
    if (data) return data;
    const buffer = new Uint8Array(offset);
    let at = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, at);
      at += chunk.length;
    }
    return buffer;
  } finally {
    clearTimeout(timer);
  }
}
export function bytes(source) {
  if (typeof source !== 'string') return Promise.resolve(source);
  const old = requests.get(source);
  if (old) return old.task;
  const r = {};
  requests.set(source, r);
  r.task = download(source)
    .catch((err) => {
      if (!navigator.onLine || err.status === 404) throw err;
      return download(source);
    })
    .finally(() => {
      requests.delete(source);
      report();
    });
  return r.task;
}
