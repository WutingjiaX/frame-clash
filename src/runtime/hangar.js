import { plateBatch } from '../render/plates.js';
import { fitModules } from '../moduleRig.js';
import { T, V, PI, damp } from '../common.js';
import { Frame } from '../frame.js';
import { $ } from '../screens.js';
import { thirtyStudio } from '../thirtyStudio.js';
import { helmetStudio } from '../nuPortrait.js';

export function modelView(app) {
  const id = app.cfg.slot;
  const avatar = (!app.compareModel && app.draft?.avatar) || app.models[id];
  app.pods?.destroy();
  app.pods = null;
  app.hangarBatch?.dispose();
  app.rig?.destroy();
  app.rig = new Frame(app.lobbyLand.scene, id, 0, avatar || null, { display: true });
  app.hangarBatch = plateBatch(app.rig, app.lobbyLand.scene);
  app.rig.root.position.y = 0.522;
  app.rig.pose({}, app.t, 1, true);
  app.appear = 0.41;
}
export function adjustView(app, dt) {
  const cam = app.camera,
    v = app.view,
    o = app.orbit;
  if (o.snap) {
    Object.assign(v, o);
    o.snap = false;
  }
  for (const k of ['yaw', 'pitch', 'zoom']) v[k] = damp(v[k], o[k], 16, dt);
  app.appear = Math.max(0, app.appear - dt);
  const h = Math.max(0.55, v.zoom),
    wide = Math.max(1, 1.29 / cam.aspect);
  // One projection for every chassis. Frame the tallest dorsal mount
  // above the turntable, leaving space below the boots for the sortie bar.
  const dist = 27.65 * h * wide;
  cam.position.set(0, Math.max(0.941, 6.52 + Math.sin(v.pitch) * dist), Math.cos(v.pitch) * dist);
  cam.lookAt(0, 4.85 + (1 - h) * 2.3, 0);
  const phone = app.input.touch && cam.aspect < 1 && !app.draft;
  const bench = app.ui.modal === 'outfit';
  const shift = bench ? 0.245 : phone ? 0.131 : cam.aspect < 1 ? 0.239 : cam.aspect < 1.23 ? 0.208 : 0.158;
  const workPortrait = app.ui.modal === 'model' && cam.aspect <= 1;
  if (bench) {
    const span = Math.max(1, 1.58 / cam.aspect);
    if (app.loadout.inspect) {
      cam.position.set(0, 5.92, 19 * span);
      cam.lookAt(0, 4.4, 0);
    } else {
      const y = 5.65,
        d = 31.5 * h * span;
      cam.position.set(0, Math.max(0.96, y + 1.55 + Math.sin(v.pitch) * d), Math.cos(v.pitch) * d);
      cam.lookAt(0, y, 0);
    }
  }
  cam.setViewOffset(
    innerWidth,
    innerHeight,
    workPortrait ? 0 : -innerWidth * shift,
    innerHeight * (bench ? 0.108 : workPortrait ? 0.275 : phone ? 0.14 : -0.048),
    innerWidth,
    innerHeight
  );
  cam.updateMatrixWorld();
  app.rig.root.rotation.y = v.yaw + Math.sin(app.t * 0.3) * 0.034 - 0.341 * (app.appear / 0.41) ** 3;
  app.rig.root.position.y = 0.52;
  if (app.testing) {
    const t = app.t % 8,
      run = t < 2.6,
      melee = t > 4.7 && t < 6.57,
      flight = t > 6.57;
    app.rig.pose(
      {
        act: melee ? { kind: 'slash', step: Math.floor((t - 4.7) / 0.624), t: (t - 4.7) % 0.624, len: 0.624 } : null,
        airborne: flight,
        rising: flight,
        aim: t >= 2.6 && t < 4.7 ? 1 : 0,
        gunSide: -1,
        recoil: t >= 2.6 && t < 4.7 ? 1 - (t % 0.43) / 0.43 : 0,
        speed: run ? 17 : 0,
        forward: run ? 1 : 0
      },
      app.t,
      dt,
      false
    );
    app.rig.root.position.y += flight ? 1.27 * Math.sin(((t - 6.57) * PI) / 1.43) : 0;
  } else app.rig.pose({}, app.t, dt, true);
  const editor = app.ui.modal === 'outfit';
  fitModules(
    app,
    editor ? app.loadout.draft : app.loadout?.code(app.cfg.slot),
    app.t,
    dt,
    null,
    null,
    editor ? app.loadout.preview : -1
  );
}
export function renderLobby(app, dt) {
  app.renderer.info.reset();
  if (app.ui.modal === 'model' && app.ui.workSection === 'head') {
    app.rig.portrait ??= helmetStudio(app);
    app.rig.portrait(dt);
    return;
  }
  if (app.ui.modal === 'model' && app.ui.workSection === 'detail') {
    app.rig.study ??= thirtyStudio(app);
    app.rig.study.render(dt);
    return;
  }
  const t = app.lobbyLand,
    cam = app.camera,
    r = app.renderer;
  app.adjustView(dt);
  t.update(cam, V(0, 4, 0), app.t);
  t.contacts.begin();
  t.contacts.add(app.rig, .518);
  t.contacts.finish();
  if (app.bgDirty) {
    const scene = t.scene,
      bg = $('backdrop'),
      pad = t.pad;

    const front = app.rig.root;
    for (const child of t.root.children) child.visible = true;
    front.visible = false;
    pad.visible = false;
    t.root.visible = true;
    t.motes.visible = false;
    scene.background = new T.Color(0x0e1c30);
    const origin = cam.position.clone(),
      old = cam.quaternion.clone();
    cam.position.set(0, 3.47, 19.18);
    cam.lookAt(0, 4.09, 0);
    r.render(t.scene, cam);
    bg.width = r.domElement.width;
    bg.height = r.domElement.height;
    bg.getContext('2d').drawImage(r.domElement, 0, 0);
    cam.position.copy(origin);
    cam.quaternion.copy(old);
    front.visible = true;
    pad.visible = true;
    t.motes.visible = true;
    for (const child of t.root.children) if (child !== pad && child !== t.motes) child.visible = false;
    t.scene.background = null;
    app.bgDirty = false;
  }
  if (app.ui.modal === 'outfit') app.loadout.update(app.t);
  // The workshop can replace an individual link with the inspection master.
  // Never display the field batch in its place, even after closing the panel.
  const batch = app.rig.inspectionMaster || app.ui.modal === 'model' ? null : app.hangarBatch;
  batch?.begin(0);
  try {
    app.optics.draw({ land: t, camera: cam, settings: app.s, dt });
  } finally {
    batch?.end();
  }
}
