import { bytes } from '../resources/bytes.js';
import { cues } from './cues.js';
import { opening, callFor, threat, routine, order, urgent, critical } from './orders.js';

// Keep the order and response in one small first request. A cached scene can
// be playable before a cold operations bank downloads on a slow connection.
const banks = {
  comms: ['dispatch', 'comms'],
  raid: ['raid', 'ops', 'comms'],
  escort: ['escort', 'ops', 'comms'],
  mission: ['mission', 'comms', 'escort']
};

// One mark can draw fire every few seconds. Keep its visual warning each
// time, but let a new objective use the same recording sooner.
function repeatDelay(id, priority) {
  if (priority === order) return 2;
  if (priority === critical) return 6;
  if (id === 'target') return 20;
  return priority === urgent ? 12 : 18;
}

// One half-duplex radio per listener. A pending instruction replaces stale chatter;
// never queue up old action reports while audio is loading or the clock is paused.
export class BattleRadio {
  constructor(context, output, bed, files) {
    this.ctx = context;
    this.files = files;
    // Make a narrow space for consonants during transmissions without
    // taking the impact out of the bass or changing the weapons themselves.
    const presence = context.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 1650;
    presence.Q.value = .92;
    presence.gain.value = 0;
    bed.connect(presence).connect(output);
    this.presence = presence.gain;
    this.bed = bed.gain;
    this.normal = bed.gain.value;
    this.output = context.createGain();
    this.output.connect(output);
    this.cache = new Map();
    this.variation = 0;
    this.select(null);
  }

  select(mode) {
    this.stop();
    this.mode = mode;
    this.started = false;
    this.lastStrike = null;
    this.listener = null;
    this.lastSpoken = new Map();
    this.nextScan = this.quietUntil = this.nextAlert = 0;
    // Keep common calls and the tiny preview hot, but release the previous operation.
    for (const [key, entry] of this.cache)
      if (entry.failed || (key !== 'comms' && key !== 'dispatch' && !banks[mode]?.includes(key))) this.cache.delete(key);
  }

  load(key) {
    const old = this.cache.get(key);
    if (old) return old.ready;
    const entry = {};
    this.cache.set(key, entry);
    entry.ready = bytes(this.files[key])
      .then(data => this.ctx.decodeAudioData(data.slice().buffer))
      .then(buffer => (entry.buffer = buffer))
      .catch(error => {
        entry.failed = true;
        console.warn('战场无线电载入失败', key, error);
        return null;
      });
    return entry.ready;
  }

  // Start in parallel with the scene. Audio must never gate the simulation.
  prime(mode) {
    if (!mode || !this.level) return;
    for (const key of banks[mode]) this.load(key);
  }

  update(playing, settings, hidden) {
    const level = !hidden && settings.volume > 0 ? settings.radio / 100 : 0;
    this.level = level;
    this.output.gain.setTargetAtTime(level * 1.45, this.ctx.currentTime, .015);
    this.active = !!(playing && this.mode && level);
    if (!level || (!this.active && !this.previewing)) this.stop();
    if (this.active) this.prime(this.mode);
  }

  silence() {
    const t = this.ctx.currentTime;
    if (this.voice) {
      const { gain, source } = this.voice;
      gain.gain.setTargetAtTime(0, t, .007);
      source.stop(t + .035);
      this.voice = null;
    }
    this.bed.cancelScheduledValues(t);
    this.presence.cancelScheduledValues(t);
    this.bed.setTargetAtTime(this.normal, t, .065);
    this.presence.setTargetAtTime(0, t, .065);
  }

  stop() {
    this.silence();
    this.previewing = null;
    this.pending = null;
  }

  // Preview shares the exact decoded takes, level and bus used in combat.
  async preview() {
    this.stop();
    const token = this.previewing = {};
    if (this.cache.get('dispatch')?.failed) this.cache.delete('dispatch');
    const buffer = await this.load('dispatch');
    if (this.previewing !== token) return;
    if (!buffer || !this.level) {
      this.previewing = null;
      return false;
    }
    this.play('launch', routine, () => {
      if (this.previewing === token)
        this.play('copy', routine, () => { this.previewing = null; });
    });
    return true;
  }

