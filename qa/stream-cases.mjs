import assert from 'node:assert/strict';

// Freeze the simulation and compare raw output from the ordinary link draws
// and the palette path. Allow subpixel differences at silhouettes and seams.
export async function comparePlates(page) {
  for (const slot of [0, 1, 2, 3, 4, 6, 8, 9, 11]) {
    const stats = await page.evaluate(async (slot) => {
      const g = game,
        r = g.renderer,
        gl = r.getContext(),
        cam = g.camera;
      g.s.quality = 2;
      g.resize();
      Object.assign(g.cfg, { slot, enemy: 1, mode: 3, map: 2 });
      await g.launch();
      const s = g.sim;
      s.cd = 0;
      for (let i = 0; i < 8; i++) g.updateSim(1 / 120);
      const rec = g.fx.rigs.get(s.player.key);
      if (!rec.batch) throw Error('Missing plate batch ' + slot);
      const capture = (flag) => {
        g.world.batched = flag;
        g.renderBattle(0);
        g.renderBattle(0);
        const w = gl.drawingBufferWidth,
          h = gl.drawingBufferHeight;
        const data = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
        if (gl.getError() !== gl.NO_ERROR) throw Error('Invalid GL state on rig ' + slot);
        return { data, calls: r.info.render.calls };
      };
      const rows = [];
      for (const [x, y, z] of [
        [4, 5, 9],
        [-12, 9, -38],
        [12, 14, 132]
      ]) {
        cam.clearViewOffset();
        cam.fov = 43;
        cam.position.copy(s.player.p).add({ x, y, z });
        cam.lookAt(s.player.p.x, s.player.p.y + 4, s.player.p.z);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld(true);
        const a = capture(false),
          b = capture(true);
        let delta = 0;
        for (let i = 0; i < a.data.length; i++) delta += Math.abs(a.data[i] - b.data[i]);
        rows.push([rec.level, a.calls, b.calls, delta / a.data.length]);
      }
      g.cockpitOverride = true;
      for (let i = 0; i < 9; i++) g.updateSim(1 / 60);
      if (!g.cockpit.active || g.cockpit.masked.length || rec.batch.shell.visible) throw Error('Cockpit mask leaked');
      if (gl.getError() !== gl.NO_ERROR) throw Error('Cockpit GL error ' + slot);
      g.cockpitOverride = false;
      g.home();
      return rows;
    }, slot);
    for (const [, links, batch, delta] of stats) {
      assert.ok(delta < 0.55, 'mean channel error ' + delta + ' for rig ' + slot);
      assert.ok(batch < links, 'draw call regression on rig ' + slot);
    }
    assert.deepEqual(
      stats.map((row) => row[0]),
      [0, 1, 2]
    );
    console.log('Plate checks', slot, JSON.stringify(stats));
  }
}

export async function workshop(page) {
  await page.evaluate(async () => {
    const g = game;
    g.openModel();
    g.command('tryModel');
  });
  await page.waitForFunction(() => game.draft?.avatar, null, { timeout: 10000 });
  const check = await page.evaluate(async () => {
    const g = game;
    g.renderLobby(0.016);
    const name = g.draft.src.name;
    g.closeModal();
    await g.loadout.open();
    if (g.ui.modal !== 'outfit') throw Error('Workshop did not open');
    for (const slot of [3, 6, 8, 9, 10, 1, 2, 4, 5, 7, 0]) {
      await g.loadout.changeUnit(slot);
      g.renderLobby(0.016);
      if (g.rig.id !== slot) throw Error('Wrong hangar model ' + slot);
    }
    g.loadout.draft = 'CQP';
    await g.loadout.trialRun();
    if (!g.sim?.training) throw Error('Trial did not start');
    if (g.sim.player.rack?.code !== 'CQP') throw Error('Missing trial armament');
    g.sim.cd = 0;
    for (let i = 0; i < 6; i++) g.updateSim(0.016);
    g.command('hangar');
    if (g.ui.modal !== 'outfit') throw Error('Could not return to workshop');
    g.closeModal();
    await g.playDemo();
    if (g.screen !== 'demo') throw Error('Demo did not start');
    g.demo.frame(0.016);
    g.demo.control('exit');
    if (g.screen !== 'home') throw Error('Demo did not close');
    return name;
  });
  assert.ok(check);
  console.log('Custom GLB, hangar, loadout, trial and move demo', check);
}

// Inspect the same slot with the authored high-detail geometry, then close.
// The normal library must remain batched, the inspection buffers must release.
export async function inspection(page) {
  await page.evaluate(() => {
    const g = game;
    const plate = g.rig.studio.links.head.children.find((o) => o.name === 'head-plating');
    window.oldHead = plate.geometry;
    g.openModel('head');
  });
  await page.waitForFunction(
    () => game.rig.studio.links.head.children.find((o) => o.name === 'head-plating').geometry !== window.oldHead
  );
  assert.ok(
    await page.evaluate(() => {
      const g = game;
      const head = () => g.rig.studio.links.head.children.find((o) => o.name === 'head-plating').geometry;
      const detailed = head().index.count > window.oldHead.index.count;
      let released = false;
      head().addEventListener('dispose', () => {
        released = true;
      });
      g.renderLobby(0.016);
      g.closeModal();
      g.renderLobby(0.016);
      return detailed && released && head() === window.oldHead;
    })
  );
  console.log('Detail viewer restores battle buffers on close');
}

