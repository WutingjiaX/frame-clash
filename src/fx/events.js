import { SIEGE, HINU } from '../content/roster.js';
import { collision } from '../duelArt.js';
import { sfBeam, sfLight } from '../freedomLight.js';
import * as rocket from '../bazooka.js';
import { T, V, TAU, PI, sides, clamp, rand, UP } from '../common.js';
import { rupture } from '../wreckage.js';
import { right, forward, centerOf } from '../simulation/rules.js';
import { white, hot, enemy, blue, colorOf } from './palette.js';
import { contact } from './contact.js';

export function combatEvent(fx, e, posed) {
  const { type, a, b, pos } = e,
    c = a ? colorOf(a) : blue;
  if (!posed && b && (type === 'damage' || type === 'navalHit')) {
    const finish = b.section != null && fx.raidArt ? fx.raidArt.finish : fx.rigs.get(b.key)?.rig.finish;
    finish?.impacts.request(e);
  }
  if (e.kind === 'iceShard' && (type === 'impact' || type === 'damage')) {
    // A full close-range fan can shatter in the same frame.
    fx.chunk(pos, V(), 0x6edbff, 1.17, .091, 'flash');
    for (let i = 0; i < 3; i++)
      fx.chunk(pos, V().randomDirection().multiplyScalar(rand(7, 24)), i ? 0x71d6ff : white, .144, .21, 'spark', 12);
    return;
  }
  if (!posed) fx.impacts3D.event(fx, e);
  if (type === 'ult' && fx.rigs.has(a.key)) fx.rigs.get(a.key).focus = 0.52;
  if (!fx.land.orbit && (type === 'blast' || type === 'kill' || type === 'collapse') && pos.y < 8.6) {
    fx.burns.push({
      pos: V(pos.x, 0.055, pos.z),
      rot: new T.Quaternion().setFromEuler(new T.Euler(-PI / 2, 0, rand(0, TAU))),
      size: (e.radius || 14) * 1.33
    });
    if (fx.burns.length > 48) fx.burns.shift();
  }
  switch (type) {
    case 'fracture':
      rupture(fx, e);
      break;
    case 'shipRefit':
      fx.ring(pos, 11, 0x79ffcb, 0.59);
      fx.shine(pos, 0x54ffcd, 482, 5);
      break;
    case 'boarding':
      fx.ring(pos, 8, 0xffd970, 0.35);
      break;
    case 'navalHit':
      if (e.sweep) return fx.event({ ...e, type: 'damage' });
      fx.lightPaths.impact(e, c);
      fx.hit(pos, e.screen ? 0x60eaff : hot, e.amount > 300 ? 1.724 : 0.712);
      break;
    case 'flagExposed':
      fx.ring(pos, 34, blue, 0.78);
      fx.shine(pos, blue, 1300, 11);
      break;
    case 'systemDown':
      fx.boom(pos, 1.54, true);
      fx.ring(pos, 18, hot, 0.61);
      break;
    case 'sunk':
      fx.boom(pos, 2.39, true);
      fx.ring(pos, 38, hot, 0.96);
      fx.shine(pos, hot, 4800, 24);
      break;
    case 'aux':
      fx.mxEvents.push(e);
      break;
    case 'rage':
      fx.ring(pos, 19, enemy, 0.46);
      fx.shine(pos, enemy, 700, 5);
      break;
    case 'coreHit':
      fx.hit(pos, 0x43ffda, 1.3);
      fx.ring(pos, 8, 0xff6943, 0.45);
      break;
    case 'coreLost':
      fx.salvage.collapse(pos, { w: 14, d: 14, h: 16, kind: 3 });
      fx.boom(pos, 2, true);
      fx.ring(pos, 20, 0x43ffda, 0.6);
      break;
    case 'shoot':
    case 'beamStart': {
      const tint = e.magnum ? 0xff3388 : a.st?.sf
        ? (sfBeam(type === 'shoot' ? 'bolt' : e.kind) ?? sfLight.plasma)
        : e.charged
          ? blue
          : a.id === SIEGE
            ? hot
            : c;
      if (type === 'shoot') fx.lightPaths.flash(e, tint);
      if(e.magnum){
        const dir=e.dir||V(Math.sin(a.yaw),0,Math.cos(a.yaw));
        fx.ring(pos,6.8,tint,.19,dir);
        fx.ring(pos,4.7,0xffecfc,.13,dir);
      }
      const power = e.magnum ? 435 : e.charged || type === 'beamStart' ? 384 : a.id === SIEGE ? 270 : 154;
      fx.shine(pos, tint, power, e.magnum ? 13 : 18);
      fx.chunk(pos, V(), tint, e.charged ? 4.7 : 2.45, 0.14, 'flash');
      break;
    }
    case 'pressureWave':
      fx.ring(pos, 7.4, 0xc8eeff, 0.27, e.dir);
      break;
    case 'plunge':
      fx.ring(pos, 6.8, 0xffba65, 0.22);
      fx.shine(pos, hot, 430);
      break;
    case 'pursue':
      fx.ring(pos, 5.7, blue, 0.24);
      fx.shine(pos, blue, 280);
      break;
    case 'cross':
      for (const p of [a, b]) {
        fx.echoes.stamp(fx.rigs.get(p.key)?.rig, p, centerOf(p), 0.22);
        fx.ring(centerOf(p), 4.9, blue, 0.21, forward(p.crossHeading));
      }
      break;
    case 'evade': {
      const rig = fx.rigs.get(a.key)?.rig;
      fx.echoes.stamp(rig, a, pos, 0.29);
      if (e.to.distanceTo(pos) > 4) fx.echoes.stamp(rig, a, pos.clone().lerp(e.to, 0.55), 0.19);
      fx.shine(e.to, blue, 225);
      fx.ring(pos, 5.4, blue, 0.24, a.ddir);
      fx.ring(e.to, 4.1, white, 0.16, a.ddir);
      for (let i = 0; i < 17; i++)
        fx.chunk(
          pos.clone().lerp(e.to, Math.random()).addScaledVector(V().randomDirection(), 2.1),
          a.ddir.clone().multiplyScalar(rand(-44, -18)),
          blue,
          0.052,
          rand(0.126, 0.28),
          'spark'
        );
      break;
    }
    case 'storyHit':
      fx.hit(pos, e.guard ? blue : hot, e.power);
      fx.shine(pos, e.guard ? blue : hot, e.power * 940);
      break;
    case 'linkUp':
      fx.ring(pos, 12, 0x75ffcb, 0.42);
      break;
    case 'surge':
      fx.ring(pos, 34, e.perfect ? 0x6bf7ff : hot, 0.64);
      fx.shine(pos, blue, 2300);
      break;
    case 'hullHit':
      fx.hit(pos, hot, 2);
      fx.chunk(pos, V(), hot, 26, 0.31, 'flash');
      break;
    case 'fleetKill': {
      fx.salvage.drift(pos, e.velocity, e.ship);
      const s = e.ship ? 3.7 : 1;
      fx.hit(pos, hot, 1.1 * s);
      fx.ring(pos, 8 * s, 0xffcf6a, 0.37, e.velocity.clone().normalize());
      for (let i = 0; i < 11 * s; i++) {
        const v = V()
          .randomDirection()
          .multiplyScalar(rand(3, 19) * s)
          .addScaledVector(e.velocity, 0.37);
        fx.chunk(pos, v, i % 3 ? 0xff6018 : 0xffdda1, rand(1.5, 4.1) * s, rand(0.22, 0.56), 'flame');
        if (i % 2 === 0) fx.chunk(pos, v.clone().multiplyScalar(1.31), 0x526478, 0.42 * s, 1.6, 'metal');
      }
      break;
    }
    case 'supplyImpact': {
      fx.ring(pos, 35, c, 0.42);
      fx.ring(pos, 18, white, 0.23);
      fx.ring(pos, 26, c, 0.53);
      fx.shine(pos, c, 635, 12);
      fx.hit(pos, c, 1.34);
      for (let i = 0; i < 38; i++) {
        const dir = forward(i * 2.4);
        dir.y = rand(0.03, 0.22);
        fx.chunk(pos, dir.clone().multiplyScalar(rand(23, 51)), 0x9cacc7, rand(2, 4.7), rand(0.25, 0.55), 'smoke', 8);
        fx.chunk(pos, dir.multiplyScalar(rand(34, 78)), i % 3 ? c : white, 0.091, rand(0.19, 0.42), 'spark', 19);
      }
      break;
    }
    case 'repulse':
      fx.hit(pos, c, 0.95, e.dir);
      fx.ring(pos, 6, c, 0.25, e.dir);
      break;
    case 'nova': {
      if (e.contact) {
        fx.hit(pos, c, 1.94);
        fx.shine(pos, c, 1130, 10);
        for (let i = 0; i < 30; i++) {
          const v = V().randomDirection().multiplyScalar(rand(16, 58));
          fx.chunk(pos, v, i % 2 ? c : white, rand(0.05, 0.136), rand(0.216, 0.533), 'spark', 17);
        }
      }
      break;
    }
    case 'intercept':
      fx.lightPaths.burst(pos, e.dir, new T.Color(c), 0.94, 'guard', 36);
      fx.ring(pos, 5, c, 0.3, e.dir);
      fx.ring(pos, 2.9, white, 0.19, e.dir);
      fx.hit(pos, c, 0.79, e.dir);
      fx.shine(pos, c, 154);
      break;
    case 'unfold':
      fx.ring(pos, 10, c, 0.39);
      fx.ring(pos, 8, c, 0.28, forward(a.yaw));
      break;
    case 'auxShot':
      if (e.heavy) rocket.launch(fx, e);
      else fx.hit(pos, 0xffcc66, 0.22);
      break;
    case 'salute':
      fx.ring(pos, e.final ? 3 : 1.4, c, 0.24, forward(a.yaw));
      break;
    case 'clash':
    case 'unbind':
    case 'beamClash':
    case 'beamBreak':
      collision(fx, e);
      break;
    case 'growth':
      for (let j = 0; j < 4; j++)
        fx.ring(pos.clone().add(V(0, 1 + j * 1.5, 0)), 5 + j * 0.42, 0x6affac, 0.42 + j * 0.12);
      fx.shine(pos, 0x63ff94, 313);
      break;
    case 'blast':
      if (e.kind === 'stamp') {
        fx.ring(pos, 23, 0xff253a, 0.43);
        fx.ring(pos, 16, 0xffc13e, 0.35);
        for (let i = 0; i < 33; i++)
          fx.chunk(
            pos,
            V(rand(-21, 21), rand(5, 34), rand(-21, 21)),
            i % 2 ? 0xff3452 : 0xffdc61,
            rand(0.2, 0.67),
            0.69,
            'paper',
            27
          );
      }
      if (e.kind === 'collapse') {
        fx.shine(pos, 0xffe4fe, 4200, 5);
        fx.boom(pos, 2.43, true);
        fx.ring(pos, 22, 0xbe54ff, 0.48);
        fx.ring(pos, 18, white, 0.3, V(0.38, 1, -0.16));
        break;
      }
      if (e.kind === 'shell' && a.id === HINU) {
        rocket.detonate(fx, pos, e.radius);
        break;
      }
      fx.shine(pos, hot, 575, 10);
      fx.boom(pos, e.radius * 0.059);
      fx.ring(pos, e.radius, 0xff8d29, 0.285);
      break;
    case 'kill':
      if (e.cleaved && fx.impacts3D.splitVictim(fx, e)) break;
      fx.shine(pos, hot, 1400, 6);
      fx.boom(pos, 1.45, true);
      break;
    case 'collapse':
      fx.salvage.collapse(pos, e.c);
      fx.shine(pos, hot, 1700, 5);
      fx.boom(pos, 1.67, true);
      break;
    case 'impact':
      fx.lightPaths.impact(e, c);
      e.kind === 'missile' ? fx.boom(pos, 0.34) : fx.hit(pos, a?.st?.sf ? (sfBeam(e.kind) ?? c) : c, 0.53);
      break;
    case 'damage':
      return contact(fx, e, posed, c);
    case 'parry':
      fx.ring(pos, 10, blue, 0.352, forward(b.yaw));
      fx.hit(pos, blue, 1.42);
      break;
    case 'dash':
    case 'rush': {
      if (e.tech) {
        fx.ring(pos, 5.8, blue, 0.16, e.dir);
        fx.shine(pos, blue, 174, 17);
      } else if (e.retreat) {
        fx.ring(pos, 7.6, c, 0.22, e.dir);
        fx.shine(pos, c, 212, 19);
        if (e.emergency) {
          fx.ring(pos, 9.7, white, 0.31, UP);
          fx.chunk(pos, V(), blue, 6.7, 0.109, 'flash');
        }
      } else fx.ring(pos, 4.94, c, 0.302, e.dir || forward(a.yaw));
      for (let i = 0; i < 24; i++)
        fx.chunk(
          pos.clone().addScaledVector(V().randomDirection(), rand(0.6, 2.99)),
          (e.dir || forward(a.yaw)).clone().multiplyScalar(rand(-34, -1)),
          c,
          0.049,
          rand(0.12, 0.3),
          'spark'
        );
      break;
    }
    case 'warp': {
      fx.ring(pos, 6, c, 0.28);
      fx.hit(e.to, c, 1.12);
      fx.rays.push({ from: pos, to: e.to, t: 0, d: 0.273, w: 0.729, c });
      break;
    }
    case 'slam': {
      const floor = pos.clone().add(V(0, 0.13, 0)),
        strength = clamp(e.speed / 16, 0.8, 1.5);
      fx.ring(floor, 8.6 * strength, 0xffdfab, 0.305, UP);
      fx.shine(floor, hot, 108 * strength, 9);
      for (let i = 0; i < 34; i++) {
        const side = i % 2 ? 1 : -1,
          smoke = i % 4 < 2;
        const p = floor.clone().addScaledVector(right(a.yaw), side * rand(0.55, 1.86));
        const v = e.dir
          .clone()
          .multiplyScalar(rand(-18, 5))
          .addScaledVector(right(a.yaw), side * rand(2, 16));
        v.y = smoke ? rand(0.5, 3) : rand(1, 7);
        fx.chunk(
          p,
          v,
          smoke ? 0x9d9991 : i % 3 ? 0xffb146 : white,
          smoke ? rand(1.5, 3) : rand(0.05, 0.13),
          rand(0.15, 0.39),
          smoke ? 'smoke' : 'spark',
          smoke ? -0.7 : 19
        );
      }
      break;
    }
    case 'wake': {
      if (e.move === 'stand' && !e.space) break;
      const lift = e.move === 'lift';
      if (!e.space) fx.ring(pos.clone().add(V(0, 0.18, 0)), lift ? 6.4 : 4.2, c, 0.23, UP);
      for (let i = 0; i < 10; i++) {
        const p = pos.clone().add(V(rand(-1.6, 1.6), e.space ? 3.4 : 0.29, rand(-1.3, 1.3)));
        const v = lift ? V(rand(-12, 12), -0.8, rand(-12, 12)) : e.dir.clone().multiplyScalar(-rand(3, 19));
        v.y += rand(0, 3);
        fx.chunk(p, v, c, 0.063, rand(0.12, 0.24), 'spark');
      }
      break;
    }
    case 'brake': {
      for (let i = 0; i < 14; i++) {
        const p = pos.clone().addScaledVector(right(a.yaw), i % 2 ? 1 : -1);
        p.y += 0.16;
        const v = e.dir.clone().multiplyScalar(rand(-14, 3));
        v.y = rand(1, 4);
        fx.chunk(
          p,
          v,
          i % 3 ? 0xffab52 : 0x938983,
          i % 3 ? 0.046 : 1.8,
          rand(0.16, 0.33),
          i % 3 ? 'spark' : 'smoke',
          9
        );
      }
      break;
    }
    case 'raidStep': {
      for (let i = 0; i < 9; i++) {
        const dir = V(Math.sin(i * 2.4), 0, Math.cos(i * 2.4));
        const dust = pos.clone().addScaledVector(dir, 2.5);
        fx.chunk(
          dust,
          dir.multiplyScalar(rand(4, 9)).setY(rand(1, 3)),
          0x98a4b9,
          rand(1.4, 2.8),
          rand(0.28, 0.5),
          'smoke',
          -0.1
        );
      }
      break;
    }
    case 'landing':
    case 'launch': {
      fx.ring(pos.clone().add(V(0, 0.17, 0)), 5.5 * (type === 'landing' ? a.landPower : 1), 0xadbdcd, 0.43);
      if (a.deck >= 0 && type === 'landing') {
        for (const side of sides) {
          const at = pos.clone().addScaledVector(right(a.yaw), side * 0.86);
          at.y += 0.14;
          for (let i = 0; i < 9; i++)
            fx.chunk(
              at,
              V(side * rand(3, 9), rand(0.4, 2), rand(-8, 8)).add(a.motion.support),
              i % 3 ? 0x84edff : white,
              0.051,
              rand(0.1, 0.25),
              'spark'
            );
        }
      } else
        for (let i = 0; i < 15; i++)
          fx.chunk(
            pos,
            V(rand(-8, 8), rand(1, 4), rand(-8, 8)),
            0xa3adb0,
            rand(2, 4),
            rand(0.25, 0.54),
            'smoke',
            -0.1
          );
      break;
    }
    case 'beam': {
      if (e.kind === 'facts') {
        const dir = e.to.clone().sub(e.from).normalize();
        for (let i = 1; i <= 6; i++)
          fx.ring(e.from.clone().lerp(e.to, i / 7), i * 0.51, 0x56ffb2, 0.2 + i * 0.025, dir);
      }
      const tint =
        {
          pierce: 0x62ffff,
          orbitals: 0xffbc3d,
          afterimage: 0xff8428,
          discharge: 0x76aaff,
          photon: 0xff46d2,
          nucleus: 0xac37ff,
          gravity: 0xff203f,
          singularity: 0xff2444,
          overShot: 0xff1661
        }[e.kind] || c;
      if (e.kind === 'gravity' || e.kind === 'overShot' || e.kind === 'singularity') {
        const dir = e.to.clone().sub(e.from).normalize();
        for (const f of [0.12, 0.38, 0.72]) fx.ring(e.from.clone().lerp(e.to, f), e.width * 2.1, tint, 0.181, dir);
      }
      fx.lightPaths.cast(e, tint);
      break;
    }
    case 'ult':
      fx.ring(pos, 13, c, 0.64);
      fx.ring(pos, 11, white, 0.427, forward(a.yaw));
      break;
    case 'respawn':
      fx.ring(pos, 9, c, 0.51);
      break;
  }
}
