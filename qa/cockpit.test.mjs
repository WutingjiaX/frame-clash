import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Seat} from '../src/seat.js';
import {heading,closure,radialLabel,sector,viewLabel} from '../src/flightData.js';
import {Battle,forward,right} from '../src/battle.js';
import {massProperties} from '../src/dynamics.js';
import {V} from '../src/common.js';

const dt=1/120;
function setup(id=3,map=3,kit='000'){
   const sim=new Battle({mode:3,slot:id,map,enemy:1,kits:[kit],drill:2,driveTest:{slot:id,map}},827);
   sim.cd=0;sim.cover=[];
   const a=sim.player,q=new Seat(),events=[];
   q.reset(a);
   function tick(cmd={}){
      const frozen=a.hitStop>0||sim.halt>0;
      sim.step(dt,cmd);
      for(const e of sim.drain()){events.push(e);q.event(e,a)}
      q.step(a,dt,frozen)
   }
   return {sim,a,q,tick,events}
}
function repeat(n,fn){for(let i=0;i<n;i++)fn(i)}
function close(x,y,eps=1e-6){assert.ok(Math.abs(x-y)<eps,x+' vs '+y)}
test('rest, free fall, and uniform translation have no camera noise',()=>{
   const {a,q}=setup();
   for(const v of [V(),V(0,-4,0),V(13,0,45)]){
      a.motion.velocity.copy(v);q.reset(a);
      repeat(120,()=>{
         if(v.y)a.motion.velocity.y-=53*dt;
         q.step(a,dt)
      });
      close(q.offset.length(),0);close(q.angle.length(),0);assert.equal(q.peak,0)
   }
});
test('constant deck velocity does not trigger steps, a braking deck still moves the harness',()=>{
   const {a,q}=setup();
   a.airborne=false;a.motion.velocity.x=a.motion.support.x=10;q.reset(a);
   repeat(240,()=>q.step(a,dt));close(q.phase,0);close(q.offset.length(),0);
   a.motion.velocity.x=a.motion.support.x=0;q.step(a,dt);
   assert.ok(q.offset.x<0)
});
test('walking excites alternating footfalls, skating and flight do not',()=>{
   for(const [ratio,air,expect] of [[.38,false,true],[1,false,false],[.38,true,false]]){
      const {a,q}=setup();a.airborne=air;a.motion.velocity.z=a.st.speed*ratio;q.reset(a);
      let min=0,max=0;
      repeat(240,()=>{q.step(a,dt);min=Math.min(min,q.offset.x);max=Math.max(max,q.offset.x)});
      assert.equal(min<-.0001&&max>.0001,expect)
   }
});
test('acceleration and braking in every chassis heading, both lateral directions',()=>{
   for(const yaw of [0,1.57,-1.13,Math.PI-.002,-Math.PI+.002]){
      for(const [axis,dir,sign] of [['z',forward(yaw),1],['x',right(yaw),-1],['x',right(yaw).negate(),1]]){
         const {a,q}=setup();a.yaw=yaw;
         a.motion.velocity.copy(dir).multiplyScalar(28);
         repeat(12,()=>q.step(a,dt));
         assert.ok(q.offset[axis]*sign>.01);
         if(axis==='z')assert.ok(q.angle.x>.003);
         repeat(120,()=>q.step(a,dt));a.motion.velocity.setScalar(0);
         repeat(12,()=>q.step(a,dt));
         assert.ok(q.offset[axis]*sign<-.01);
         if(axis==='z')assert.ok(q.angle.x<-.003);
         repeat(240,()=>q.step(a,dt));close(q.angle.length(),0);close(q.offset.length(),0)
      }
   }
});
test('a yaw wrap cannot create a false impulse from the linear velocity',()=>{
   const {a,q}=setup();a.motion.velocity.set(41,0,17);a.yaw=Math.PI-.002;q.reset(a);
   a.yaw=-Math.PI+.002;q.step(a,dt);close(q.offset.length(),0)
});
test('all seven real engines pull the pilot back, brake and settle in space',()=>{
   for(let id=0;id<7;id++){
      const {a,q,tick}=setup(id);
      repeat(12,()=>tick({z:1}));
      assert.ok(q.offset.z>.009&&q.angle.x>0,a.st.name);
      repeat(60,()=>tick({z:1}));
      repeat(10,()=>tick());
      assert.ok(q.offset.z<-.009&&q.angle.x<0,a.st.name);
      repeat(240,()=>tick());close(q.offset.length(),0);close(q.angle.length(),0)
   }
});
test('actual powered launch, hard touchdown, suspension recovery and no simulated floor on orbit',()=>{
   for(const map of [0,3]){
      const {a,q,tick,events}=setup(3,map);let min=0,comp=0;
      repeat(32,()=>{tick({up:true});min=Math.min(min,q.offset.y)});
      assert.ok(a.airborne&&min<-.009);
      let touchdown=0;
      repeat(80,()=>{tick({down:true});comp=Math.max(comp,a.motion.compression);if(!a.airborne)touchdown=Math.min(touchdown,q.offset.y)});
      assert.equal(events.filter(e=>e.type==='landing').length,map===0?1:0);
      if(!map)assert.ok(comp>.15&&touchdown<-.02);else close(comp,0);
      repeat(240,()=>tick());close(q.offset.length(),0,1e-5)
   }
});
test('a heavy load changes the resonant frequency and resists identical weapon impulse',()=>{
   const samples=[];
   for(const [id,kit] of [[2,'000'],[3,'000'],[3,'ACE'],[1,'000']]){
      const {a,q}=setup(id,3,kit);
      if(kit!=='000')assert.equal(a.rack.code,kit);
      assert.equal(q.mass,massProperties(a).mass);
      q.event({type:'beamStart',a},a);q.step(a,dt);
      samples.push([q.mass,q.rate,q.speed.z])
   }
   for(let i=1;i<samples.length;i++){
      const [m,w,v]=samples[i-1],next=samples[i];
      assert.ok(m<next[0]&&w>next[1]&&v>next[2],JSON.stringify(samples))
   }
});

