import { facing } from './simulation/rules.js';

// A dragon pilot uses the same boost, energy, cooldowns and lock as a player.
// Chase through altitude changes, then spend the opponent's recovery circling
// to a firing angle instead of standing still or shooting an invulnerable suit.
export function flyDragon(s, a, b, d, clear, c, level) {
  const o = a.bot;
  if (a.act || a.hot || a.retreat || a.tech) return;
  if (a.dash) {
    // The next decision can fall inside the initial 180 ms impulse.
    // Keep Shift held so the 160 ms sprint threshold survives that tick.
    if (a.lockRush && clear && d > 23 && a.sprint > 0.16) {
      c.dashHeld = true;
      c.x = 0;
      c.z = 1;
      c.up = c.down = false;
    }
    return;
  }
  const opening = b.stun || b.broken || b.recovery;
  const reset = !a.awake && !opening && !a.chain && !a.rail && a.max - a.hp >= 410;
  const ranged = !a.awake && !o.aggressive && !opening && !a.chain && (!a.sub || !a.gatling || !a.headGun);
  const orbit = b.down || b.inv > 0.12 || !clear || (o.covering && d < 32) ||
    (reset || ranged) && d < 61;
  const chase = clear && !orbit && d > (opening || a.awake || o.running ? 15 : 25);
  o.running = a.sprint > (o.running ? 0.16 : 0.34) && chase;
  if (o.running) {
    c.z = 1;
    c.x = 0;
    c.up = c.down = false;
    c.dashHeld = true;
  } else if (orbit || (clear && d < 25 && !opening && !a.chain)) {
    c.x = o.direction;
    c.z = !clear ? 0.35 : reset && d < 36 ? -0.85 : d < 11 ? -0.42 : d > 20 && !orbit ? 0.52 : 0.1;
    c.dashHeld = a.sprint > 0.38 && !a.recovery;
  }
  // A held sprint cannot initiate an impulse. Tap once on a fresh lane,
  // leaving enough energy to dodge and still use the next sword skill.
  if (!level || a.dashCD || a.recovery || a.energy < 47 || s.t < o.sinceDash || facing(a, b) > 0.88) return;
  const close = chase && d > 32 && !(a.awake && !a.ex && d < 51);
  const flank = !clear || (b.guard && d < 24) || (b.down && d < 17) || (reset && d < 20);
  if (close || flank) {
    c.dash = true;
    c.up = c.down = false;
    c.x = close ? 0 : o.direction;
    c.z = close ? 1 : reset && d < 20 ? -1 : 0;
    o.sinceDash = s.t + (level === 2 ? 1.18 : 1.7);
  }
}

// Choose between useful moves, with a seeded tie break. No fixed rotation:
// a lateral target favours spread, an opening favours a close follow-up,
// and a stationary hull is a good target for a full Phoenix volley.
export function dragonAttack(s, a, b, d, c, { aim, ready, melee, punish, mark, full, level }) {
  const o = a.bot;
  if (a.dash || a.recovery || a.retreat) return;
  if (full && d <= a.st.range) {
    c.dash = false;
    c.ult = true;
    return;
  }
  if (!aim) return;
  if (c.dash && c.z < 0) return;
  const follow = melee && (a.chain || a.riposte || (punish && !a.awake));
  const special = s.t >= o.skill;
  const counterCut = (b.act?.kind === 'slash' || b.act?.kind === 'thrust') && !b.act.connected && !b.act.blocked;
  const canShoot = d < a.st.range && a.mag && !a.reload && !a.cd;
  // Shoot into the approach before committing to the 360 ms wind-up.
  // Read the actual hit on the next decision; a blocked shot gives no confirm.
  if (canShoot && !b.port && !follow && !punish && !mark && !b.guard &&
      (counterCut || (a.awake && d > 24 && d < 40 && !a.ex) || (!a.awake && d > 22 && !o.aggressive))) {
    c.dash = false;
    c.fire = true;
    return;
  }
  let best = 0, move;
  function consider(button, score) {
    const last = o.used?.[button];
    const weight = score + s.rand() * 0.62 - (last && s.t - last < 10 ? 0.42 : 0);
    if (weight > best) {
      best = weight;
      move = button;
    }
  }
  if (melee && (!o.caution || s.t >= o.caution || follow)) consider('melee', follow ? 2 : 0.86);
  if (special && a.awake) {
    // 0.36 s of forward thrust followed by a 15 m sweep. Keep a margin
    // below theoretical reach for a moving opponent.
    if (ready && !a.ex && !counterCut && d > 16 && d <= 51 && (b.port || mark || punish || d >= 35))
      consider('ex', d > 25 ? 1.8 : 1.1);
    if (!a.sub && d < 25) consider('sub', punish ? 1.58 : 1);
    if (!a.headGun && d < 19) {
      const crowded = s.opponents(a).some(q => q !== b && q.p.distanceTo(a.p) < 20);
      consider('vulcan', b.guard || crowded ? 1.65 : 1);
    }
  } else if (special) {
    if (!a.rail && a.max - a.hp >= 410 && d > 27 && !b.act && !mark) consider('rail', a.hp < a.max * 0.5 ? 2.5 : 1.5);
    if (ready && !a.ex && d < 36) consider('ex', d > 17 || b.guard ? 1.22 : 1);
    if (!a.gatling && d > 14 && d < 78) consider('ice', b.dash || b.sprinting || Math.abs(b.strafe) > 0.5 ? 1.54 : 1);
    if (!a.sub && d > 13 && d < 112) consider('sub', b.port || d > 48 ? 1.34 : 1.02);
    if (!a.headGun && d < 132) consider('vulcan', d > 30 || b.act ? 1.18 : 0.9);
  }
  if (move) {
    (o.used ??= {})[move] = s.t;
    c.dash = c.dashHeld = c.up = c.down = false;
    if (move === 'melee') {
      // The normal K input already supports plunge, lift, flank and stab.
      const dive = a.airborne && a.p.y > b.p.y + 3;
      const lift = !b.port && !b.airborne && !a.chain && a.sprint > 0.33 && d < 15 && s.rand() < 0.36;
      c.down = dive;
      c.x = !dive && !lift && !follow && d < 19 ? o.direction : 0;
      c.z = lift ? -1 : c.x || dive ? 0 : 1;
      c.melee = true;
      if (!level) o.caution = s.t + 1.45;
    } else {
      if (move === 'ice') c.assist = c.fire = true;
      else c[move] = true;
      o.skill = s.t + (level ? 0.69 : 1.25);
    }
  } else if (!c.dash && canShoot) c.fire = true;
  else if (a.mag < 2 && !a.reload && d > 74) c.reload = true;
}
