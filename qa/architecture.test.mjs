import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, request } from 'node:http';
import { gzipSync, gunzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { build } from 'esbuild';
import { publicFiles } from '../server/web.mjs';
import { updatePrefix, flushInstances } from '../src/render/instances.js';
import { aimSun } from '../src/render/sun.js';
import { FrameBudget, GpuClock } from '../src/render/budget.js';
import { distanceTier, addLevels, supportsLevels } from '../src/render/levels.js';
import { selectedSlot } from '../src/runtime/selection.js';
import { chassis, slots, battlefield, hangarAssets } from '../src/resources/catalog.js';
import { roomConfig, fleetPilots, formation } from '../src/formation.js';
import { modes, sorties, watchMode, watchFormats, ARMADA, RAID } from '../src/content/modes.js';
import { createMatch } from '../src/simulation/create.js';
import {
  RANGER,
  SIEGE,
  RAPTOR,
  HINU,
  CLERK,
  handlingFor,
  tacticsFor,
  poseFor,
  units,
  SF,
  SI,
  WATARU,
  PT30,
  MARK42,
  XFRAME
} from '../src/content/roster.js';
import { exportRig, importRig } from '../src/resources/geometry.js';
import { platePool } from '../src/resources/plates.js';
import { encodeGeometry } from '../build/geometry.mjs';
import { decodePacket } from '../src/resources/packet.js';
import { bytes } from '../src/resources/bytes.js';
import * as T from 'three';

test('the shipped source graph has no static cycles or server-to-presentation dependencies', async () => {
  const {
    metafile: { inputs }
  } = await build({
    entryPoints: ['src/main.js', 'src/resources/decode.worker.js', 'server/http.mjs'],
    platform: 'node',
    bundle: true,
    packages: 'external',
    metafile: true,
    format: 'esm',
    write: false,
    outdir: 'out',
    loader: Object.fromEntries(['wasm', 'webp', 'mp3', 'png', 'glb', 'gz'].map((ext) => ['.' + ext, 'file']))
  });
  function walk(root, all, guard, seen, stack = []) {
    assert.ok(!stack.includes(root), 'cycle ' + stack.concat(root).join(' -> '));
    if (seen.has(root)) return;
    seen.add(root);
    guard(root);
    for (const dep of inputs[root].imports) {
      if (!dep.external && (all || dep.kind !== 'dynamic-import'))
        walk(dep.path, all, guard, seen, all ? [] : stack.concat(root));
    }
  }
  const seen = new Set();
  for (const file of Object.keys(inputs)) walk(file, false, () => {}, seen);
  const pure = (path) =>
    assert.doesNotMatch(
      path,
      /^(assets|src\/(render|runtime|resources|hud|fx|rig|ui))\/|^src\/(main|screens|online|terrain|optics|frame|hud|effects|audio)\.js$/
    );
  for (const start of ['server/http.mjs', 'src/battle.js', 'src/protocol/snapshot.js'])
    walk(start, true, pure, new Set());
  walk('src/main.js', true, (path) => assert.ok(!path.startsWith('server/')), new Set());
  const initial = new Set();
  walk('src/main.js', false, () => {}, initial);
  for (const deferred of ['src/local.js', 'src/rigid.js', 'src/resources/packet.js'])
    assert.ok(!initial.has(deferred), deferred + ' entered the startup graph');
});

test('the existing slot identities and their URL aliases are stable', () => {
  assert.deepEqual(
    units.slice(0, 11).map((u) => u.code),
    ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'X', 'H', 'I', 'J']
  );
  assert.equal(chassis.length, units.length);
  assert.deepEqual(
    [RANGER, SIEGE, RAPTOR, HINU, MARK42, CLERK, PT30, XFRAME, SF, SI, WATARU],
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  );
  assert.equal(new Set(units.map((u) => u.code)).size, units.length);
  for (const [id, entry] of chassis.entries()) {
    const kits = hangarAssets(id, false);
    assert.ok(kits.includes('dock'));
    assert.ok(!kits.includes('modules'));
    assert.ok(hangarAssets(id, true).includes('modules'));
    assert.ok(units[id].moves.length >= 5);
    for (const resolve of [handlingFor, tacticsFor, poseFor]) {
      const fields = resolve(id);
      for (const k of Object.keys(resolve(0))) assert.ok(Number.isFinite(fields[k]), id + ' ' + k);
    }
    for (const name of entry.aliases || [])
      assert.equal(selectedSlot(slots, new URLSearchParams({ unit: name.toUpperCase() }), 0), id);
  }
  const pick = (query, stored = 1) => selectedSlot(slots, new URLSearchParams(query), stored);
  assert.equal(pick(''), SIEGE);
  assert.equal(pick('unit=missing', -1), RANGER);
  assert.equal(pick('unit=missing', 999), units.length - 1);
  assert.equal(pick('view=xframe&unit=hinu'), XFRAME);
  assert.equal(pick('view=motion&unit=I'), SI);
  assert.equal(pick('view=motion&unit=strike+freedom'), SF);
  assert.equal(pick('view=loadout&unit=hinu&frame=9'), SI);
  assert.equal(pick('view=loadout&frame=__proto__'), SIEGE);
  const eight = battlefield({ ids: [8, 8, 3, 6, 8, 1, 9, 10], map: 3 });
  assert.ok(eight.kits.includes('fleet') && !eight.kits.includes('terrain'));
  assert.equal(eight.kits.length, new Set(eight.kits).size);
  assert.equal(eight.pilots.length, 6);
  assert.ok(eight.kits.includes('hardware') && !eight.kits.includes('modules'));
  const fitted = battlefield({ ids: [8, 3], map: 0, mounted: true });
  assert.ok(fitted.kits.includes('modules') && !fitted.kits.includes('hardware'));
  const story = battlefield({ ids: [9], map: 3, campaign: true });
  for (const key of ['chronicle', 'terrain', 'pilot_ranger', 'pilot_siege', 'pilot_raptor', 'fleet', 'impulse'])
    assert.ok(story.kits.includes(key));
  assert.equal(battlefield({ ids: [6], mode: 7, map: 0, boss: 0 }).boss, 0);
  assert.equal(battlefield({ ids: [6], mode: 7, map: 0, boss: 1 }).boss, 1);
});