test('hit direction, guard attenuation and weapon recoil use the seated actor only',()=>{
   const {a,q}=setup();
   const other=a.target;
   q.event({type:'shoot',a:other},a);
   close(q.speed.length(),0);close(q.flash,0);
   q.event({type:'shoot',a},a);assert.ok(q.speed.z>0&&q.omega.x>0&&q.flash>0);
   const damage=(sign,guard)=>{
      q.reset(a);q.event({type:'damage',a:other,b:a,dir:right(a.yaw).multiplyScalar(sign),power:1,guard},a);
      return [q.speed.x,q.omega.z,q.side]
   };
   const left=damage(1,false),rightHit=damage(-1,false);
   assert.ok(left[0]<0&&left[2]<0&&rightHit[0]>0&&rightHit[2]>0);
   close(left[0],-rightHit[0]);close(left[1],-rightHit[1]);
   assert.ok(Math.abs(damage(1,true)[0])<Math.abs(left[0])*.6)
});
test('hit stop is not a brake; packet gaps and respawns never inject a launch',()=>{
   const {a,q}=setup();
   a.motion.velocity.z=85;q.reset(a);
   a.motion.velocity.z=0;
   repeat(12,()=>q.step(a,dt,true));a.motion.velocity.z=85;q.step(a,dt);
   close(q.offset.length(),0);
   a.p.z+=95;a.motion.velocity.z=-22;q.step(a,dt);
   close(q.offset.length(),0);
   q.event({type:'shoot',a},a);q.step(a,dt);
   assert.ok(q.angle.length()>0);q.event({type:'respawn',a},a);
   close(q.angle.length(),0);close(q.speed.length(),0);
   a.motion.velocity.x=10;q.step(a,.4);close(q.offset.length(),0)
});
test('bounded during a barrage, and no impulse or offsets persist on seat change',()=>{
   const {a,q}=setup(2);
   repeat(500,i=>{
      a.motion.velocity.x=i%2?175:-189;
      q.event({type:'beamStart',a},a);
      q.event({type:'damage',a:a.target,b:a,dir:V(1,0,-1),power:2,heavy:true},a);
      q.step(a,dt);
      assert.ok(q.angle.length()<.08801&&q.offset.length()<.07201)
   });
   q.step(a.target,dt);
   close(q.offset.length(),0);close(q.angle.length(),0);close(q.warning+q.flash,0);
   assert.equal(q.actor,a.target)
});
test('rate-independent response to a constant acceleration and recoil',()=>{
   function sample(fps){
      const {a,q}=setup();
      repeat(fps/10,()=>{a.motion.velocity.z+=260/fps;q.step(a,1/fps)});
      const z=q.offset.z;
      q.event({type:'shoot',a},a);
      repeat(fps/10,()=>q.step(a,1/fps));
      return [z,q.offset.z,q.angle.x]
   }
   const baseline=sample(120);
   for(const fps of [30,60,240]){
      const pose=sample(fps);
      close(pose[0],baseline[0]);close(pose[1],baseline[1]);close(pose[2],baseline[2],.005)
   }
});
test('the seat consumes read-only motion without changing combat or damage',()=>{
   const baseline=setup(),camera=setup();
   repeat(315,i=>{
      const cmd={fire:i<90,up:i<45,fireTap:i===0,melee:i>185,dash:i===100,x:i>106&&i<129?1:0,z:i>90?1:0};
      baseline.sim.step(dt,cmd);baseline.sim.drain();camera.tick(cmd);
      for(const a of camera.sim.actors){
         const b=baseline.sim.actors[a.key-1];
         for(const key of ['p','v','kick','motion','yaw','aim','pitch','hp','energy','sprint','hitStop','dealt','weaponDamage'])assert.deepEqual(a[key],b[key],key)
      }
   });
   assert.ok(camera.a.dealt>0)
});

