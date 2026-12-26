// Only the build's public, content-addressed files are routable. Neither the
// offline download, generated sidecars nor the account directory are served.
import { existsSync, readFileSync, readdirSync, statSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { pipeline } from 'node:stream';

const types = {
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  woff2: 'font/woff2',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  txt: 'text/plain; charset=utf-8',
  wasm: 'application/wasm',
  glb: 'model/gltf-binary',
  bin: 'application/octet-stream',
  mesh: 'application/octet-stream',
  gz: 'application/octet-stream'
};
function acceptsGzip(req) {
  return (req.headers['accept-encoding'] || '').split(',').some((value) => {
    const [name, ...opts] = value.trim().toLowerCase().split(';');
    return name.trim() === 'gzip' && !opts.some((o) => /^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(o));
  });
}
export function publicFiles(dir, override) {
  const index = join(dir, 'index.html'),
    web = !override && existsSync(index);
  const html = readFileSync(override || (web ? index : join(dir, '机动对战 · 离线PvE.html')));
  const tag = 'W/"' + createHash('sha256').update(html).digest('hex') + '"';
  const compressed = web ? gzipSync(html) : null;
  const assets = new Map(),
    folder = join(dir, 'assets');
  if (web) {
    const manifest = join(dir, 'site.json');
    const published = new Set(JSON.parse(readFileSync(manifest, 'utf8')));
    for (const file of readdirSync(folder, { withFileTypes: true })) {
      if (!published.has('assets/' + file.name)) continue;
      const m = /^[-.a-zA-Z0-9_]+-([A-Za-z0-9_]{8,64})\.([a-z0-9]+)$/.exec(file.name);
      if (!m || !file.isFile() || !Object.hasOwn(types, m[2])) continue;
      const path = join(folder, file.name),
        size = statSync(path).size;
      const packed = existsSync(path + '.gzip') ? statSync(path + '.gzip').size : 0;
      assets.set('/assets/' + file.name, { path, size, packed, type: types[m[2]], tag: 'W/"' + m[1] + '"' });
    }
    for (const name of published)
      if (!assets.has('/' + name)) throw Error('Missing or invalid published asset ' + name);
  }
  return (path, req, res) => {
    const entry = path === '/' || path === '/index.html' || path === '/arsenal/';
    const asset = assets.get(path);
    if (!entry && !asset) return false;
    const etag = entry ? tag : asset.tag;
    res.setHeader('Cache-Control', entry ? 'no-cache' : 'public, max-age=31536000, immutable');
    res.setHeader('ETag', etag);
    if (entry ? compressed : asset.packed) res.setHeader('Vary', 'Accept-Encoding');
    if (req.headers['if-none-match']?.split(',').some((t) => t.trim() === etag || t.trim() === '*')) {
      res.writeHead(304);
      res.end();
      return true;
    }
    const encoded = (entry ? compressed : asset.packed) && acceptsGzip(req);
    if (encoded) res.setHeader('Content-Encoding', 'gzip');
    const bytes = encoded ? compressed : html;
    res.writeHead(200, {
      'Content-Type': entry ? 'text/html; charset=utf-8' : asset.type,
      'Content-Length': entry ? bytes.length : encoded ? asset.packed : asset.size
    });
    if (req.method === 'HEAD') res.end();
    else if (entry) res.end(bytes);
    else
      pipeline(createReadStream(asset.path + (encoded ? '.gzip' : '')), res, (err) => {
        if (err && !res.destroyed) res.destroy();
      });
    return true;
  };
}