test('frame pacing ignores spikes, suspended tabs and CPU-only stalls, recovers gradually', () => {
  const b = new FrameBudget();
  function run(n, ms, gpuMs) {
    for (let i = 0; i < n; i++) b.sample(ms / 1e3, true, gpuMs);
  }
  run(80, 16);
  run(2, 83);
  run(240, 16);
  run(100, 400);
  assert.equal(b.scale, 1);
  run(188, 28, 5);
  assert.equal(b.scale, 1);
  run(164, 29, 26);
  assert.ok(b.scale < 1);
  const min = b.scale;
  run(72, 14, 7);
  assert.equal(b.scale, min);
  run(425, 14, 7);
  assert.ok(b.scale > min && b.scale < 1);
  b.sample(0.016, false);
  assert.equal(b.scale, 1);
});

test('GPU time and outstanding driver queries are retired between matches', () => {
  const log = [];
  const gl = {
    getExtension: () => ({ TIME_ELAPSED_EXT: 1 }),
    createQuery: () => ({ id: 1 }),
    beginQuery() {
      log.push('begin');
    },
    endQuery() {
      log.push('end');
    },
    deleteQuery(q) {
      log.push('release ' + q.id);
    }
  };
  const clock = new GpuClock({ getContext: () => gl });
  for (let i = 0; i < 8; i++) clock.begin();
  clock.ms = 24;
  clock.reset();
  clock.reset();
  assert.deepEqual(log, ['begin', 'end', 'release 1']);
  assert.equal(clock.ms, 0);
  assert.equal(clock.query, null);
});

test('geometry tiers share positions, keep their bounds and do not oscillate near thresholds', () => {
  const g = new T.BoxGeometry();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const ids = g.index.array.slice(0, 18);
  addLevels(g, [ids, null]);
  assert.ok(supportsLevels(g));
  assert.equal(g.index.count, 36);
  assert.equal(distanceTier(300, 1, 2), 0);
  assert.equal(distanceTier(260, 0, 2), 0);
  assert.equal(distanceTier(260, 1, 2), 1);
  assert.equal(distanceTier(53, 1, 2), 2);
  assert.equal(distanceTier(126, 2, 0), 2);
  assert.equal(distanceTier(135, 2, 1), 1);
});

