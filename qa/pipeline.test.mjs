import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { T, V, WATARU } from '../src/common.js';
import { chassis } from '../src/content/roster.js';
import { RAID } from '../src/content/modes.js';
import { actorHit, boxHit, ellipsoidHit, sphereHit } from '../src/physics/queries.js';
import { nodeRaidSource } from '../src/physics/raidSource.js';
import { collide, coverHit } from '../src/simulation/targeting.js';
import { ParticleField } from '../src/fx/particleField.js';
import { BeamFX } from '../src/beamFx.js';
import { raidKits } from '../src/raidKits.js';
import { checkRaidModels } from '../build/raidModels.mjs';
import { compileRig } from '../build/geometry.mjs';
import { battlefield, hangarAssets } from '../src/resources/catalog.js';
import { decodePacket } from '../src/resources/packet.js';
import { importRig } from '../src/resources/geometry.js';
import { installRig } from '../src/resources/library.js';
import { preparePilots, restorePilots } from '../src/render/levels.js';
import { DragonRig } from '../src/dragonRig.js';
import { forms } from '../src/dragon.js';
import { installSource } from './rig-sources.mjs';
import './finish-checks.mjs';

const same = (a, b) => assert.ok(Math.abs(a - b) < .00001, a + ' vs ' + b);

test('Rapier hit volumes retain aim points, including stationary and alternating-width sweeps', () => {
  const a = { p: V(1, 2, 3) };
  const from = V(1, 6, -7), to = V(1, 6, 13);
  same(actorHit(from, to, a), .5);
  same(actorHit(to, from, a), .5);
  same(actorHit(V(1, 6, 3), V(1, 6, 3), a), 0);
  assert.equal(actorHit(V(2.7, 9.8, 3), V(2.7, 9.8, 3), a), Infinity);
  const high = V(1, 9, -7), far = V(1, 9, 13);
  assert.ok(Number.isFinite(actorHit(high, far, a)));
  a.fall = .1;
  assert.equal(actorHit(high, far, a), Infinity);
  same(actorHit(high, far, a, 2), .5);
  assert.equal(actorHit(high, far, a), Infinity);
  a.fall = 0;
  const graze = V(3.2, 6, -7), end = V(3.2, 6, 13);
  for (const r of [1, 0, .8, .1, 2, 0]) {
    assert.equal(Number.isFinite(actorHit(graze, end, a, r)), r > .42);
  }
  assert.equal(actorHit(from, V(1, 6, 1), a), Infinity);
  assert.deepEqual(from.toArray(), [1, 6, -7]);
});

test('cover face, ship ellipsoid and raid sphere use segment fractions and solid starts', () => {
  const c = { left: -3, right: 3, near: -1, far: 1, h: 12 };
  for (const [point, expected] of [
    [V(10, 0, 0), .7], [V(-10, 0, 0), .7], [V(0, 0, 5), .8], [V(0, 0, -5), .8],
    [V(0, 20, 0), .4], [V(0, -1, 0), .78], [V(), 0]
  ]) same(boxHit(point, V(), c), expected);
  same(boxHit(V(10, 0, 0), V(), c, 2), .5);
  assert.equal(boxHit(V(-10, 2, 2), V(10, 2, 2), c), Infinity);
  same(ellipsoidHit(V(0, 0, -20), V(0, 0, 20), 0, 0, 0, 1, 2, 4), .4);
  same(ellipsoidHit(V(0, 0, -20), V(0, 0, -4), 0, 0, 0, 1, 2, 4), 1);
  assert.equal(ellipsoidHit(V(.9, 1.5, -20), V(.9, 1.5, 20), 0, 0, 0, 1, 2, 4), Infinity);
  assert.equal(sphereHit(V(), V(), V(), 2), 0);
  assert.equal(sphereHit(V(), V(0, 0, 4), V(0, 0, 8), 2), Infinity);
});

test('long beams can graze a thin ship mount without losing contact precision', () => {
  // A full length ray loses the small first-contact offset in WASM f32.
  const sweep = y => ellipsoidHit(V(-900, y, 0), V(900, y, 0), 0, 0, 0, .75, .25, 2);
  assert.equal(sweep(.2501), Infinity);
  const y = .2499;
  const x = -.75 * Math.sqrt(1 - (y / .25) ** 2);
  assert.ok(Math.abs(sweep(y) * 1800 - 900 - x) < .0001);
  same(sweep(0), (900 - .75) / 1800);
  same(ellipsoidHit(V(), V(900, 0, 0), 0, 0, 0, .75, .25, 2), 0);
});

