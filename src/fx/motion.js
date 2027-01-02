import { SIEGE, RAPTOR } from '../content/roster.js';
import { spinWindow } from '../impulseForm.js';
import { V, sides, sat, rand } from '../common.js';
import { right, forward, centerOf } from '../simulation/rules.js';
import { contactPhase } from '../melee.js';
import { swingProgress } from '../swingMotion.js';
import { skid } from '../knockdown.js';
import { white } from './palette.js';
export function trailsFor(fx, rec, a, c, t, dt, poseDT) {
  const { rig, trails } = rec;
  for (let i = 0; i < trails.length; i++) {
    const b = rig.blades[i],
      h = a.act;
    const phase = h ? swingProgress(h) - contactPhase(h) : 1;
    const live = h?.spin
      ? phase >= spinWindow.start && phase <= spinWindow.end
      : phase > (h?.knife ? -0.148 : -0.235) && phase < (h?.knife ? 0.27 : 0.335);
    const special = a.st.dragon && h?.dragon != null;
    const on = a.st.zeta ? b.node.visible && (h?.z==='breaker' ? h.t>1&&h.t<1.43 : h?.z==='dive'||h?.z==='bayonet'||live) : a.st.unicorn && h?.rx!=null ? b.node.visible : special ? !!rig.trail && b.node.visible :
      !!h &&
      (a.id !== SIEGE || h.style === 'dive' || h.style === 'lift' || h.style === 'flank') &&
      b.node.visible &&
      live &&
      (h.form ||
        (h.knife
          ? i === 0
          : h.assault ||
            h.over ||
            h.spin ||
            b.s === ((a.st.pt30 && h.step === 0) || ((a.id === RAPTOR || a.st.sword || h.tonfa) && h.step % 2) ? 1 : -1)));
    // Freeze the cut ribbon with the grip, without joining two swings.
    if (rig.impulse && on) {
      trails[i].color.setHex(
        h.form ? (i ? 0xff365d : 0xf60934) : h.knife ? 0xffcb78 : h.assault ? 0xff164c : b.edgeColor
      );
      trails[i].life = h.form ? (h.form === 'cleave' ? 0.21 : 0.138) : h.knife ? 0.115 : h.assault ? 0.175 : 0.278;
    }
    if (a.st.unicorn && on) {
      trails[i].life = h.rx === 3 ? .092 : h.tonfa || h.rx === 4 ? .154 : .224;
    }
    if (a.st.dragon && on) {
      trails[i].life = h.dragon === 2 ? .092 : .17;
      trails[i].color.setHex(rig.form === 'tiger' ? 0x80eaff : 0xffc330);
    }
    // Counting hits here used to erase the arc on the very frame the
    // blade landed. A new arc starts with the next draw, even on a miss.
    const swing = h?.rx === 4 ? -(a.attackNum * 8 + rig.cutIndex + 1) : special ? h.dragon + '/' + rig.trail : a.attackNum;
    if (on && trails[i].swing !== swing) {
      trails[i].nodes.length = 0;
      trails[i].swing = swing;
    }
    trails[i].update(on, a.hitStop && on ? dt * 0.23 : dt);
    if (on) {
      const tip = b.tip.getWorldPosition(V());
      const hue = h.form ? 0xff2442 : h.knife ? 0xffc868 : h.assault ? 0xff1741 : rig.motion || a.st.unicorn ? b.edgeColor : c;
      if (!a.desk && !h.knife && b.base && hue != null) {
        const point = b.base.getWorldPosition(V()).lerp(tip, .29);
        fx.lightPool.emit(point, hue, h.form || h.over ? 124 : 66, 26, b);
      }
      fx.glow(tip, h.knife ? 0.88 : 1.92, hue, h.knife ? 0.46 : 0.68);
      if (h.assault && !h.step && phase < 0 && a.v.lengthSq() > 400) {
        const from = b.base.getWorldPosition(V()),
          tail = from.clone().addScaledVector(a.v, -0.063);
        fx.flares.segment(from, tail, 0.19, hue, 0.9);
        fx.cores.segment(from, tail, 0.042, white, 0.96);
      }
      if (rig.motion || a.st.unicorn || h.knife || h.assault || h.form) {
        // A white-hot rim follows the path of the real tip. Split at
        // the next attack so the blade never draws between two cuts.
        const history = trails[i].nodes;
        for (let j = 1; j < history.length; j++) {
          const cur = history[j],
            prev = history[j - 1];
          if (cur.t - prev.t > 0.047) break;
          const light = 1 - cur.t / trails[i].life;
          fx.flares.segment(prev.to, cur.to, (h.knife ? 0.056 : 0.111) * light, hue, 1.24 * light);
          fx.cores.segment(prev.to, cur.to, (h.knife ? 0.021 : 0.039) * light, 0xffdff9, light);
        }
      }
    }
  }
}
export function thrusters(fx, rec, a, c, t, dt, poseDT) {
  const { rig, jets } = rec;
  if (a.down) {
    const d = a.down,
      age = d.groundAt - a.fall;
    if (d.groundAt && age < skid && dt > 0) {
      const p = a.p.clone().addScaledVector(right(a.yaw), rand(-1.65, 1.65));
      p.y += 0.13;
      const v = a.impact.dir.clone().multiplyScalar(rand(-26, -9) * (1 - age / skid));
      v.y = rand(0.35, 2.4);
      fx.chunk(p, v, 0xffab3a, rand(0.035, 0.09), rand(0.08, 0.21), 'spark', 12);
    }
    // Two independent attitude jets are attached to the live nozzle bones.
    if (rig.jetPulse > 0.025) {
      for (const { thrust, s } of rig.nozzles) {
        const p = thrust.getWorldPosition(V()),
          side = s || 1;
        const dir =
          d.dir && d.move !== 'lift' && d.move !== 'stand'
            ? d.dir.clone().negate()
            : right(a.yaw).multiplyScalar(side * 0.48);
        dir.y = d.space && !d.move ? side : -1;
        const power = rig.jetPulse * (0.92 + 0.08 * Math.sin(84 * t + side));
        const end = p.clone().addScaledVector(dir, 2.55 * power);
        if (!d.space) end.y = Math.max(a.ground + 0.07, end.y);
        fx.beam(p, end, 0.15 * power, c);
        fx.glow(p, 1.56 * power, c);
      }
    }
  }
  if (a.tech) {
    const power = Math.sin((Math.PI * a.tech) / a.techDuration);
    for (const side of sides) {
      const p = centerOf(a, 1.55).addScaledVector(right(a.yaw), side * 0.95);
      const end = p.clone().addScaledVector(a.ddir, -2.7 * power);
      end.y -= 1.7 * power;
      fx.beam(p, end, 0.19, c);
      fx.glow(p, 1.34 * power, c);
    }
  }
  // Braking vents live on the moving greaves. A short diffuse bloom
  // and drifting particles, never a solid weapon beam out of the pelvis.
  const accel = a.motion?.thrust;
  if (accel && !a.down && !a.tech && !a.desk && !a.hitStop) {
    const f = forward(a.yaw), r = right(a.yaw);
    const burn = sat(Math.max(-accel.dot(f), Math.abs(accel.dot(r)) * .82) / 490);
    if (burn > .11 || a.retreat > 0) {
      rec.counterJet = (a.retreat ? a.ddir : accel).clone().normalize().negate();
      rec.flare = Math.max(rec.flare || 0, a.retreat ? 1 : burn);
    }
    if (rec.flare > .051) {
      const n = rec.counterJet, side = n.dot(r);
      for (const leg of rig.legs || []) {
        if (!leg.ankle || side * leg.s < -.31) continue;
        const p = leg.ankle.getWorldPosition(V()).addScaledVector(r, leg.s * .38);
        p.y += .35;
        const force = rec.flare;
        fx.glow(p, 1.36 * force, 0x62baff, .74);
        fx.glow(p, .59 * force, white, .95);
        if (poseDT > 0 && fx.particleCount < 520 && Math.random() < poseDT * 62) {
          const v = n.clone().addScaledVector(r, .55 * leg.s).multiplyScalar(10 * force);
          v.y = -5;
          fx.chunk(p, v, 0x91dbff, .085, .095, 'spark');
        }
      }
    }
  }
  if (rec.flare) rec.flare *= Math.exp(-dt * 22);
  const boost = a.bladeBind?.heavy || a.dash > 0 || a.speed > a.st.speed * 1.38 || a.v.y > 24;
  for (let i = 0; i < jets.length; i++) {
    jets[i].update(boost, dt);
    rec.heels[i].update(boost || (!a.airborne && a.speed > 0.83 * a.st.speed), dt);
  }
  if (
    !a.airborne &&
    a.speed > a.st.speed * 0.86 &&
    poseDT > 0 &&
    fx.particleCount < 550 &&
    Math.random() < poseDT * (boost ? 60 : 22)
  ) {
    const skid = a.p.clone().addScaledVector(right(a.yaw), Math.random() < 0.5 ? -1.12 : 1.12);
    skid.y += 0.14;
    fx.chunk(
      skid,
      a.v
        .clone()
        .multiplyScalar(-0.26)
        .add(V(0, rand(1, 4), 0)),
      0xffc977,
      0.039,
      rand(0.089, 0.176),
      'spark',
      21
    );
    if (boost) fx.chunk(skid, V(0, 0.9, 0), 0xaaa9a6, 1.75, 0.24, 'smoke', -0.2);
  }
  if ((boost || a.rising) && poseDT > 0 && fx.particleCount < 620) {
    const v = (accel?.lengthSq() > 100 ? accel : a.v).clone().normalize();
    for (const nozzle of rig.nozzles) {
      const p = nozzle.thrust.getWorldPosition(V());
      fx.chunk(
        p.addScaledVector(V().randomDirection(), rand(0, 0.58)),
        v.clone().multiplyScalar(rand(-11, -2.4)),
        c,
        rand(0.02, 0.117),
        rand(0.16, 0.46),
        'spark'
      );
    }
  }
  if (a.overdrive > 0) for (const n of rig.nozzles) fx.glow(n.thrust.getWorldPosition(V()), 4.3, c, 0.88);
}