test('compiled packets round-trip animation, hardpoints and shared vertex views', async () => {
  const geometry = new T.SphereGeometry(1, 24, 12);
  const part = (name) => ({
    name,
    parent: null,
    geometry,
    position: new T.Vector3(1, 2, 3),
    quaternion: new T.Quaternion(),
    scale: new T.Vector3(1, 1, 1)
  });
  const track = new T.VectorKeyframeTrack('a.position', [0, 1], [1, 2, 3, 4, 5, 6]);
  const input = {
    nodes: new Map([
      ['a', part('a')],
      ['b', { ...part('b'), parent: 'a' }]
    ]),
    animations: [new T.AnimationClip('move', 1, [track])],
    batchable: true
  };
  const { data } = exportRig(input);
  assert.equal(data.meshes.length, 1);
  data.meshes[0].lods = [geometry.index.array.slice(0, 72), null];
  await MeshoptEncoder.ready;
  const packet = encodeGeometry(data);
  const wire = await decodePacket(packet);
  const payload = structuredClone(wire.data, { transfer: wire.buffers });
  const { nodes, animations } = importRig(payload);
  assert.equal(nodes.get('b').parent, 'a');
  assert.equal(nodes.get('a').geometry, nodes.get('b').geometry);
  assert.equal(nodes.get('a').geometry.attributes.position.array.buffer, payload.pool.attributes[0][1][0].buffer);
  assert.deepEqual(nodes.get('b').geometry.index.array, geometry.index.array);
  assert.deepEqual(animations[0].tracks[0].values, track.values);
  assert.deepEqual(
    payload.pool.tiers.map((i) => i.length),
    [geometry.index.count, 72, 72]
  );
  assert.equal(platePool([]), null);
  await assert.rejects(decodePacket(packet.subarray(0, 30)));
});

test('packed fields preserve typed attributes, signed zeros and out-of-grid data', async () => {
  await MeshoptEncoder.ready;
  const seq = (n, fn) => Float32Array.from({ length: n }, (_, i) => fn(i));
  const mesh = (position, normal, color, finish) => ({
    index: [new Uint16Array([0, 1, 2]), 1, false],
    attributes: [
      ['position', [position, 3, false]],
      ['normal', [normal, 3, false]],
      ['color', [color, 3, false]],
      ['finish', [finish, 4, false]]
    ],
    lods: [null, null]
  });
  const data = {
    links: [],
    clips: [],
    meshes: [
      mesh(
        seq(303, (i) => (i === 0 ? -0 : (i - 190) / 65536)),
        seq(303, (i) => (i === 0 ? -0 : (i - 70) / 8192)),
        seq(303, (i) => (i % 2 === 0 ? -0 : 0)),
        seq(404, (i) => (i % 17) / 16)
      ),
      mesh(
        seq(300, (i) => (i === 20 ? -32768 : Math.PI)),
        seq(300, (i) => (i === 0 ? 20 : 1)),
        seq(300, (i) => i / 299),
        seq(400, (i) => (i % 257) / 256)
      ),
      mesh(
        seq(1200, (i) => (i - 600) / 65536),
        seq(1200, (i) => (i - 600) / 8192),
        seq(1200, (i) => (i % 3) / 7),
        seq(1600, (i) => i % 4)
      )
    ]
  };
  const packet = encodeGeometry(data);
  const fields = gunzipSync(packet.subarray(4));
  const table = JSON.parse(fields.subarray(4, 4 + fields.readUInt32LE(0)));
  const [a, b, c] = table.meshes.map((m) => m.attributes.map(([, [f]]) => f));
  assert.deepEqual(
    a.map((f) => f.arrayType),
    ['Int32Array', 'Int16Array', 'Uint8Array', 'Uint8Array']
  );
  assert.deepEqual(
    b.map((f) => f.arrayType),
    ['Float32Array', 'Float32Array', 'Float32Array', 'Float32Array']
  );
  assert.ok(c.every((f) => f.encoded > 0));
  assert.deepEqual((await decodePacket(packet)).data, data);
});

