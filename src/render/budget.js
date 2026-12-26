// Measure wall time, never the simulation clock. Slow motion, fast-forward,
// hit stop, tabs suspended by the OS and a single shader compile must not
// resize the drawing buffers. Prefer a stable resolution to chasing each dip.
const scales = [1, 0.9, 0.8, 0.7, 0.62];
export class FrameBudget {
  constructor() {
    this.reset();
  }
  reset() {
    this.level = 0;
    this.cooldown = 0.5;
    this.stable = 0;
    this.frame = 0;
    this.clearWindow();
  }
  clearWindow() {
    this.samples = 0;
    this.slow = 0;
    this.total = 0;
  }
  get scale() {
    return scales[this.level];
  }
  sample(seconds, enabled = true, gpuMs = 0) {
    if (!enabled) {
      if (this.level || this.samples) this.reset();
      return;
    }
    if (!(seconds > 0) || seconds > 0.25) return;
    this.frame++;
    if (this.cooldown > 0) {
      this.cooldown -= seconds;
      return;
    }
    const ms = Math.min(seconds * 1000, 50);
    this.total += ms;
    if (ms > 19.6) this.slow++;
    if (++this.samples < 24 && this.total < 750) return;
    const average = this.total / this.samples,
      miss = this.slow / this.samples;
    // On browsers with a reliable GPU query, don't discard image detail to
    // compensate for a bottleneck that is entirely on the CPU.
    const over = miss > 0.24 && average > 18.6 && (gpuMs <= 0 || gpuMs > 10);
    const healthy = miss < 0.08 && average < 17.35 && gpuMs < 13.5;
    const previous = this.level;
    if (over) {
      this.level = Math.min(scales.length - 1, this.level + (average > 32 ? 2 : 1));
      this.stable = 0;
    } else {
      this.stable = healthy ? this.stable + this.total : 0;
      if (this.stable >= 3500 && this.level > 0) {
        this.level--;
        this.stable = 0;
      }
    }
    if (this.level !== previous) this.cooldown = 0.8;
    this.clearWindow();
  }
}

// One outstanding query, sampled infrequently. Never ask the driver to wait.
export class GpuClock {
  constructor(renderer) {
    this.gl = renderer.getContext();
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.reset();
  }
  // Query handles and GPU time belong to the stage that produced them.
  // Retire the outstanding query before the renderer releases its programs.
  reset() {
    this.end();
    if (this.query) this.gl.deleteQuery(this.query);
    this.query = null;
    this.ms = 0;
    this.index = 0;
  }
  begin() {
    const { gl, ext } = this;
    if (!ext || ++this.index % 8 !== 0) return;
    if (this.query) {
      if (!gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) return;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        const ms = gl.getQueryParameter(this.query, gl.QUERY_RESULT) * 1e-6;
        this.ms = this.ms ? 0.67 * this.ms + 0.33 * ms : ms;
      } else this.ms = 0;
      gl.deleteQuery(this.query);
      this.query = null;
    }
    this.query = gl.createQuery();
    if (this.query) {
      gl.beginQuery(ext.TIME_ELAPSED_EXT, this.query);
      this.running = true;
    }
  }
  end() {
    if (this.running) {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.running = false;
    }
  }
}
