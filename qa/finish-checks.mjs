import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { modelBytes } from '../build/occlusion.mjs';
import { compileRig } from '../build/geometry.mjs';
import { chassis, RX0 } from '../src/content/roster.js';
import { readRigid } from '../src/rigid.js';
import { decodePacket } from '../src/resources/packet.js';
import { importRig } from '../src/resources/geometry.js';
import { raidKits } from '../src/raidKits.js';
import { hullMaterial, HullFinish } from '../src/render/armor.js';
import { GroundContacts } from '../src/render/contacts.js';
import { CombatLights } from '../src/render/combatLights.js';
import { finishAtlas, finishFor } from '../src/render/finishMaps.js';
import { describePlate, socketSurface, linkCode, RUBBER, FABRIC, FACE, ENGINE } from '../src/render/partLayout.js';
import { plateBatch } from '../src/render/plates.js';

test('one immutable surface atlas covers every pilot and both raid kits', () => {
  const texture = finishAtlas();
  assert.equal(finishAtlas(), texture);
  assert.equal(texture.image.data.byteLength, 4 * 1024 ** 2);
  const profiles = new Set();
  for (let i = 0; i < chassis.length + raidKits.length; i++) {
    const page = finishFor(i);
    assert.equal(page.slot, i);
    const region = new Uint8Array(256 * 256);
    for (let y = 0; y < 256; y++) {
      const row = 1024 * (256 * (i >> 2) + y) + 256 * (i & 3);
      for (let x = 0; x < 256; x++) region[256 * y + x] = texture.image.data[4 * (row + x)];
    }
    assert.ok(region.includes(9), 'missing access cuts in slot ' + i);
    profiles.add(Buffer.from(region).toString('base64'));
  }
  assert.equal(profiles.size, chassis.length + raidKits.length);
  const family = (name) => (linkCode(name) >> 3) & 7;
  assert.equal(family('Hoodie'), FABRIC);
  assert.equal(family('SneakerL'), RUBBER);
  assert.equal(family('Head'), FACE);
  assert.equal(family('jetL'), ENGINE);
  for (const [i, key] of [
    'red_head',
    'elbowL_plates',
    'tiger_forearmR_skin',
    'belt_plates',
    'hoist_plates',
    'binderR',
    'chest'
  ].entries())
    assert.equal(linkCode(key) & 7, i);
});

test('offline and streamed fallback meshes carry baked visibility without shading the lights', async () => {
  for (const name of ['viewfinder', ...raidKits]) {
    const { nodes } = await readRigid(await modelBytes(name));
    let shaded = 0;
    for (const { geometry } of nodes.values()) {
      if (!geometry) continue;
      const f = geometry.attributes.finish;
      for (let i = 0; i < f.count; i++) {
        const ao = f.getW(i);
        assert.ok(ao > 0 && ao <= 1);
        if (f.getZ(i) >= 0.55 || geometry.name.endsWith('_lights')) assert.equal(ao, 1);
        if (ao < 0.8) shaded++;
      }
    }
    assert.ok(shaded > 150, name + ' lost contact shading');
  }
});