// Interrupt just one model, including the loader's automatic retry. Existing
// hangar state must survive and a second launch must actually play the scene.
export async function interruptedLaunch(page) {
  const report = await page.evaluate(async () => {
    const g = game,
      rig = g.rig,
      config = JSON.stringify(g.cfg);
    const fetchAsset = window.fetch;
    let failures = 0;
    window.fetch = (url, init) => {
      if (/\/armada\.glb-/.test(String(url))) {
        failures++;
        return Promise.resolve(new Response(null, { status: 503 }));
      }
      return fetchAsset.call(window, url, init);
    };
    try {
      const launch = g.testDrive(0, 1);
      if (!g.busy || g.testDrive(1, 0) !== false) throw Error('Second launch slipped through');
      if ((await launch) !== false) throw Error('Launched an incomplete scene');
      if (
        g.busy ||
        g.screen !== 'home' ||
        g.sim ||
        rig !== g.rig ||
        config !== JSON.stringify(g.cfg) ||
        document.querySelector('#stream-layer')
      )
        throw Error('Failed transition mutated hangar');
    } finally {
      window.fetch = fetchAsset;
    }
    if (!(await g.testDrive(0, 1))) throw Error('Could not retry the interrupted launch');
    g.updateSim(1 / 60);
    return { failures, screen: g.screen, code: g.renderer.getContext().getError() };
  });
  assert.deepEqual(report, { failures: 2, screen: 'battle', code: 0 });
  console.log('Interrupted download retained hangar, retry entered combat');
}

export async function restoreContext(page) {
  const result = await page.evaluate(async () => {
    const g = game,
      gl = g.renderer.getContext(),
      canvas = gl.canvas;
    const ext = gl.getExtension('WEBGL_lose_context');
    if (!ext) return 'not supported';
    const wait = (event) =>
      new Promise((ok, fail) => {
        const timeout = setTimeout(() => fail(Error('No ' + event)), 12000);
        canvas.addEventListener(
          event,
          () => {
            clearTimeout(timeout);
            ok();
          },
          { once: true }
        );
      });
    const sim = g.sim,
      env = g.land.scene.environment,
      hangar = g.lobbyLand.scene.environment;
    const lost = wait('webglcontextlost');
    ext.loseContext();
    await lost;
    if (!g.contextLost || g.ui.modal !== 'pause') throw Error('Failed to protect flight on context loss');
    const ready = wait('webglcontextrestored');
    await new Promise(requestAnimationFrame);
    ext.restoreContext();
    await ready;
    if (
      g.contextLost ||
      g.sim !== sim ||
      g.land.scene.environment === env ||
      g.lobbyLand.scene.environment === hangar
    )
      throw Error('State or reflection target lost');
    g.command('resume');
    for (let i = 0; i < 6; i++) g.updateSim(0.016);
    const data = new Uint8Array(64 * 64 * 4);
    gl.readPixels(
      Math.floor(gl.drawingBufferWidth / 2) - 32,
      Math.floor(gl.drawingBufferHeight / 2) - 32,
      64,
      64,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      data
    );
    const code = gl.getError();
    if (code !== gl.NO_ERROR || !data.some((x, i) => i % 4 !== 3 && x > 15))
      throw Error('Missing world after context restore ' + code);
    g.home();
    g.renderLobby(0.016);
    const status = gl.getError();
    if (status !== gl.NO_ERROR) throw Error('Leaked GPU handles on return ' + status);
    return 'recovered';
  });
  console.log('WebGL context', result);
}

// A muted first load does not fetch samples. Unmuting mid-match must also
// work when the browser disallows workers or a fresh context is needed.
export async function soundbank(page, withWorker) {
  const stats = await page.evaluate(async () => {
    const { audio: a, sim } = game;
    a.unlock();
    if (a.weapons || a.loading) throw Error('Audio loaded while muted');
    let jobs = 0;
    const proto = window.Worker?.prototype,
      send = proto?.postMessage;
    if (send)
      proto.postMessage = function (message, ...args) {
        if (message.kind === 'samples') jobs++;
        return send.call(this, message, ...args);
      };
    try {
      game.option('volume', 26);
      await a.loading;
      const { bank } = a.weapons;
      const n = Object.values(bank).reduce((sum, b) => sum + b.length, 0);
      for (let i = 0; i < 4; i++) a.event({ type: 'shoot', a: sim.player }, sim);
      const voices = a.weapons.voices.size;
      game.option('volume', 0);
      game.option('volume', 20);
      if (a.weapons.bank !== bank) throw Error('Audio bank decoded twice');
      game.option('volume', 0);
      return { jobs, n, clips: Object.keys(bank).length, voices };
    } finally {
      if (send) proto.postMessage = send;
    }
  });
  assert.equal(stats.jobs, withWorker ? 1 : 0);
  assert.equal(stats.clips, 59);
  assert.ok(stats.n > 2000000 && stats.voices > 0);
  console.log('Web Audio after unmuting', stats);
}