test('the nearer wall stops a shot, a penetrating shot still takes the first live enemy', () => {
  const actor = (z, team = 1) => ({ p: V(0, 0, z), hp: 1, team });
  const target = actor(7);
  const cover = { left: -2, right: 2, near: 2, far: 3, h: 8, alive: true };
  const sim = { cover: [cover], actors: [actor(9), actor(1, 0), { ...actor(4), dead: true }, target] };
  sim.coverHit = (...args) => coverHit(sim, ...args);
  const trace = pass => collide(sim, V(0, 3, 0), V(0, 3, 12), 0, .1, pass);
  assert.equal(trace(false).cover, cover);
  assert.equal(trace(true).target, target);
  cover.alive = false;
  assert.equal(trace(false).target, target);
  same(trace(false).point.z, 7);
});

test('billboards keep the GPU birth record untouched on motion-only frames and pause', () => {
  const root = new T.Group(), field = new ParticleField(root, null);
  assert.equal(root.children.length, 2);
  const p = V(8, 2, 1), v = V(3, 4, 5);
  const add = (kind, life) => field.emit(p, v, 0xff0000, 1, life, kind, 24, .2);
  assert.equal(add('plate', 1), false);
  assert.equal(add('paper', 1), false);
  for (const k of ['spark', 'flame', 'flash', 'smoke']) assert.ok(add(k, k === 'flame' ? .3 : 1));
  p.setScalar(0);
  v.setScalar(0);
  field.update(.1, false);
  const batch = field.light;
  assert.equal(batch.mesh.geometry.instanceCount, 3);
  assert.equal(field.smoke.mesh.geometry.instanceCount, 1);
  assert.deepEqual([...batch.data.slice(0, 8)], [8, 2, 1, 0, 3, 4, 5, 24]);
  const version = batch.stream.version, bytes = batch.data.slice();
  batch.stream.clearUpdateRanges();
  field.update(0, false);
  same(field.time, .1);
  field.update(.05, true);
  assert.equal(batch.mesh.material.uniforms.gravity.value, 0);
  assert.equal(batch.stream.version, version);
  assert.deepEqual(batch.data, bytes);
  field.update(.2, false);
  assert.equal(batch.count, 2);
  assert.equal(batch.data[16+14], 1);
  assert.deepEqual(batch.stream.updateRanges, [{ start: 16, count: 16 }]);
  field.update(1, false);
  assert.equal(field.count, 0);
  assert.ok(root.children.every(m => !m.visible && !m.geometry.instanceCount));
});

test('a dense salvo cannot grow the GPU pools or evict smoke with sparks', () => {
  const field = new ParticleField(new T.Group(), null);
  for (let i = 0; i < 5000; i++) field.emit(V(), V(), 0xffffff, 1, .25,
    i % 3 === 0 ? 'smoke' : 'spark', 10, i);
  field.update(.04, false);
  assert.equal(field.count, field.smoke.limit + field.light.limit);
  assert.equal(field.count + field.light.replaced + field.smoke.replaced, 5000);
  field.update(.35, false);
  assert.equal(field.count, 0);
  const beam = new BeamFX(new T.Group());
  beam.begin(.016, new T.PerspectiveCamera());
  const from = V(0, 3, -1), to = V(0, 2, -70);
  beam.guide(from, to, .05, 0xfa4027, 1, true);
  beam.salvo(from, to, 3, 0xff3a15, .12, true);
  beam.finish();
  assert.equal(beam.stats.rays, 2);
  assert.equal(beam.stats.flares, 1);
  assert.equal(beam.stats.dropped, 0);
  assert.ok(beam.light.gain > 0);
});

test('hangar and battlefield stream the selected models, with just one raid kit per hunt', () => {
  const regular = battlefield({ ids: [0], map: 1 });
  for (const kit of raidKits) assert.ok(!regular.kits.includes(kit));
  chassis.forEach(({ deck, model }, id) => {
    const key = deck || model;
    assert.ok(key && hangarAssets(id).includes(key));
    for (const [boss, kit] of raidKits.entries()) {
      const plan = battlefield({ ids: [id], mode: RAID, map: 2, boss });
      assert.ok(plan.kits.includes(key));
      assert.deepEqual(plan.kits.filter(k => raidKits.includes(k)), [kit]);
    }
  });
});