function link(name, serial, x = 0) {
  const g = new T.BoxGeometry(2, 2, 2);
  g.name = name;
  g.setAttribute('finish', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
  describePlate(g, serial);
  const m = new T.Mesh(g);
  m.position.x = x;
  return m;
}

test('mirrored arms and cloned shields cannot receive a duplicate imprint from a single local hit', () => {
  const base = link('forearmL', 9).geometry;
  const left = socketSurface(base, 'forearmL', 1);
  const right = socketSurface(base, 'forearmR', 2);
  const shield = socketSurface(base, 'shield', 3);
  const reserve = socketSurface(base, 'shield', 4);
  assert.equal(socketSurface(base, 'shield', 3), shield);
  assert.equal(left.attributes.hullLink.array[3] & 7, 1);
  assert.equal(right.attributes.hullLink.array[3] & 7, 2);
  assert.equal(base.attributes.hullLink.array[3] & 7, 1);
  const parts = [left, right, shield, reserve];
  for (const v of parts) {
    assert.equal(v.index, base.index);
    assert.equal(v.attributes.position, base.attributes.position);
  }
  assert.equal(new Set(parts.map((v) => v.attributes.plateId.getX(0))).size, 4);
});

test('hits stay in the correct local joint and actor, then disappear on repair', () => {
  const player = new HullFinish(RX0),
    twin = new HullFinish(RX0);
  const a = link('elbowL', 12),
    b = link('forearmL', 13, 6);
  a.userData.raidSection = 1;
  b.userData.raidSection = 2;
  b.rotation.y = Math.PI / 2;
  player.impacts.links.push(a, b);
  twin.impacts.links.push(a, b);
  const state = { max: 1000, hp: 810, wear: [0, 650, 0, 0, 0] };
  const event = { b: { section: 2 }, pos: new T.Vector3(1, 0, 0), amount: 240 };
  for (const ignored of [{ guard: true }, { screen: true }, { amount: 0 }]) {
    player.impacts.request({ ...event, ...ignored });
    assert.equal(player.impacts.amount, 0);
  }
  player.impacts.request(event);
  player.update(state, 0.016);
  const mark = player.impacts.marks[1];
  assert.equal(Math.floor(mark.w), 14, 'a nearer point on another raid section must not steal the hit');
  assert.ok(Math.abs(mark.z + 1) < 1e-6);
  b.position.x += 33;
  const original = mark.clone(),
    heat = player.uniforms.glowA.value.y;
  player.update(state, 0.1);
  assert.ok(mark.equals(original));
  assert.ok(player.uniforms.glowA.value.y < heat);
  assert.equal(twin.impacts.marks[1].w, 0);
  assert.equal(twin.uniforms.faultsA.value.y, 0);
  player.update({ ...state, wear: [0, 250, 0, 0, 0] }, 0.1);
  assert.equal(mark.w, 0);
  assert.equal(player.uniforms.glowA.value.y, 0);
  player.update({ ...state, hp: 1000, wear: [] }, 0.1);
  assert.equal(player.uniforms.faultsA.value.lengthSq() + player.uniforms.faultsB.value.lengthSq(), 0);
});

test('GPU plate palette shares ids with the cockpit, excludes just the breached panel and releases its masks', async () => {
  const { data } = await decodePacket(await compileRig('unicorn'));
  const { nodes } = importRig(data);
  const rig = { id: RX0, root: new T.Group(), plateMaterial: hullMaterial() };
  const scene = new T.Scene(),
    components = new Set();
  scene.add(rig.root);
  const coat = new HullFinish(RX0);
  coat.attach(rig.plateMaterial);
  for (const { geometry: g } of nodes.values()) {
    if (!g?.userData.pool || components.has(g)) continue;
    assert.equal(g.attributes.plateId.getX(0), g.userData.plate);
    for (const shared of g.userData.pool.geometry) {
      for (const name of ['hullLink', 'plateId'])
        assert.equal(g.attributes[name].array.buffer, shared.attributes[name].array.buffer);
    }
    components.add(g);
    const m = new T.Mesh(g, rig.plateMaterial);
    m.castShadow = true;
    rig.root.add(m);
  }
  scene.updateMatrixWorld();
  const [breach, normal] = rig.root.children;
  breach.material = hullMaterial();
  breach.material.plateBase = rig.plateMaterial;
  const batch = plateBatch(rig, scene);
  assert.ok(batch);
  batch.begin(0);
  assert.equal(breach.layers.mask, 1);
  assert.equal(normal.layers.mask, 0);
  const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeOrthographic(-20, 20, 20, -20, 0.1, 80));
  rig.root.position.set(120, 0, -40);
  scene.updateMatrixWorld();
  assert.equal(frustum.intersectsObject(batch.shell), false);
  batch.end();
  // A held weapon reaches into the camera even if the pilot's origin
  // is outside. A stale or rest-pose sphere would lose this silhouette.
  normal.position.x = -120;
  scene.updateMatrixWorld();
  batch.begin(0);
  assert.equal(frustum.intersectsObject(batch.shell), true);
  batch.shell.onBeforeRender();
  const field = batch.palette.image.data;
  assert.equal(field[16 * breach.geometry.userData.plate + 15], 0);
  assert.equal(field[16 * normal.geometry.userData.plate + 15], 1);
  batch.dispose();
  assert.equal(normal.layers.mask, 1);
  assert.equal(batch.shell.parent, null);
});

test('feet move with the sole, fade on lift and stop submitting at altitude', () => {
  const root = new T.Group(),
    ankle = link('footL', 1, 1),
    dots = new GroundContacts(root, 1);
  root.add(ankle);
  const rig = { root, legs: [{ ankle }] };
  const step = (height) => {
    dots.begin();
    dots.add(rig, 0, height);
    dots.finish();
  };
  step(0);
  const planted = dots.fade.getX(1);
  assert.equal(dots.mesh.count, 2);
  ankle.position.set(3, 2, 0);
  step(0);
  assert.equal(dots.mesh.instanceMatrix.array[28], 3);
  assert.ok(dots.fade.getX(1) < planted);
  step(22);
  assert.equal(dots.mesh.visible, false);
  dots.dispose();
  assert.equal(dots.mesh.parent, null);
});

test('weapon light budget favours local effects, merges coincident flashes and never overwrites the thruster', () => {
  const lights = Array.from({ length: 3 }, () => new T.PointLight(0xffffff, 9));
  const pool = new CombatLights(lights),
    camera = new T.PerspectiveCamera();
  for (let i = 0; i < 80; i++) pool.emit(new T.Vector3(3 * i, 0, -120), 0x0000ff, 700);
  pool.emit(new T.Vector3(0, 0, -6), 0xff0055, 180);
  pool.emit(new T.Vector3(0, 0, -6), 0xffffff, 70);
  pool.emit(new T.Vector3(5, 0, -8), 0x00ff00, 125);
  pool.resolve(camera, 0.016);
  assert.deepEqual(
    lights.map((l) => l.intensity),
    [180, 125, 9]
  );
  assert.equal(lights[0].color.getHex(), 0xff0055);
  assert.equal(pool.slots.length, 24);
  pool.resolve(camera, 2);
  pool.resolve(camera, 0.01);
  assert.deepEqual(
    lights.map((l) => l.intensity),
    [0, 0, 9]
  );
});