  play(id, priority, done) {
    const cue = cues[id], buffer = this.cache.get(cue.bank)?.buffer;
    if (!buffer || cue.at + cue.length > buffer.duration) return;
    const c = this.ctx, t = c.currentTime, start = t + (this.voice ? .04 : .008);
    if (this.voice) this.silence();
    const source = c.createBufferSource(), gain = c.createGain();
    source.buffer = buffer;
    const pan = c.createStereoPanner?.();
    if (pan) {
      pan.pan.value = cue.pilot ? .085 : -.065;
      source.connect(pan).connect(gain);
    } else source.connect(gain);
    gain.connect(this.output);
    const end = start + cue.length;
    this.voice = { source, gain, id, cue, priority, start, end };
    source.onended = () => {
      source.disconnect();
      pan?.disconnect();
      gain.disconnect();
      if (this.voice?.source !== source) return;
      this.voice = null;
      done?.();
    };
    // Duck effects, score and atmosphere together. Leave the final limiter
    // and master volume in charge of both buses.
    this.bed.cancelScheduledValues(t);
    this.presence.cancelScheduledValues(t);
    this.presence.setTargetAtTime(-3.4 * this.level, t, .018);
    this.presence.setTargetAtTime(0, end - .06, .125);
    this.bed.setTargetAtTime(this.normal * (1 - .43 * this.level), t, .024);
    this.bed.setTargetAtTime(this.normal, end - .06, .13);
    source.start(start, cue.at, cue.length);
    return end;
  }

  offer(id, priority, reply) {
    const now = this.ctx.currentTime;
    if (priority === critical && id === 'raidStrike' && this.lastStrike === id) id = 'enemyUlt';
    if (!cues[id] || now < (this.lastSpoken.get(id) ?? -Infinity) + repeatDelay(id, priority)) return;
    if (priority === urgent && now < this.nextAlert) return;
    if (priority < order && !reply && now < this.quietUntil) return;
    if (this.pending && this.pending.priority > priority) return;
    // A wingman in a team match can borrow the escort pilot's reply.
    if (reply) this.load(cues[reply].bank);
    // A stagger window is short. Dropping a late call is better than
    // announcing a disabled boss when it has already started firing again.
    const ttl = id === 'raidPart' || id === 'raidFire' ? .8 :
      reply || priority === order ? 4.5 : priority >= urgent ? .48 : .76;
    this.pending = { id, priority, reply, due: now, expires: now + ttl };
  }

  event(event, sim) {
    if (!this.active || !this.started || sim.result || sim.cd > 0 || this.previewing) return;
    const line = callFor(event, sim, this.variation);
    if (line) this.offer(...line);
  }

  drive(sim) {
    if (!this.mode || this.previewing) return;
    if (sim.result) {
      if (this.voice || this.pending) this.stop();
      return;
    }
    const now = this.ctx.currentTime;
    if (this.listener !== sim.player.key) {
      if (this.listener) this.stop();
      this.listener = sim.player.key;
      this.quietUntil = this.nextAlert = 0;
    }
    if (!this.started && sim.cd <= (sim.mission ? 0 : 1.75)) {
      this.started = true;
      if (this.active && sim.t < 4) {
        const [id, reply] = opening(sim, this.variation++);
        this.offer(id, order, reply);
      }
    }
    if (!this.active || !this.started) return;
    if (!sim.cd && now >= this.nextScan && now >= this.nextAlert) {
      this.nextScan = now + .12;
      const warning = threat(sim);
      if (warning) this.offer(warning, urgent);
    }
    const request = this.pending;
    if (!request) return;
    if (now > request.expires || (sim.player.dead && request.priority < order)) {
      this.pending = null;
      return;
    }
    if (now < request.due) return;
    const { id, priority, reply } = request;
    if (this.voice && now < this.voice.end + .12 && !(priority >= order && priority > this.voice.priority)) return;
    const bank = cues[id].bank;
    // A mission can also use the standard launch exchange.
    if (!this.cache.has(bank)) this.load(bank);
    const entry = this.cache.get(bank);
    if (!entry || entry.failed) {
      this.pending = null;
      return;
    }
    if (!entry.buffer) return;
    const end = this.play(id, priority);
    this.pending = null;
    if (!end) return;
    this.variation++;
    if (priority === critical && sim.raid) this.lastStrike = id;
    this.lastSpoken.set(id, end);
    this.quietUntil = end + (priority === routine ? 5.2 : 3.1);
    if (priority >= urgent) this.nextAlert = end + 3;
    if (reply)
      this.pending = { id: reply, priority: routine, due: end + .22, expires: end + 1.25 };
  }
}
