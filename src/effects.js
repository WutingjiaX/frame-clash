import { RAPTOR, MARK42, PT30 } from './content/roster.js';
import { duelArt } from './duelArt.js';
import { footContact } from './keelArt.js';
import { rearEdge } from './impulseForm.js';
import { ImpactArt } from './impactArt.js';
import { Salvage } from './salvage.js';
import { BeamFX } from './beamFx.js';
import { officeProps } from './employee.js';
import * as rocket from './bazooka.js';
import { T, V, PI, sat, rand, UP, group } from './common.js';
import { Debris } from './debris.js';
import { releaseWear } from './wreckage.js';
import { glowTexture, dispose } from './geometry.js';
import { Frame } from './frame.js';
import { metal, asset } from './foundry.js';
import { forward } from './simulation/rules.js';
import { drawMarkers } from './moduleFx.js';
import { Afterimages } from './afterimage.js';
import { Pool, Ribbon, shield, dustMap } from './fx/pools.js';
import { white, colorOf, plain } from './fx/palette.js';
import { combatEvent } from './fx/events.js';
import { animatePilots } from './fx/pilots.js';
import { zones, drones, shots } from './fx/ordnance.js';
import { particles } from './fx/particles.js';

export class FX {
  constructor(land, bindings = {}) {
    this.land = land;
    this.scene = land.scene;
    this.bindings = bindings;
    this.root = group(this.scene);
    this.lights = Array.from({ length: 3 }, () => {
      const light = new T.PointLight(0xffffff, 0, 20, 2);
      this.root.add(light);
      return light;
    });
    this.pool = [];
    this.rigs = new Map();
    this.bits = new Map();
    this.particles = [];
    this.waves = [];
    this.rays = [];
    this.impacts = [];
    this.t = 0;
    const pool = (g, m, n, order) => {
      const p = new Pool(this.root, g, m, n, order);
      this.pool.push(p);
      return p;
    };
    this.echoes = new Afterimages(this.root);
    this.lightPaths = new BeamFX(this.root);
    this.rocketAge = new Map();
    this.bursts = [];
    this.debris = new Debris();
    this.cutQueue = [];
    this.rockets = pool(rocket.warhead(), metal('tinted'), 8, 0);
    this.grenades = pool(asset('arsenal', 'Grenade'), metal('tinted'), 52, 0);
    this.missiles = pool(asset('arsenal', 'Missile'), metal('tinted'), 72, 0);
    // One instanced draw per layer even when several pilots fire together.
    this.ice = pool(new T.OctahedronGeometry(1), new T.MeshPhongMaterial({
      flatShading: true, emissive: 0x185a9b, specular: 0xf1faff, shininess: 28
    }), 512, 1);
    this.iceWake = pool(new T.ConeGeometry(1, 1, 6), plain(white, .48, true), 512, 3);
    this.fireballs = pool(new T.PlaneGeometry(), rocket.fireball(), 8, 6);
    this.cores = pool(asset('salvage', 'Beam'), plain(white, 1), 356, 3);
    if (land.orbit) {
      const geo = asset('salvage', 'Wake').clone(),
        rgb = [];
      for (let i = 0; i < geo.attributes.position.count; i++) {
        const f = 0.5 - geo.attributes.position.getY(i),
          gain = f * f * (1.3 + 0.33 * Math.cos(f * 19));
        rgb.push(gain, gain, gain);
      }
      geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
      geo.userData.shared = false;
      const mat = plain(white, 0.63, true);
      mat.vertexColors = true;
      this.plumes = pool(geo, mat, 432, 4);
    }
    this.flares = pool(asset('salvage', 'Beam'), plain(white, 0.48, true), 612, 4);
    this.sparks = pool(asset('salvage', 'Ember'), plain(white, 0.819, true), 1220, 5);
    this.glints = pool(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        color: white,
        map: glowTexture(),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        toneMapped: false
      }),
      800,
      7
    );
    this.dust = pool(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        color: white,
        map: dustMap(),
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
        toneMapped: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        premultipliedAlpha: true
      }),
      500,
      2
    );
    const dust = this.dust.mesh;
    dust.geometry.setAttribute(
      'fade',
      new T.InstancedBufferAttribute(new Float32Array(500), 1).setUsage(T.DynamicDrawUsage)
    );
    dust.material.onBeforeCompile = (sh) => {
      sh.vertexShader =
        'attribute float fade; varying float opacityScale;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nopacityScale=fade;');
      sh.fragmentShader =
        'varying float opacityScale;\n' +
        sh.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.a*=opacityScale;'
        );
    };
    this.burns = [];
    this.scars = pool(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        map: dustMap(true),
        transparent: true,
        color: 0x161311,
        opacity: 0.87,
        depthWrite: false
      }),
      48,
      1
    );
    this.spalls = pool(asset('armada', 'Spall'), metal('tinted'), 56, 0);
    this.fragments = pool(asset('salvage', 'Shard'), metal('tinted'), 272, 0);
    this.mxEvents = [];
    this.mxMarkers = [];
    this.mines = pool(asset('hardware', 'MXESlide'), metal('tinted'), 8, 0);
    this.beacons = pool(asset('hardware', 'MXJSlide'), metal('tinted'), 8, 0);
    this.tickets = pool(asset('salvage', 'Ticket'), metal('tinted'), 72, 0);
    this.cells = pool(asset('salvage', 'Cell'), metal('tinted'), 36, 0);
    this.impacts3D = new ImpactArt(pool);
    this.salvage = new Salvage(pool);
    this.wheel = pool(asset('salvage', 'Wave'), plain(white, 0.844, true), 72, 4);
    this.cameraQ = new T.Quaternion();
  }
  bind(a) {
    let rec = this.rigs.get(a.key);
    if (rec) return rec;
    const col = colorOf(a),
      rig = new Frame(this.root, a.id, a.tint ? 0 : a.team, this.bindings[a.id], { livery: col });
    const shieldMesh = shield(rig.root, col);
    const shadow = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        map: footContact(),
        color: 0x090e14,
        transparent: true,
        opacity: 0.71,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1
      })
    );
    shadow.rotation.x = -PI / 2;
    this.root.add(shadow);
    let trails = rig.blades.map((b) =>
      rig.motion || rig.studio
        ? new Ribbon(this.root, b.base, b.tip, b.edgeColor, 80, 0.84, 0.278, true)
        : new Ribbon(this.root, b.base, b.tip, a.st.pt30 ? 0xff46bf : col, 44, 0.76, 0.245)
    );
    let jets = rig.nozzles.map(({ thrust }) => {
      const p = group(thrust, -0.112, 0, -0.439),
        q = group(thrust, 0.112, 0, -0.439);
      return new Ribbon(this.root, p, q, col, 22, 0.83, 0.148);
    });
    const heels = rig.legs.map(
      ({ ankle }) =>
        new Ribbon(this.root, group(ankle, 0, -0.21, -0.54), group(ankle, 0, 0.016, -0.54), col, 20, 0.72, 0.101)
    );
    rec = { rig, shield: shieldMesh, shadow, trails, jets, heels, wasAlive: false };
    this.rigs.set(a.key, rec);
    return rec;
  }
  glow(p, s, c, alpha = 1) {
    this.glints.add(p, s, s, 1, c, this.cameraQ, alpha);
  }
  beam(a, b, r, color, fade = 1) {
    this.cores.segment(a, b, r * 0.47 * fade, white);
    this.flares.segment(a, b, r * 0.98 * fade, color, 1.4);
    this.flares.segment(a, b, r * 1.72 * fade, color, 0.26);
  }
  ring(pos, r, c, d = 0.386, dir = UP) {
    this.waves.push({
      pos: pos.clone(),
      r,
      c,
      t: 0,
      d,
      rot: new T.Quaternion().setFromUnitVectors(V(0, 0, 1), dir.clone().normalize())
    });
  }
  chunk(pos, vel, c, s, life, kind = 'spark', g = 0) {
    if ((kind === 'plate' || kind === 'metal') && this.debris.add(pos, vel, c, s, life, kind === 'plate')) return;
    if (this.particles.length > 1300) this.particles.shift();
    this.particles.push({ p: pos.clone(), v: vel, c, s, life, t: 0, kind, g, rot: rand(0, 6.28) });
  }
  boom(pos, power = 1, metal = false) {
    const k = power;
    for (let i = 0; i < 15 * k; i++) {
      const v = V()
        .randomDirection()
        .multiplyScalar(rand(3, 17) * k);
      v.y += 4.74;
      this.chunk(pos, v, Math.random() > 0.45 ? 0xff6419 : 0xffca36, rand(2, 6) * k, rand(0.29, 0.87), 'flame', -5);
      this.chunk(
        pos,
        v.clone().multiplyScalar(0.72),
        [0x1a2030, 0x393f49, 0x45424b][i % 3],
        rand(3, 6) * k,
        rand(0.71, 1.83),
        'smoke',
        -6
      );
    }
    if (metal)
      for (let i = 0; i < 24 * k; i++) {
        const v = V()
          .randomDirection()
          .multiplyScalar(rand(12, 27) * k);
        v.y += 8;
        this.chunk(
          pos,
          v,
          [0x738291, 0x182f41, 0xb4bcc2, 0xe66c24][i % 4],
          rand(0.17, 0.761) * k,
          rand(0.5, 1.64),
          'metal',
          51
        );
      }
    this.hit(pos, 0xff8d21, 1.64 * k);
    this.ring(pos, k * 13, 0xffbe68, 0.59);
    this.ring(pos, k * 8, 0xff5722, 0.431, V(0, 0.52, 0.68));
    this.chunk(pos, V(), 0xff7f1e, k * 27, 0.53, 'flash');
  }
  hit(pos, color, power = 1, dir = null) {
    for (let i = 0; i < 16 * power; i++) {
      const vel = V()
        .randomDirection()
        .multiplyScalar(rand(12, 53) * power);
      if (dir) vel.addScaledVector(dir, rand(5, 19));
      this.chunk(
        pos,
        vel,
        Math.random() > 0.38 ? color : 0xffeb92,
        rand(0.031, 0.113),
        rand(0.133, 0.387),
        'spark',
        23
      );
    }
    this.chunk(pos, V(), color, power * 8.3, 0.22, 'flash');
    this.chunk(pos, V(), white, power * 3.42, 0.135, 'flash');
  }
  shine(pos, color, intensity, fade = 21) {
    const l = this.lights[0].intensity <= this.lights[1].intensity ? this.lights[0] : this.lights[1];
    if (l.intensity > intensity) return;
    l.position.copy(pos);
    l.color.setHex(color);
    l.intensity = intensity;
    l.userData.fade = fade;
  }
  // The server owns the contact. Project its flash onto the visible edge
  // after IK so a bent wrist or a low render rate cannot leave sparks in air.
  cutPoint(e) {
    const { a, stage, pos } = e,
      rig = this.rigs.get(a.key)?.rig;
    if (!rig || a.dead || a.act?.step !== stage) return pos;
    const s = e.form
      ? rearEdge(e)
        ? 1
        : -1
      : e.knife
        ? -1
        : ((a.st.sf || a.st.sword || a.id === RAPTOR || a.id === MARK42) && stage % 2) || (a.id === PT30 && !stage)
          ? 1
          : -1;
    const edge = rig.blades.find((b) => b.s === s),
      palm = a.id === MARK42 && rig.guns?.find((g) => g.s === s);
    if (!edge && !palm) return pos;
    const start = (palm ? palm.node : edge.base).getWorldPosition(V());
    const end = (palm ? palm.front : edge.tip).getWorldPosition(V());
    const p = new T.Line3(start, end).closestPointToPoint(pos, true, V());
    return p.distanceToSquared(pos) < 3.1 ** 2 ? p : pos;
  }
  event(e, posed = false) {
    return combatEvent(this, e, posed);
  }
  update(sim, cam, dt, visualTime, poseDT = dt, deck = null) {
    for (let i = 0; i < 2; i++) {
      const l = this.lights[i];
      l.intensity *= Math.exp(-dt * (l.userData.fade || 20));
    }
    const jet = this.lights[2],
      pilot = sim.player;
    jet.position.copy(pilot.p).addScaledVector(pilot.retreat ? pilot.ddir : forward(pilot.yaw), -3.2);
    jet.position.y += 3.56;
    jet.color.setHex(colorOf(pilot));
    jet.intensity = pilot.dead
      ? 0
      : pilot.dash || pilot.act?.kind === 'orbit'
        ? 137
        : pilot.sprinting
          ? 94
          : sim.fleet
            ? 9
            : pilot.airborne
              ? 37
              : pilot.speed * 1.02;
    this.cameraQ.copy(cam.quaternion);
    this.impacts3D.update(this, sim, dt);
    this.echoes.update(dt, deck ? pilot.key : null);
    this.lightPaths.begin(dt, cam);
    this.t += dt;
    const t = visualTime ?? this.t;
    for (const c of sim.cover) this.land.objects[c.id].visible = c.alive;
    for (const scar of this.burns) this.scars.add(scar.pos, scar.size, scar.size, 1, white, scar.rot);

    animatePilots(this, sim, t, dt, poseDT, deck, cam);
    for (const hit of this.cutQueue) this.event({ ...hit, pos: this.cutPoint(hit) }, true);
    this.cutQueue.length = 0;
    this.mxEvents.length = 0;
    if (this.mxMarkers.length) drawMarkers(this, sim, t);
    officeProps(this, sim, cam, t);

    zones(this, sim, t, dt);
    drones(this, sim, t, dt);
    shots(this, sim, t, dt, poseDT);
    this.drawImpacts(dt);
    particles(this, sim, t, dt);
    duelArt(this, sim, t, colorOf);
    this.debris.update(sim, this, dt);
    this.salvage.draw(this, dt);
    this.lightPaths.draw(this, sim);
    this.land.orbit?.draw(this, sim, cam);
    this.lightPaths.finish();
    for (const pool of this.pool) pool.flush();
  }
  drawImpacts(dt) {
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const hit = this.impacts[i],
        { p, n, axis, finish, blow, color, power, release } = hit;
      const old = hit.age;
      hit.age += dt;
      if (old < release && hit.age >= release) {
        for (let j = 0; j < (finish ? 22 : 13); j++) {
          const vel = V()
            .randomDirection()
            .multiplyScalar(rand(6, blow ? 30 : 17));
          vel.addScaledVector(axis, rand(13, finish ? 61 : 43)).addScaledVector(n, rand(-12, 7));
          if (j % 5 === 0) {
            vel.multiplyScalar(0.58);
            vel.y += 5;
            this.chunk(p, vel, 0x57657b, hit.desk ? 0.4 : rand(0.08, 0.15), 0.45, hit.desk ? 'paper' : 'metal', 43);
          } else this.chunk(p, vel, j % 3 ? 0xffc157 : 0xfff8e2, rand(0.05, 0.103), rand(0.11, 0.29), 'spark', 32);
        }
        if (blow || finish) this.ring(p, finish ? 8.6 : 5.2, 0xffce81, 0.22, n);
      }
      const age = sat((hit.age - release) / (finish ? 0.185 : 0.135));
      if (age >= 1) {
        this.impacts.splice(i, 1);
        continue;
      }
      const gain = (1 - age) ** 2,
        r = power * (0.74 + 0.46 * sat(hit.age / 0.043)) * (blow ? 1.64 : 2.67);
      // Tapered core with a short, travelling glint on the cutting edge.
      const tail = p.clone().addScaledVector(axis, -r * (0.91 - age));
      const lead = p.clone().addScaledVector(axis, r * (0.82 + age * 0.68));
      this.flares.segment(tail, lead, 0.24 * gain, color, 1.32 * gain);
      this.cores.segment(tail, lead, 0.076 * gain, white, 1.8 * gain);
      this.glow(lead, 1.94 * power, color, gain);
      this.glow(p, 2.1 * power, color, gain);
    }
  }
  destroy() {
    this.impacts3D.destroy();
    this.echoes.destroy();
    this.debris.dispose();
    if (this.rgBatches) for (const m of this.rgBatches.values()) m.dispose();
    for (const rec of this.rigs.values()) {
      releaseWear(rec);
      rec.batch?.dispose();
      rec.pods?.destroy();
      rec.rig.destroy();
    }
    for (const pool of this.pool) pool.mesh.dispose();
    dispose(this.root);
  }
}