test('concurrent radio and scene downloads queue before starting and release slots on failure or body completion', async t => {
  const requests = new Map();
  t.mock.method(globalThis, 'fetch', url => {
    const response = Promise.withResolvers();
    requests.set(url, response);
    return response.promise;
  });
  const names = ['voice', 'radio', 'model', 'pilot', 'map', 'cockpit', 'fleet'];
  const loads = names.map(bytes);
  assert.deepEqual([...requests.keys()], names.slice(0, 4));
  assert.equal(bytes('fleet'), loads.at(-1), 'deduplicate while queued');
  const body = Promise.withResolvers();
  requests.get('voice').resolve({ ok: true, arrayBuffer: () => body.promise });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests.size, 4, 'headers alone do not release the connection');
  requests.get('radio').resolve(new Response(null, { status: 404 }));
  await assert.rejects(loads[1], { status: 404 });
  assert.deepEqual([...requests.keys()], names.slice(0, 5));
  body.resolve(Uint8Array.of(0).buffer);
  await loads[0];
  for (let i = 2; i < names.length; i++) {
    requests.get(names[i]).resolve(new Response(Uint8Array.of(i)));
    assert.deepEqual(await loads[i], Uint8Array.of(i));
  }
  assert.deepEqual([...requests.keys()], names);
});

test('only published files can be fetched, entries revalidate and gzip varies by request', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'frame-site-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = 'assets/main-ABCDEFGH.js',
    source = 'console.log("ok")';
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<title>Game</title>');
  assert.throws(() => publicFiles(dir), /site\.json/);
  writeFileSync(join(dir, 'site.json'), JSON.stringify([path, 'assets/rig-ABCDE123.gz']));
  assert.throws(() => publicFiles(dir), /Missing or invalid published asset/);
  writeFileSync(join(dir, path), source);
  writeFileSync(join(dir, path + '.gzip'), gzipSync(source));
  writeFileSync(join(dir, 'assets/rig-ABCDE123.gz'), gzipSync('already compressed'));
  writeFileSync(join(dir, 'assets/stale-ABCDE123.js'), 'outdated');
  writeFileSync(join(dir, 'assets/private.db'), 'private');
  const serve = publicFiles(dir);
  const server = createServer((req, res) => {
    if (!serve(req.url, req, res)) {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => new Promise((ok) => server.close(ok)));
  function get(path, headers = {}, method = 'GET') {
    return new Promise((resolve, reject) => {
      request({ hostname: '127.0.0.1', port: server.address().port, method, path, headers }, (res) => {
        const chunks = [];
        res.on('data', (d) => chunks.push(d));
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks), h: res.headers }));
      })
        .on('error', reject)
        .end();
    });
  }
  const zip = { 'accept-encoding': 'br, gzip' };
  const home = await get('/', zip);
  assert.equal(home.status, 200);
  assert.equal(home.h['cache-control'], 'no-cache');
  assert.equal(gunzipSync(home.body).toString(), '<title>Game</title>');
  assert.equal((await get('/index.html', { 'if-none-match': home.h.etag })).status, 304);
  assert.equal((await get('/arsenal/')).status, 200);
  const packed = await get('/' + path, zip);
  assert.equal(packed.status, 200);
  assert.match(packed.h['cache-control'], /immutable/);
  assert.equal(packed.h.vary, 'Accept-Encoding');
  assert.equal(packed.h['content-encoding'], 'gzip');
  assert.equal(gunzipSync(packed.body).toString(), source);
  const plain = await get('/' + path, { 'accept-encoding': 'gzip;q=0.0' });
  assert.equal(plain.h['content-encoding'], undefined);
  assert.equal(plain.body.toString(), source);
  const head = await get('/' + path, zip, 'HEAD');
  assert.equal(head.body.length, 0);
  assert.equal(+head.h['content-length'], packed.body.length);
  assert.equal((await get('/assets/rig-ABCDE123.gz', zip)).h['content-encoding'], undefined);
  assert.equal((await get('/' + path, { 'if-none-match': plain.h.etag })).status, 304);
  for (const f of [
    'site.json',
    path + '.gzip',
    'assets/stale-ABCDE123.js',
    'assets/private.db',
    'assets/../site.json',
    'server/http.mjs'
  ])
    assert.equal((await get('/' + f)).status, 404);
});

