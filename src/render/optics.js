import { getNoise } from './sky.js';
import { monitor } from '../panorama.js';
import { T, sat } from '../common.js';
import { vertexShader, filter, composite } from './post.js';
// Everything lives for the lifetime of the renderer, including across retries.
export class Optics {
  constructor(renderer) {
    this.r = renderer;
    this.enabled = renderer.extensions.has('EXT_color_buffer_float');
    this.velocity = 0;
    this.shock = 0;
    if (!this.enabled) return;
    const target = (extra = {}) =>
      new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...extra });
    this.color = target({ depthBuffer: true, depthTexture: new T.DepthTexture(4, 4, T.UnsignedIntType) });
    this.small = target();
    this.wide = target();
    this.emission = target();
    const pass = (shader, values) =>
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader: shader,
        depthTest: false,
        depthWrite: false,
        uniforms: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }]))
      });
    this.blur = pass(filter, {
      sunScreen: new T.Vector3(),
      depthTex: this.color.depthTexture,
      src: null,
      stepUV: new T.Vector2(),
      bright: 0,
      emission: this.emission.texture,
      hasEmission: 0
    });
    this.mix = pass(composite, {
      src: this.color.texture,
      depthTex: this.color.depthTexture,
      nearBloom: this.small.texture,
      farBloom: this.wide.texture,
      pixel: new T.Vector2(),
      outputPixel: new T.Vector2(),
      planes: new T.Vector2(),
      speed: 0,
      shock: 0,
      stage: 0,
      cabin: 0,
      keyView: new T.Vector3(),
      detail: 0,
      sharpness: 0,
      viewToWorld: new T.Matrix4(),
      skyClock: 0,
      skyCells: getNoise(),
      emission: this.emission.texture,
      hasEmission: 0,
      clock: 0,
      projection: new T.Vector4(),
      lightStart: new T.Vector4(),
      lightEnd: new T.Vector4(),
      lightColor: new T.Vector4()
    });
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.blur);
    this.quad.frustumCulled = false;
  }
  monitor(texture) {
    this.screen ??= monitor(composite, this.mix?.uniforms, texture);
    return this.screen.raw;
  }
  draw({ land, camera: cam, settings, sim = null, dt, beams = null, cabin = null, scale = 1 }) {
    const { scene, sunDir: sun } = land;
    const r = this.r,
      quality = settings.quality;
    const canvas = r.domElement;
    if (!this.enabled || !quality) scale = 1;
    const w = Math.max(1, Math.round(canvas.width * scale)),
      h = Math.max(1, Math.round(canvas.height * scale));
    if (!quality || !this.enabled) {
      if (!cabin) {
        r.render(scene, cam);
        return;
      }
      const frame = (this.simple ??= new T.WebGLRenderTarget(w, h));
      frame.setSize(w, h);
      try {
        r.setRenderTarget(frame);
        r.render(scene, cam);
      } finally {
        r.setRenderTarget(null);
      }
      const panel = (cabin.panel.material = this.screen.raw);
      panel.uniforms.src.value = frame.texture;
      panel.uniforms.pixel.value.set(1 / w, 1 / h);
      panel.uniforms.clock.value = sim.t;
      r.render(cabin.interior, cam);
      return;
    }
    const { color, small, wide, quad } = this;
    if (color.width !== w || color.height !== h || this.quality !== quality) {
      if (this.quality !== quality) color.dispose();
      this.quality = quality;
      color.samples = quality === 2 ? 4 : 2;
      color.setSize(w, h);
      small.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      wide.setSize(Math.ceil(w / 10), Math.ceil(h / 10));
    }
    const active = !!beams?.layer.visible;
    try {
      if (active) beams.layer.visible = false;
      r.setRenderTarget(color);
      r.render(scene, cam);
      if (active) {
        // Depth is resolved before it is sampled. No feedback loop on the
        // multisample scene target and no second traversal of the stage.
        beams.layer.visible = true;
        beams.sampleDepth(color);
        this.emission.setSize(w, h);
        r.setRenderTarget(this.emission);
        r.render(beams.layer, cam);
      }
      quad.material = this.blur;
      const b = this.blur.uniforms;
      const u = this.mix.uniforms,
        projection = cam.projectionMatrix.elements;
      const key = u.keyView.value,
        point = b.sunScreen.value;
      if (sun) key.copy(sun).transformDirection(cam.matrixWorldInverse);
      u.viewToWorld.value.copy(cam.matrixWorld);
      u.skyClock.value = sim?.mission ? -1 : land.clock.value;
      u.projection.value.set(1 / projection[0], 1 / projection[5], projection[8], projection[9]);
      u.detail.value = (!sim || quality === 2) && scale >= 0.8 ? 1 : 0;
      u.sharpness.value = (sim ? 0.28 : 0.23) + 0.85 * (1 - scale);
      point.set(0, 0, 0);
      if (sim && key.z < -0.2 && scale >= 0.8) {
        point.x = 0.5 * (1 - projection[8] - (key.x * projection[0]) / key.z);
        point.y = 0.5 * (1 - projection[9] - (key.y * projection[5]) / key.z);
        point.z =
          Math.max(0, 1.52 - 1.65 * Math.hypot(point.x - 0.5, point.y - 0.5)) * (sim.cfg.map === 2 ? 0.27 : 1);
      }
      b.hasEmission.value = active ? 1 : 0;
      b.src.value = color.texture;
      b.stepUV.value.set(1.18 / w, 1.18 / h);
      b.bright.value = 1;
      r.setRenderTarget(small);
      r.render(quad, this.cam);
      b.hasEmission.value = 0;
      b.src.value = small.texture;
      b.stepUV.value.set(6.9 / w, 6.9 / h);
      b.bright.value = 0;
      r.setRenderTarget(wide);
      r.render(quad, this.cam);
      u.hasEmission.value = active ? 1 : 0;
      u.clock.value = beams?.time || 0;
      u.cabin.value = cabin ? 1.52 : 0;
      const source = active && beams.light;
      u.lightColor.value.w = 0;
      if (source?.gain > 0) {
        u.lightStart.value.copy(source.a).applyMatrix4(cam.matrixWorldInverse).w = source.radius;
        u.lightEnd.value.copy(source.b).applyMatrix4(cam.matrixWorldInverse).w = source.power;
        u.lightColor.value.set(source.color.r, source.color.g, source.color.b, source.gain);
      }
      u.outputPixel.value.set(1 / canvas.width, 1 / canvas.height);
      u.pixel.value.set(1 / w, 1 / h);
      u.planes.value.set(cam.near, cam.far);
      u.stage.value = !sim ? -1 : sim.entry?.ground ? 1 : sim.cfg.map;
      const a = sim?.player,
        v = !a ? 0 : sat((Math.max(a.speed, Math.abs(a.v.y)) - a.st.speed * 1.08) / 65);
      this.velocity += (v - this.velocity) * (1 - Math.exp(-dt * (v > this.velocity ? 35 : 10)));
      u.speed.value = sim && settings.shake ? this.velocity : 0;
      u.shock.value = sim && settings.shake ? this.shock : 0;
      this.shock *= Math.exp(-dt * 22);
      r.setRenderTarget(null);
      if (cabin) {
        cabin.panel.material = this.screen.enhanced;
        u.clock.value = sim.t;
        r.render(cabin.interior, cam);
      } else {
        quad.material = this.mix;
        r.render(quad, this.cam);
      }
    } finally {
      if (active) {
        beams.layer.visible = true;
        beams.sampleDepth(null);
      }
      r.setRenderTarget(null);
    }
  }
}