test('canopy hinge trails a lateral impulse, reverses under braking, and is independent of the helmet',()=>{
   const {a,q}=setup();
   a.yaw=0;
   a.motion.velocity.set(-45,0,0);
   repeat(12,()=>q.step(a,dt));
   assert.ok(q.swing.z<-.15&&q.swing.z>-.43);
   assert.ok(q.offset.x<0);
   repeat(36,()=>q.step(a,dt));
   assert.ok(q.swing.z>0&&q.offset.length()<.004);
   a.motion.velocity.setScalar(0);
   repeat(12,()=>q.step(a,dt));
   assert.ok(q.swing.z>.15&&q.offset.x>0);
   repeat(480,()=>q.step(a,dt));close(q.swing.length(),0);
   q.kick(1,1,1,1,1,1);q.step(a,dt);assert.ok(q.swing.length()>0);
   q.reset(a);close(q.hinge.length(),0);close(q.swing.length(),0)
});

test('panorama bearings and warnings track gaze, including the rear seam',()=>{
   const pi=Math.PI;
   assert.deepEqual([0,-pi/2,pi,pi/2,pi*4,pi/1800].map(heading),['000','090','180','270','000','000']);
   assert.deepEqual(Array.from({length:8},(_,j)=>sector(j*pi/4)),
      ['前方','右前','右侧','右后','后方','左后','左侧','左前']);
   for(const yaw of [pi,-pi,pi-.01,-pi+.01]){
      assert.equal(sector(yaw),'后方');
      assert.equal(sector(yaw-pi),'前方');
      assert.match(viewLabel(yaw,0,0),/^后视/)
   }
   assert.match(viewLabel(.8,.7,0),/^左视.*仰角/);
   assert.match(viewLabel(-1,-1.5,1),/^下视透显.*俯角/)
});
test('radial rate ignores crossing motion and common deck travel',()=>{
   const a={p:V(),v:V(14,0,0)},b={p:V(0,0,40),v:V(-8,0,0)};
   assert.equal(radialLabel(a,b),'径向 0.0 m/s');
   a.motion={velocity:V(44,7,21)};b.motion={velocity:V(44,7,5)};
   assert.equal(radialLabel(a,b),'接近 16.0 m/s');
   assert.equal(radialLabel(b,a),'接近 16.0 m/s');
   a.motion.velocity.z=-3;
   assert.equal(radialLabel(a,b),'远离 8.0 m/s');
   b.p.copy(a.p);
   assert.equal(closure(a,b),0);
   assert.equal(radialLabel(a,{p:V()}),'')
});
test('radial rate matches a three dimensional finite distance derivative',()=>{
   const a={p:V(3,-8,12),v:V(6,9,-21)},b={p:V(-2,51,86),v:V(-4,-28,-50)};
   const distance=t=>a.p.clone().addScaledVector(a.v,t).distanceTo(b.p.clone().addScaledVector(b.v,t));
   const k=1e-5;
   close(closure(a,b),(distance(-k)-distance(k))/(2*k));
   const prior=closure(a,b);
   a.v.add(V(31,2,-4));b.v.add(V(31,2,-4));
   close(closure(a,b),prior)
});
test('telemetry uses the same acceleration as the damped seat, even while braking',()=>{
   const {a,tick,q}=setup(3,2);
   const target=a.target;
   repeat(22,()=>tick({z:1}));
   assert.ok(q.load.length()>1&&closure(a,target)>10);
   const distance=a.p.distanceTo(target.p);
   tick({z:1});
   close(closure(a,target),(distance-a.p.distanceTo(target.p))/dt,.04);
   repeat(58,()=>tick({z:-1}));
   assert.ok(closure(a,target)<-12&&q.load.length()>1)
});
