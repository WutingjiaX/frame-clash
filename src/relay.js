import { Battle, centerOf, right } from './battle.js';
import { gainBurst } from './common.js';
import { arenaPad } from './formation.js';
import { assignLevels, PERFECT } from './pilotLevels.js';
import { RELAY } from './content/modes.js';
import { poolFor, draw, enemyWaves, waves, repair } from './content/relay.js';

const alive = a => a && !a.dead && a.hp > 0;
const heal = (a, n) => {
  if (alive(a)) a.hp = Math.min(a.max, a.hp + Math.round(n));
};
function cool(a, t) {
  for (const key of ['sub', 'ex', 'silo', 'rail']) if (a[key] > 0) a[key] = Math.max(0, a[key] - t);
}

export class Relay extends Battle {
  constructor(cfg = {}, seed) {
    super({ ...cfg, mode: RELAY, online: false, kits: cfg.kits?.slice(0, 1) }, seed);
  }
  setupActors() {
    this.relay = true;
    this.pool = poolFor(this.cfg.slot);
    this.lineup = enemyWaves(this.seed);
    this.levels = {};
    this.cleared = 0;
    this.abilities = [];
    this.specials = [];
    this.enterWave(1);
    this.draft();
  }
  draft() {
    this.phase = 'draft';
    this.offer = draw(this.pool, this.levels, this.seed, this.cleared + 1);
  }
  get equipped() {
    return this.pool.filter(c => this.levels[c.id]).map(c => ({ ...c, rank: this.levels[c.id] }));
  }
  choose(code) {
    if (this.phase !== 'draft' || typeof code !== 'string' || !/^[0-4]{2}$/.test(code) || code[0] === code[1])
      return false;
    for (const i of code) {
      const c = this.offer[i];
      this.levels[c.id] = c.rank;
    }
    if (this.cleared) this.enterWave(this.cleared + 1);
    const p = this.hero,
      L = this.levels;
    p.st = { ...p.st, boost: p.st.boost + 20 * (L.flow || 0) };
    p.energy = p.st.boost;
    const max = p.max + 500 * (L.armor || 0);
    p.hp += max - p.max;
    p.max = max;
    this.abilities = this.equipped.filter(c => c.type === '主动');
    this.specials = this.equipped.filter(c => c.exclusive);
    this.offer = [];
    this.phase = 'fight';
    return true;
  }
  enterWave(wave) {
    const old = wave > 1 ? this.hero : null;
    this.wave = wave;
    this.readyAt = { orbit: this.t + 3 };
    this.notice = null;
    this.fused = false;
    this.combo = this.comboDmg = this.comboTimer = this.halt = 0;
    this.comboTarget = this.fatalTarget = null;
    for (const key of ['actors', 'bots', 'shots', 'zones', 'drones', 'scheduled']) this[key] = [];
    const p = (this.hero = this.player = this.spawn(this.cfg.slot, 0, ...arenaPad(0), !this.watching));
    p.procNames = Object.fromEntries(this.pool.map(c => [c.id, c.name]));
    if (old) {
      for (const key of [
        'shots',
        'hit',
        'dealt',
        'received',
        'kills',
        'deaths',
        'escortKills',
        'weaponDamage',
        'deflects',
        'defense',
        'highCombo',
        'gauge',
        'cutGauge',
        'awake',
        'resolve',
        'fatigue',
        'resonance'
      ])
        p[key] = old[key];
      if (p.desk) {
        p.desk.level = old.desk.level;
        p.desk.skills = [...old.desk.skills];
        p.max += 120 * p.desk.level;
      }
      // Keep absolute missing HP across upgrades. Repair is based on the previous maximum.
      p.hp = p.max - (old.max - old.hp) + Math.min(old.max - old.hp, Math.round((old.max * repair) / 100));
      p.inv = 0.8;
      this.cd = 0;
    }
    if (this.watching) {
      p.bot.pilot = true;
      p.badge = 'A1';
      p.tint = '#64e4ff';
    }
    for (const [i, id] of this.lineup[wave - 1].entries()) {
      const [x, z] = arenaPad(i);
      const b = this.spawn(id, 1, -x, -z);
      b.hp = b.max = Math.round(b.max * (0.28 + 0.055 * wave));
      b.target = p;
      b.yaw = Math.atan2(p.p.x - b.p.x, p.p.z - b.p.z);
      b.gauge = 0;
      b.bot.skill = this.t + 1.1 + i * 0.72;
      if (this.watching) {
        b.badge = 'B' + (i + 1);
        b.tint = '#ff7669';
      }
    }
    this.findTarget(p);
    assignLevels(this);
    this.readCommands = this.actors.some(a => a.aiLevel === PERFECT);
  }
  step(dt, input = {}) {
    if (this.phase === 'fight') super.step(dt, input);
  }
  checkResult() {
    if (this.phase !== 'fight') return;
    const win = alive(this.hero);
    if (win) {
      if (this.living(1).length) return;
      this.cleared = this.wave;
      if (this.cleared < waves.length) return this.draft();
    }
    this.phase = 'end';
    this.result = {
      ...this.resultStats(win),
      cleared: this.cleared,
      winner: win ? 0 : 1,
      build: this.equipped.map(({ name, rank }) => ({ name, rank }))
    };
    this.emit('end', { result: this.result });
  }
  signal(id) {
    const c = this.pool.find(c => c.id === id);
    this.notice = { label: c.name + ' Lv.' + this.levels[id], until: this.t + 1.1 };
  }
  ready(id) {
    return !(this.readyAt[id] > this.t);
  }
  zap(b, from, amount, id) {
    if (!alive(b) || !alive(this.hero)) return;
    const to = centerOf(b);
    this.emit('beam', { a: this.hero, from, to, kind: id, width: 0.59, duration: 0.2 });
    return this.damage(this.hero, b, amount, id, to, false, to.clone().sub(from));
  }
  activate() {
    const p = this.hero;
    for (const { id, rank: n, cooldown } of this.abilities) {
      if (!this.ready(id)) continue;
      const enemies = this.living(1);
      if (!enemies.length) break;
      if (id === 'med') {
        if (p.hp >= p.max) continue;
        heal(p, 220 + 160 * n);
      } else if (id === 'phase') p.inv = Math.max(p.inv, 1 + 0.45 * n);
      else if (id === 'reset') {
        p.mag = p.st.mag;
        p.reload = 0;
        cool(p, 2 + n);
      } else if (id === 'sky') for (const b of enemies) this.zap(b, centerOf(b, 35), 220 + 105 * n, id);
      else if (id === 'well') {
        const focus = centerOf(alive(p.target) ? p.target : enemies[0]);
        for (const b of enemies) {
          if (this.zap(b, focus.clone().addScaledVector(right(p.yaw), 3), 120 + 90 * n, id))
            b.kick.addScaledVector(focus.clone().sub(centerOf(b)).normalize(), 95);
        }
      }
      this.readyAt[id] = this.t + cooldown;
    }
  }
  updateActor(a, cmd, dt) {
    if (a === this.hero) {
      const L = this.levels;
      if (L.relay) cool(a, dt * 0.28 * L.relay);
      if (L.flow) a.dashCD = Math.max(0, a.dashCD - dt * 0.3 * L.flow);
      if (this.watching || cmd.dummy || cmd.order) this.activate();
      if (L.orbit && this.ready('orbit') && alive(a.target)) {
        this.readyAt.orbit = this.t + 3;
        this.signal('orbit');
        this.zap(a.target, centerOf(a, 7).addScaledVector(right(a.yaw), 5), 90 * L.orbit, 'orbit');
      }
    }
    super.updateActor(a, cmd, dt);
  }
  damage(a, b, value, kind, ...rest) {
    const p = this.hero,
      L = this.levels,
      before = b.hp;
    const skills = a === p ? this.specials?.filter(c => c.tags.includes(kind)) : [];
    if (a === p) {
      value *= 1 + 0.14 * (L.power || 0);
      for (const c of skills) if (c.effect === 'power') value *= 1 + (c.rank * c.value) / 100;
    } else if (b === p) value *= 0.48 + 0.035 * this.wave;
    const hit = super.damage(a, b, value, kind, ...rest);
    if (!(before > b.hp)) return hit;
    if (b === p && L.fuse && !this.fused && alive(p) && p.hp < p.max * 0.35) {
      this.fused = true;
      this.signal('fuse');
      heal(p, 250 + 240 * L.fuse);
    }
    if (a !== p) return hit;
    if (L.edge && ['slash', 'thrust'].includes(kind)) heal(p, (before - Math.max(0, b.hp)) * 0.11 * L.edge);
    if (b.dead && L.burst) {
      this.signal('burst');
      gainBurst(p, 8 * L.burst);
      const pos = centerOf(b);
      this.schedule(0.06, () => this.blast(p, pos, 300 * L.burst, 36, 'burst'));
    }
    for (const { effect, id, rank, value } of skills) {
      if (effect === 'power' || !this.ready(id)) continue;
      this.readyAt[id] = this.t + 0.6;
      this.signal(id);
      const n = rank * value;
      if (effect === 'bank') p.bank = Math.min(100, p.bank + n);
      if (effect === 'gauge') gainBurst(p, n);
      if (effect === 'heal') heal(p, n);
      if (effect === 'cool') cool(p, n);
      if (effect === 'echo') this.schedule(0.09, () => this.zap(b, centerOf(p, 6), n, id));
      if (effect === 'splash') {
        const pos = centerOf(b);
        this.schedule(0.07, () => this.blast(p, pos, n, 24, id));
      }
    }
    return hit;
  }
  emit(type, data = {}) {
    super.emit(type, data);
    const p = this.hero,
      L = this.levels;
    if (!alive(p) || this.phase !== 'fight') return;
    if (L.counter && ((type === 'parry' && data.b === p) || (type === 'evade' && data.a === p))) {
      this.signal('counter');
      this.schedule(0.06, () => {
        for (const b of this.living(1)) this.zap(b, centerOf(b, 18), 170 * L.counter, 'counter');
      });
    }
    if (type === 'dash' && data.a === p && L.tail && this.ready('tail') && alive(p.target)) {
      this.readyAt.tail = this.t + 3;
      this.signal('tail');
      for (let i = 0; i < 2 + L.tail; i++)
        this.schedule(i * 0.054, () => {
          const b = p.target;
          if (!alive(p) || !alive(b)) return;
          const pos = centerOf(p, 5).addScaledVector(right(p.yaw), i % 2 ? 2 : -2);
          const v = centerOf(b).sub(pos).normalize().multiplyScalar(75);
          this.shots.push({
            key: ++this.lastID,
            a: p,
            b,
            p: pos,
            v,
            type: 'missile',
            damageKind: 'tail',
            dmg: 65,
            radius: 0.42,
            age: 0,
            life: 3.1,
            track: true
          });
        });
    }
  }
}