test('the published replay host reads the same GLBs as the render worker without source files', async () => {
  await checkRaidModels();
  const dir = mkdtempSync(join(tmpdir(), 'frame-clash-raid-'));
  try {
    mkdirSync(join(dir, 'dist/assets'), { recursive: true });
    const paths = raidKits.map(k => 'assets/' + k + '.glb-A1BC2345.gz');
    writeFileSync(join(dir, 'dist/site.json'), JSON.stringify(paths));
    for (const [i, k] of raidKits.entries()) {
      copyFileSync(new URL('../assets/foundry/' + k + '.glb.gz', import.meta.url), join(dir, 'dist', paths[i]));
      const packed = nodeRaidSource(k, pathToFileURL(dir + '/'));
      assert.equal(packed.get('armL').parent, 'chassis');
      assert.ok(packed.get('chassis_plates').surface.indices.length);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('shared hydraulics, armour and the backup weapon set retain their Blender mounts', async () => {
  const { nodes } = await installSource('arsenal');
  const fixed = ['NeckBearing', 'NeckSleeve'];
  const stripes = ['HydraulicsL', 'HydraulicsR'];
  for (const id of [0, 1, 2]) {
    fixed.push('Intake' + id);
    for (const team of ['Blue', 'Red'])
      for (const side of ['L', 'R']) stripes.push('Mantle' + id + team + side);
  }
  for (const key of fixed) assert.ok(nodes.get(key).geometry.index.count > 0);
  for (const key of stripes) {
    const { serviceUV, inset } = nodes.get(key).geometry.attributes;
    assert.equal(serviceUV.count, inset.count);
    assert.ok(serviceUV.array.some((x, i) => i % 2 === 0 && x === -2), 'Missing livery mask on ' + key);
    assert.ok(serviceUV.array.some((x, i) => i % 2 === 0 && x === -1), 'Missing armour on ' + key);
  }
  const reserve = await installSource('nu_reserve');
  const mirrored = ['pauldron', 'upperArm', 'forearm', 'hand', 'thigh', 'shin', 'foot'];
  for (const key of ['chest', 'head', 'pelvis', 'backpack', 'rifle', 'shield', 'fin', 'jet',
    ...mirrored.flatMap(k => [k + 'L', k + 'R'])]) {
    const geo = reserve.nodes.get(key).geometry;
    assert.ok(geo.index.count && geo.attributes.inset && geo.attributes.serviceUV, key);
  }
  assert.ok(!hangarAssets(3).includes('nu_reserve'));
});

test('viewfinder exports child meshes separately and retains the three decal channels', async () => {
  const { nodes } = await installSource('viewfinder');
  const glb = gunzipSync(readFileSync(new URL('../assets/foundry/viewfinder.glb.gz', import.meta.url)));
  const doc = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  for (const team of ['blue', 'red']) {
    const chest = nodes.get(team + '_chest').geometry;
    const link = doc.nodes.find(n => n.name === team + '_chest');
    assert.ok(link.children?.length);
    const own = doc.meshes[link.mesh].primitives.reduce((n, p) => n + doc.accessors[p.indices].count, 0);
    assert.equal(chest.index.count, own);
    assert.equal(chest.attributes.inset.itemSize, 4);
    assert.equal(chest.attributes.serviceUV.itemSize, 2);
    assert.ok(chest.attributes.inset.array.every(Number.isFinite));
  }
});

test('all nine dragon skins preserve the signed wrist mirror through field LOD, reflection and shadow', async () => {
  const { data } = await decodePacket(await compileRig('dragon'));
  assert.ok(!data.pool);
  const lib = importRig(data);
  installRig('dragon', lib);
  const rig = new DragonRig(new T.Group(), WATARU, 0);
  const rec = { rig }, rigs = new Map([[0, rec]]), camera = new T.PerspectiveCamera(56, 1.5);
  const poses = [{}, ...forms.map((_, dragon) => ({ act: { kind: 'dragon', dragon, len: 1, t: .24 } })), { awake: 1 }];
  for (const [i, form] of ['base', ...forms, 'super'].entries()) {
    rig.pose(poses[i], 1, 1 / 60, true);
    assert.equal(rig.form, form);
    const [right, left] = rig.arms.map(a => a.elbow.children[0]);
    assert.equal(right.geometry.attributes.hullLink.array[3] & 7, 2);
    assert.equal(left.geometry.attributes.hullLink.array[3] & 7, 1);
    const ids = rig.shell.map(({ mesh }) => mesh.geometry.attributes.plateId.getX(0));
    assert.equal(new Set(ids).size, ids.length, 'repeated hit attachment in ' + form);
    assert.ok(right.scale.x < 0 && right.scale.y > 0 && right.scale.z > 0);
    assert.ok(left.scale.x > 0 && left.scale.y > 0 && left.scale.z > 0);
    const quality = 0;
    camera.position.z = 2;
    preparePilots(rigs, camera, 1080, quality, false);
    const count = () => rig.shell.reduce((n, p) => n + p.mesh.geometry.index.count, 0);
    const high = count();
    preparePilots(rigs, camera, 1080, quality, true);
    assert.ok(count() < high);
    for (const { mesh, key } of rig.shell) {
      const source = lib.nodes.get(form + '_' + key + '_skin').geometry;
      assert.equal(mesh.geometry.attributes.position, source.attributes.position);
    }
    restorePilots(rigs);
    assert.equal(count(), high);
    for (const { mesh, key } of rig.shell) {
      const src = lib.nodes.get(form + '_' + key + '_skin').geometry;
      assert.equal(mesh.geometry, src);
      const index = src.index;
      mesh.onBeforeShadow(null, null, null, null, src);
      mesh.onAfterShadow(null, null, null, null, src);
      assert.equal(src.index, index);
    }
    camera.position.z = 320;
    preparePilots(rigs, camera, 1080, quality, false);
    assert.ok(count() < high);
  }
});
