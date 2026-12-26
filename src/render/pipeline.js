import { FrameBudget, GpuClock } from './budget.js';
import { preparePilots, restorePilots } from './levels.js';
import { sceneDetail } from '../detail.js';
import { Optics } from './optics.js';

// One owner for drawing-buffer sizing, render passes and temporary masks.
// Keep all camera and renderer state valid if the context is interrupted.
export class WorldRenderer {
  constructor(renderer) {
    this.renderer = renderer;
    this.batched = true;
    this.optics = new Optics(renderer);
    this.budget = new FrameBudget();
    this.resetClock();
  }
  resetClock() {
    this.clock = new GpuClock(this.renderer);
    this.budget.reset();
  }
  resize(q, w, h, dpr) {
    const max = [850000, 3100000, 6300000][q];
    this.ratio = Math.max(0.25, Math.min(dpr, [0.85, 1.65, 2][q], Math.sqrt(max / (w * h))));
    this.clock.reset();
    this.budget.reset();
    const r = this.renderer;
    r.shadowMap.enabled = q !== 0;
    r.setPixelRatio(this.ratio);
    r.setSize(w, h, false);
  }
  reset() {
    this.clock.reset();
    this.budget.reset();
    if (this.renderer.getPixelRatio() !== this.ratio) this.renderer.setPixelRatio(this.ratio);
  }
  // Hold at most one outgoing stage while switching directly between maps.
  // Three releases a program when its last material is disposed. Let the
  // incoming scene take references to identical shaders before that happens.
  // On a retry, detach the outgoing actors before reusing their terrain.
  release({ raidArt, campaignArt, fx, land }, { keepTerrain = false, nextBattle = false } = {}) {
    this.collect();
    this.outgoing = { raidArt, campaignArt, fx, land: keepTerrain ? null : land };
    if (!nextBattle || !land) this.collect();
    else if (keepTerrain) {
      raidArt?.root.removeFromParent();
      campaignArt?.root.removeFromParent();
      fx?.root.removeFromParent();
    }
  }
  collect() {
    if (!this.outgoing) return;
    const { raidArt, campaignArt, fx, land } = this.outgoing;
    this.outgoing = null;
    raidArt?.destroy();
    campaignArt?.destroy();
    fx?.destroy();
    land?.destroy();
  }
  shadows(terrain, quality) {
    if (!terrain) return;
    const shadow = terrain.sun.shadow,
      sz = [512, 2048, 3072][quality];
    terrain.sun.castShadow = terrain.lobby || quality > 0;
    terrain.orbit?.setDetail(quality);
    terrain.transfers?.setDetail(quality);
    terrain.sky.material.uniforms.uLean.value = quality === 0;
    if (shadow.mapSize.x !== sz) {
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(sz, sz);
      shadow.needsUpdate = true;
    }
    // Reuse the large PCF target only. The new projection belongs to this sun.
    const old = this.outgoing?.land?.sun.shadow;
    if (!terrain.lobby && !shadow.map && old?.map?.width === sz && old.map.height === sz) {
      shadow.map = old.map;
      old.map = null;
      shadow.camera.updateProjectionMatrix();
      shadow.needsUpdate = true;
    }
  }
  draw(app, dt) {
    const r = this.renderer,
      q = app.s.quality,
      { fx, land, camera, cockpit } = app;
    const cabin = cockpit.active,
      planes = r.clippingPlanes;
    const scale = this.budget.scale;
    land.sky.material.uniforms.uVolume.value = q === 2 && scale >= 0.9;
    const hdr = q > 0 && this.optics.enabled,
      ratio = hdr ? this.ratio : this.ratio * scale;
    if (r.getPixelRatio() !== ratio) r.setPixelRatio(ratio);
    r.info.reset();
    // Startup and manual stepping do not contribute to the frame budget.
    if (app.s.adaptive && this.budget.cooldown <= 0) this.clock.begin();
    try {
      if (land.tier !== q || fx.tier !== q || fx.detailCount !== fx.rigs.size) {
        sceneDetail(land.scene, q);
        land.tier = fx.tier = q;
        fx.detailCount = fx.rigs.size;
      }
      const mirror = land.mirror;
      const refresh = mirror && q && mirror.refresh(camera, this.budget.level);
      preparePilots(
        fx.rigs,
        camera,
        r.domElement.height * (hdr ? scale : 1),
        q,
        refresh,
        this.batched ? land.scene : null,
        cabin ? fx.rigs.get(app.sim.player.key) : null
      );
      if (mirror) {
        try {
          mirror.draw(r, land.scene, camera, q, refresh, scale);
        } finally {
          if (refresh) restorePilots(fx.rigs);
        }
      }
      if (cabin) {
        cockpit.prepare(app);
        if (cockpit.tier !== q) {
          sceneDetail(cockpit.hull, q);
          cockpit.tier = q;
        }
        cockpit.mask(fx.rigs.get(app.sim.player.key));
        r.clippingPlanes = cockpit.outside;
      }
      this.optics.draw({
        land,
        camera,
        settings: app.s,
        sim: app.sim,
        dt,
        beams: fx.lightPaths,
        cabin: cabin ? cockpit : null,
        scale
      });
    } finally {
      if (cabin) {
        r.clippingPlanes = planes;
        cockpit.restore();
      }
      for (const rec of fx.rigs.values()) rec.batch?.end();
      this.clock.end();
      this.collect();
    }
  }
}