test('the sun follows the player on an integral light-space texel grid', () => {
  const sun = new T.DirectionalLight(),
    shadow = sun.shadow,
    cam = shadow.camera;
  Object.assign(cam, { left: -41, right: 41, bottom: -41, top: 41 });
  shadow.mapSize.set(3072, 3072);
  for (const dir of [new T.Vector3(-0.56, 0.76, 0.28), new T.Vector3(0.7, 0.3, -0.4)]) {
    const ray = dir.clone().normalize();
    const right = cam.up.clone().cross(ray).normalize(),
      up = ray.clone().cross(right);
    const p = new T.Vector3(18.51, 4.3, -42.76);
    aimSun(sun, dir, p);
    const target = sun.target.position;
    for (const axis of [right, up]) {
      const grid = (axis.dot(target) * 3072) / 82;
      assert.ok(Math.abs(grid - Math.round(grid)) < 1e-6);
    }
    assert.ok(target.distanceTo(p) < 0.02);
    assert.ok(sun.position.clone().sub(target).normalize().distanceTo(ray) < 1e-6);
  }
});

test('dynamic instance uploads cover the live prefix and reset after culling', () => {
  const geo = new T.PlaneGeometry();
  const batch = new T.InstancedMesh(geo, new T.MeshBasicMaterial(), 100);
  batch.setColorAt(0, new T.Color(1, 1, 1));
  geo.setAttribute('fade', new T.InstancedBufferAttribute(new Float32Array(100), 1));
  batch.count = 3;
  flushInstances(batch);
  batch.count = 1;
  flushInstances(batch);
  assert.deepEqual(batch.instanceMatrix.updateRanges, [{ start: 0, count: 16 }]);
  assert.deepEqual(batch.instanceColor.updateRanges, [{ start: 0, count: 3 }]);
  assert.deepEqual(geo.attributes.fade.updateRanges, [{ start: 0, count: 1 }]);
  const version = batch.instanceMatrix.version;
  batch.count = 0;
  flushInstances(batch);
  assert.equal(batch.visible, false);
  assert.equal(version, batch.instanceMatrix.version);
  updatePrefix(batch.instanceMatrix, 100);
  assert.deepEqual(batch.instanceMatrix.updateRanges, []);
  batch.dispose();
  geo.dispose();
  batch.material.dispose();
});

test('mode selection, room prefetch and authoritative spawns use one roster', () => {
  assert.deepEqual(
    sorties.map(([mode]) => mode),
    [0, 3, 6, 7, 8]
  );
  assert.ok(sorties.every(([id]) => !modes[id].retired));
  assert.deepEqual(
    Object.keys(watchFormats).map((watch) => watchMode({ watch, blue: 1, red: 1 })),
    [0, 0, 3, 6, 7, 0, 8]
  );
  assert.equal(watchMode({ watch: 'free', blue: 1, red: 4 }), 1);
  for (const [room, ids, expected] of [
    [{ armada: true, capacity: 2, blue: 1, red: 1, map: 3 }, [8, 10], [8, 10, 2, 0]],
    [{ armada: true, capacity: 4, blue: 2, red: 2, map: 3 }, [8, 10, 5, 1], [8, 10, 5, 1, 2, 6]],
    [{ raid: true, blue: 4, red: 0, capacity: 4, map: 2, boss: 1 }, [5], [5, 3, 6, 2]],
    [{ blue: 3, red: 1, capacity: 4, map: 0 }, [2, 7, 4, 9], [2, 7, 4, 9]]
  ]) {
    const cfg = roomConfig({ ...room, members: ids }, ids);
    const predicted = cfg.mode === ARMADA ? fleetPilots(cfg) : formation(cfg).map((slot) => cfg[slot.key]);
    assert.deepEqual(predicted, expected);
    const match = createMatch(cfg, 101);
    assert.equal(!!match.raid, cfg.mode === RAID);
    assert.equal(!!match.armada, cfg.mode === ARMADA);
    assert.deepEqual(
      match.actors.map((a) => a.id),
      expected
    );
  }
});
