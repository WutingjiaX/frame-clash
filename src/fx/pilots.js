import { rifleAt, bladeRifleAt, coreAt, coreTick } from '../thirtyTiming.js';
import { SIEGE } from '../content/roster.js';
import { dragonArt } from '../dragonArt.js';
import { signature } from '../awakeningArt.js';
import { propulsionArt } from '../impactArt.js';
import { sfLight } from '../freedomLight.js';
import { brace } from '../chronicle/brace.js';
import * as rocket from '../bazooka.js';
import { T, V, sat, rand } from '../common.js';
import { broken, SHIELD } from '../wear.js';
import { drawWear } from '../wreckage.js';
import { arrayVFX } from '../halo.js';
import { forward, centerOf } from '../simulation/rules.js';
import { drawModules } from '../moduleFx.js';
const q = new T.Quaternion();

import { hot, colorOf } from './palette.js';
import { trailsFor, thrusters } from './motion.js';
export function animatePilots(fx, sim, t, dt, poseDT, deck, cam) {
  const pilot = sim.player;
  for (const a of sim.actors) {
    if (a.breed) continue;
    const rec = fx.bind(a),
      { rig, shield, shadow, trails, jets } = rec;
    rig.root.visible = shadow.visible = !a.dead;
    if (a.dead) {
      signature(fx, rec, a, t, 0, true);
      if (rec.cone) rec.cone.visible = false;
      for (const trail of [...trails, ...jets, ...rec.heels]) trail.update(false, dt);
      continue;
    }
    if (a.hp < 0.34 * a.max && poseDT > 0 && Math.random() < poseDT * 23) {
      const p = centerOf(a, 5.7).addScaledVector(forward(a.yaw), -1.7);
      fx.chunk(p, V(rand(-2, 2), rand(3, 7), -1.3), 0x252934, rand(1.53, 2.67), rand(0.51, 1.21), 'smoke', -3);
      if (a.hp < 0.17 * a.max) fx.chunk(p, V(0, 3, 0), hot, 1.72, 0.184, 'flame');
    }
    rig.root.position.copy(a.p);
    rig.root.rotation.y = a.yaw;
    if (a === pilot && sim.entry?.solo) {
      const air = sim.entry;
      const f = sat((sim.t - air.soloAt) / 1.54) * (air.ground ? 1 - sat((sim.t - sim.stageAt) / 0.74) : 1);
      rig.root.rotation.set(-0.31 * f, a.yaw, air.cross * 0.25 * f, 'YXZ');
      rig.root.position.add(V(0, 4, 0)).sub(V(0, 4, 0).applyQuaternion(rig.root.quaternion));
    }
    if (rig.pt?.away) {
      for (const socket of rig.pt.away) socket.visible = true;
      rig.pt.away = null;
    }
    if (rig.studio) rig.studio.deployed = sim.drones.some((d) => d.a === a && d.age >= 0 && !d.back);
    if (a.bladeBind || !a.hitStop || !rec.inContact) rig.pose(a, t, rec.wasAlive ? poseDT : 0.38);
    if (rig.impulse) {
      rig.setDetailDistance(fx.quality === 0 ? Infinity : cam.position.distanceToSquared(a.p));
      for (const wing of [-1, 1]) {
        rig.studio.links[wing < 0 ? 'boomerangR' : 'boomerangL'].visible = !sim.drones.some(
          (d) => d.a === a && d.wing === wing && d.kind === 'wheel'
        );
      }
      const lock = rig.pole.locked;
      if (lock) {
        const pin = rig.pole.collar.getWorldPosition(V());
        if (!rec.latched) {
          fx.ring(pin, 2.6, 0xff334c, 0.19, forward(a.yaw));
          fx.hit(pin, 0xffba7d, 0.28);
          fx.shine(pin, 0xff3d2e, 64);
        }
        fx.glow(pin, 0.85, 0xff224c, 0.8);
        const h = a.act;
        if (h?.form === 'cleave' && h.t < h.contact * h.len) {
          const charge = sat(h.t / (h.contact * h.len));
          const tip = rig.blades[0].tip.getWorldPosition(V());
          fx.flares.segment(pin, tip, 0.21 * charge, 0xff133d, 1.25);
          fx.glow(tip, 1.73 * charge, 0xff405d, 1.36);
          if (poseDT > 0 && Math.random() < poseDT * 72) {
            const out = tip.clone().lerp(pin, Math.random() * 0.85);
            fx.chunk(out, V(rand(-3, 3), rand(3, 9), rand(-3, 3)), 0xff3751, 0.058, 0.21, 'spark');
          }
        }
      }
      rec.latched = lock;
      if (
        a.awake &&
        !a.hitStop &&
        (!deck || pilot !== a) &&
        (a.sprinting || a.dash || a.act || a.v.lengthSq() > 75) &&
        t >= (rec.nextEcho || 0)
      ) {
        fx.echoes.stamp(rig, a, centerOf(a), 0.26);
        rec.nextEcho = t + 0.065;
      }
    }
    if (a === pilot && sim.story) brace(fx, rig, sim.story, t, poseDT);
    drawWear(fx, rec, a, t, poseDT);
    if (rec.focus) rec.focus = Math.max(0, rec.focus - dt);
    propulsionArt(fx, rec, a, t, poseDT, !!deck && a === pilot);
    signature(fx, rec, a, t, poseDT, !!deck && a === pilot);
    if (a.st.unicorn && !a.custom && rig.guns?.[0]?.front) {
      const h=a.act;
      if (a.awake && !a.hitStop && (!deck || pilot!==a) && t >= (rec.nextEcho||0) &&
          (a.dash || a.sprinting || h?.velocity || h?.kind==='slash')) {
        fx.echoes.stamp(rig,a,centerOf(a),.235);
        rec.nextEcho=t+.072;
      }
      const charging=h?.rx===0&&!h.tick, finale=h?.rx===4&&h.nt&&h.t>2.69&&!h.final;
      if(charging||finale){
        const tip=rig.guns[0].front.getWorldPosition(V());
        fx.lightPaths.charge(tip,forward(a.yaw),0xff2981,sat(finale?(h.t-2.69)/.35:h.t/h.ignite),finale?3.2:1.86,true,a.key);
      }
      if(h?.rx===3&&!h.nt&&rig.shield?.visible){
        const face=rig.shield.localToWorld(V(0,0,.32));
        if(rec.bash!==a.attackNum&&h.t>=.079){
          rec.bash=a.attackNum;
          fx.ring(face,4.9,0x6ecaff,.19,forward(a.yaw));
        }
        // Shield face pulses on impact, independently of blade trails.
        const pulse=h.connected ? 1-sat((h.t-h.contactTime)/.14) : 0;
        const normal=V(0,0,1).transformDirection(rig.shield.matrixWorld);
        const field=sat(h.t/.082)*sat((h.len-h.t)/.11);
        fx.glow(face,(3.4+2.1*pulse)*field,0x51caff,.7);
        if(pulse && rec.shieldHit!==a.attackNum){
          rec.shieldHit=a.attackNum;
          fx.ring(face,7.1,0x86eaff,.24,normal);
          fx.shine(face,0x3acaff,192,22);
        }
        const v=V(1,0,0).transformDirection(rig.shield.matrixWorld);
        const up=V().crossVectors(normal,v);
        const center=face.clone().addScaledVector(normal,.19);
        let prev=center.clone().addScaledVector(up,2.6*field);
        for(let j=1;j<=12;j++){
          const angle=Math.PI*j/6;
          const to=center.clone().addScaledVector(up,Math.cos(angle)*2.6*field)
            .addScaledVector(v,Math.sin(angle)*1.73*field);
          fx.flares.segment(prev,to,.096,0x41caff,.82+pulse);
          fx.cores.segment(prev,to,.026,0xccffff,.92);
          prev=to;
        }
      }
      if(h?.rx===2&&h.nt){
        if(rec.jack!==h && h.tick){
          rec.jack=h;
          for(const y of [1,4,7])fx.ring(centerOf(a,y),32,0xff1745,.52,V(0,1,0));
        }
        fx.shine(centerOf(a,7),0xff0c48,220);
      }
    }
    if (a.st.dragon) dragonArt(fx, rec, a, t, poseDT, !!deck && a === pilot);
    if (a.rack) drawModules(fx, rec, sim, a, t, rec.wasAlive ? poseDT : 0.38);
    if (deck && a === pilot) deck.arms.pose(rig, deck);
    rec.inContact = a.hitStop > 0;
    rec.wasAlive = true;
    const c = colorOf(a),
      h = a.alt,
      k = 1 + sat(h * 0.048);
    shadow.visible = !sim.fleet;
    shadow.position.set(a.p.x, a.p.y - h + 0.062, a.p.z);
    shadow.material.opacity = 0.85 / (k * k);
    shadow.scale.set(5.6 * k, 4.2 * k, 1);
    shadow.rotation.z = a.yaw;
    if (a.nodes) {
      arrayVFX(fx, rec, a, c, t);
      rocket.backblast(fx, rig, a);
    }
    shield.visible =
      a.act?.dragon !== 4 &&
      !a.down &&
      !a.act?.support &&
      !a.field &&
      (a.guard || a.inv > 0.29 || (a.brace > 0.1 && a.act?.kind !== 'collapse' && !(a.st.sword && a.act?.over)));
    shield.material.uniforms.uTime.value = t;
    shield.material.uniforms.uColor.value.set(a.guard ? c : 0x4d99ff);
    shield.scale.setScalar(a.guard ? 1 : 0.92);
    if (a.guard && broken(a, SHIELD)) {
      shield.scale.multiplyScalar(0.61);
      shield.material.uniforms.uColor.value.set(0xff9744);
    }
    trailsFor(fx, rec, a, c, t, dt, poseDT);
    thrusters(fx, rec, a, c, t, dt, poseDT);
    if (rig.pt && a.act?.kind === 'gravity') {
      const time = a.act.t;
      for (const gun of rig.pt.guns) {
        const when = gun.s < 0 ? 0.29 : 0.479;
        const shot = time < when ? when : 1.016;
        const power = sat(1 - (shot - time) / (shot > 1 ? 0.32 : 0.16));
        if (time > shot || !power) continue;
        const pos = gun.tip.getWorldPosition(V());
        const axis = V(0, 1, 0).applyQuaternion(gun.barrelRoot.getWorldQuaternion(q));
        fx.lightPaths.charge(pos, axis, 0xbd0015, power, shot > 1 ? 2.46 : 1.65, true, a.key + gun.s);
        fx.lightPaths.umbra.put(
          pos,
          pos.clone().addScaledVector(axis, 0.08),
          power * (shot > 1 ? 1.21 : 0.83),
          9,
          new T.Color(0x920008),
          power,
          0,
          time,
          a.key
        );
      }
    }
    if (rig.pt && (a.act?.kind === 'collapse' || a.act?.kind === 'overdriveCut')) {
      const shots = a.act.kind === 'collapse' ? rifleAt : bladeRifleAt;
      for (const barrel of rig.pt.guns) {
        const remaining = shots[barrel.s < 0 ? 0 : 1] - a.act.t;
        if (remaining < 0 || remaining > .14) continue;
        const tip = barrel.tip.getWorldPosition(V());
        const dir = V(0, 1, 0).applyQuaternion(barrel.barrelRoot.getWorldQuaternion(q));
        fx.lightPaths.charge(tip, dir, 0xff1836, 1 - remaining / .14, 1.65, true, a.key);
      }
    }
    if (rig.pt && a.act?.kind === 'collapse' && a.act.t >= coreAt - .3 && a.act.tick <= coreTick) {
      const muzzle = rig.pt.main.tip.getWorldPosition(V());
      const dir = V(0, 1, 0).applyQuaternion(rig.pt.cannon.getWorldQuaternion(q));
      fx.lightPaths.charge(muzzle, dir, 0xae47ff, sat((a.act.t - coreAt + .3) / .3), 3.97, true, a.key);
    }
    if (a.act?.kind === 'unibeam') {
      const origin = rig.reactor.getWorldPosition(V()),
        amount = sat(a.act.t / 0.45);
      if (!a.act.tick) fx.lightPaths.charge(origin, forward(a.yaw), c, amount, 3.94, true, a.key);
      if (a.act.tick === 0)
        fx.wheel.add(
          origin,
          0.6 + 0.65 * (1 - amount),
          0.6 + 0.65 * (1 - amount),
          1,
          c,
          rig.body.getWorldQuaternion(q),
          1
        );
    }
    if (a.act?.kind === 'cannon' && !a.act.tick) {
      const from = sim.muzzle(a),
        axis = a.act.lock.clone().sub(from).normalize();
      const end = from.clone().addScaledVector(axis, 218),
        block = sim.coverHit(from, end);
      if (block.cover) end.lerpVectors(from, end, block.t);
      fx.lightPaths.guide(from, end, a.act.t < 0.405 ? 0.049 : 0.116, a.act.t < 0.405 ? c : 0xff4420, 0.83, true);
    }
    if (
      a.act &&
      !a.st.dragon &&
      !a.act.support &&
      !a.act.tick &&
      ((a.act.kind === 'ult' && !a.st.unicorn && a.id !== SIEGE) || a.act.kind === 'cannon')
    ) {
      const h = a.act,
        rail = h.kind === 'cannon';
      if (a.st?.sf && h.kind === 'ult') {
        const origin = rig.emitters?.[4]?.getWorldPosition(V()) || centerOf(a, 5.66);
        fx.lightPaths.gunCharge(fx, a, 'calidus', origin, h.lock, sfLight.plasma, h.t / 1.46, 2.51);
      } else
        fx.lightPaths.gunCharge(
          fx,
          a,
          rail ? 'rail' : 'ult',
          sim.muzzle(a),
          h.lock,
          c,
          h.t / (rail ? 0.735 : 0.561),
          rail ? 3.8 : 4.69
        );
    }
  }
}
