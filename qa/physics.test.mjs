import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle,facing,centerOf} from '../src/battle.js';
import {Armada} from '../src/armada.js';
import {at,avoidHull,approach,clearDeck,GENERATOR} from '../src/warfleet.js';
import {chart,approachDeck} from '../src/boarding.js';
import {massProperties,beginStep,resolveMotion,torqueAt,steer} from '../src/dynamics.js';
import {resolvePair,sweepCover} from '../src/collision.js';
import {sweepEdge} from '../src/strike.js';
import {units,V,rng} from '../src/common.js';
import {recordDrive} from '../src/instruments.js';
import {Debris} from '../src/debris.js';
import {applyFrame,smoothFrame} from '../src/online.js';
import {Rooms} from '../server/matches.mjs';
import {version} from '../src/rapier.js';

const dt=1/120;
const close=(x,y,tol=1e-5)=>assert.ok(Math.abs(x-y)<=tol,'expected '+x+' to be within '+tol+' of '+y);
function spar(slot=3,map=3,kit='000'){
   const sim=new Battle({mode:3,slot,enemy:2,drill:2,map,kits:[kit],driveTest:{slot,map}},114);
   sim.cd=0;sim.cover=[];
   const a=sim.player,b=a.target;
   const step=(cmd={})=>{sim.step(dt,cmd);recordDrive(sim,dt);return sim.drain()};
   return {sim,a,b,step}
}
const wall={alive:true,left:-.05,right:.05,near:-15,far:15,h:20};
test('Rapier is loaded on the headless simulation path',()=>assert.equal(version,'0.21.0'));

for(const [slot,st] of units.entries()){
   test(st.name+' retains cruise speed and has a finite reverse burn in gravity and space',()=>{
      for(const map of [0,3]){
         const {a,sim,step}=spar(slot,map);
         for(let i=0;i<120;i++)step({z:1});
         const speed=a.v.z;
         close(speed,st.speed*(map?1.13:1));
         const start=a.p.clone();
         let frames=0,coast=0,stopped=0;
         while(a.v.z>=0&&frames<24){
            step({z:-1});frames++;if(!stopped&&a.v.z<=1e-6)stopped=frames;coast=Math.max(coast,a.p.z-start.z);
            assert.ok(a.motion.thrust.z<0)
         }
         assert.ok(frames>=4&&frames<=11);
         assert.ok(coast>.29&&coast<1.35);
         close(sim.driveLog.last.coast,coast);close(sim.driveLog.last.time,dt*stopped);assert.ok(frames-stopped<=1);
         for(let i=0;i<20;i++)step({z:-1});
         close(a.v.z,-speed);
         assert.ok(a.motion.tilt.x<0);
         if(map&&slot===3){assert.equal(frames,7);close(coast,.785375)}
      }
   })
}
test('socket payloads move COM and add yaw inertia independently of cost',()=>{
   const {a:stock}=spar(2),{a:left}=spar(2,3,'C00'),{a:right}=spar(2,3,'0C0');
   const s=massProperties(stock),p=massProperties(left),m=massProperties(right);
   assert.ok(p.mass>s.mass&&p.inertia.y>s.inertia.y&&p.com.x<0);
   close(p.com.x,-m.com.x);close(p.inertia.y,m.inertia.y);
   steer(stock,Math.PI,1,dt);steer(left,Math.PI,1,dt);
   assert.ok(left.spin<stock.spin);
   const heavy=spar(2,3,'CFN'),clean=spar(2);
   for(const obj of [heavy,clean])obj.step({z:1});
   assert.ok(heavy.a.v.z<clean.a.v.z)
});
test('opposite points of application cause opposite yaw, torso springs settle without moving aim',()=>{
   for(const s of [-1,1]){
      const {a}=spar();torqueAt(a,centerOf(a).add(V(s*1.8,0,0)),V(0,0,1),630);
      for(let t=0;t<8;t++)resolveMotion(a,dt);
      assert.ok(a.motion.tilt.y*s<-.03);
      for(let t=0;t<160;t++)resolveMotion(a,dt);
      assert.ok(a.motion.tilt.length()<.001);assert.equal(a.yaw,0)
   }
});
test('capsule sweeps a 10 cm wall, slides, lands on roofs, and ignores destroyed cover',()=>{
   const {a}=spar(3,0),cover=[{...wall}];
   const start=V(-12,0,0);
   a.p.set(19,0,7);a.v.set(79,0,48);a.kick.set(24,0,4);
   sweepCover(a,start,cover);
   close(a.p.x,-1.6925,.007);close(a.p.z,7,.01);
   close(a.v.x,0);close(a.kick.x,0);close(a.v.z,48);
   a.p.set(0,19,0);sweepCover(a,V(0,21,0),cover);close(a.ground,20.183);
   a.p.set(19,0,0);cover[0].alive=false;sweepCover(a,start,cover);
   close(a.p.x,19);close(a.ground,0)
});
test('opposing pilots cannot cross, deep overlaps separate, and momentum follows mass',()=>{
   for(const gap of [14,2,.002,0]){
      const {a,b,sim}=spar(1);
      a.p.set(-gap/2,0,0);b.p.set(gap/2,0,0);
      beginStep(a);beginStep(b);a.v.set(24,0,0);b.v.set(-24,0,0);
      if(gap===14){a.p.x=7;b.p.x=-7}
      const total=()=>a.v.x*massProperties(a).mass+b.v.x*massProperties(b).mass;
      const before=total();
      resolvePair(sim,a,b);
      assert.ok(b.p.x-a.p.x>=4.22);close(total(),before,.01);
      assert.ok(a.v.x>0&&b.v.x>0);
      close(a.v.x,b.v.x,.002)
   }
});
test('a blocked pilot yields the remaining separation to the free pilot',()=>{
   const {a,b,sim}=spar(3,0);sim.cover=[wall];
   a.p.set(1.693,0,0);b.p.set(3,0,0);beginStep(a);beginStep(b);sim.separate();
   assert.ok(a.p.x>1.68&&b.p.x-a.p.x>=4.22)
});
test('moving blade and moving target both hit between two disjoint end poses',()=>{
   const edge=x=>({base:V(x,4,-1),tip:V(x,4,3)});
   assert.equal(sweepEdge(3,edge(-4),edge(-4),V(),V()),null);
   assert.equal(sweepEdge(3,edge(4),edge(4),V(),V()),null);
   const hit=sweepEdge(3,edge(-4),edge(4),V(),V());
   close(hit.x,-1.78,.015);
   assert.ok(sweepEdge(3,edge(0),edge(0),V(7,0,0),V(-7,0,0)));
   assert.equal(sweepEdge(3,edge(0),edge(0),V(0,12,0),V(0,12,0)),null)
});
test('a lateral dodge can stay within the old angle and range while missing the blade',()=>{
   const {a,b,step}=spar();b.p.z=a.p.z+7;
   for(let i=1;i<=37;i++){
      if(i===11)b.p.x=-5.4;
      const ev=step({meleeTap:i===1});
      if(i===16){assert.ok(facing(a,b)<1.08&&a.p.distanceTo(b.p)<9.15);assert.ok(a.act.aimVector)}
      assert.ok(!ev.some(e=>e.type==='damage'))
   }
   assert.equal(a.dealt,0)
});
test('mirrored ship hulls stop a full-width high-speed crossing',()=>{
   const s=new Armada({},22),a=s.player;
   for(const u of [s.fleet.flag(1),s.fleet.flag(0)]){
      const start=at(u,-36,0,9);start.y-=4.1;
      a.p.copy(at(u,36,0,9));a.p.y-=4.1;
      a.v.set(81*u.face,0,0);avoidHull(a,u,start,dt);
      assert.ok(u.face*(a.p.x-u.p.x)<-10*u.size)
   }
});
test('approach matches a moving deck, brakes before touchdown, and holds support during hit pause',()=>{
   const s=new Armada({slot:3},518),a=s.player,u=s.fleet.flag(1);s.cd=0;
   for(const ship of s.escortsFor(a))s.fleet.strike(s,ship.ports[GENERATOR],99999,ship.p);
   const gen=u.ports[GENERATOR];s.damage(a,gen,8500,'bolt',centerOf(gen));
   a.p.copy(at(u,20,11,24));a.v.set(7,2,10);a.target=u.ports[3];
   const go=cmd=>{s.step(dt,{},{1:cmd,2:{},3:{},4:{}});return s.drain()};
   let peak=0,landing;
   for(let i=0;i<100&&!landing;i++){
      const old=a.p.clone();
      landing=go({board:true}).find(e=>e.type==='landing'&&e.a===a);
      close(a.motion.velocity.distanceTo(a.p.clone().sub(old).divideScalar(dt)),0);
      peak=Math.max(peak,a.motion.velocity.length());
      assert.ok(a.motion.support.distanceTo(u.v)<.02)
   }
   assert.ok(peak>16&&landing.speed>=4&&landing.speed<7&&a.landing>0&&a.motion.compression>0);
   const local=a.p.clone().sub(u.p);a.hitStop=.09;
   for(let i=0;i<90;i++)go({});
   assert.ok(a.p.clone().sub(u.p).distanceTo(local)<.006)
});
test('8,865 deterministic launch sites around four moving hulls stay inside the arena and clear the hull',()=>{
   const s=new Armada({slot:3},518),r=rng(5678),a=s.player,f=s.fleet;
   let count=0;
   for(const u of [f.flag(0),f.flag(1),f.ships[3],f.ships[8]]){
      const initial=u.p.clone();
      for(let i=0;i<3000;i++){
         a.p.copy(u.p).add(V((r()-.5)*88,r()*67-u.p.y,(r()-.5)*188));
         if(approach(a.p,u)>32)continue;
         a.v.set(r()*60-30,r()*60-30,r()*60-30);avoidHull(a,u);
         const local=a.p.clone().sub(u.p);
         if(!clearDeck(u,local,local))continue;
         assert.ok(chart(a,u));a.deck=u.index;a.latch=0;
         let n=0;
         while(a.latch<1&&++n<540){
            const previous=a.p.clone().sub(u.p);
            approachDeck(s,a,u,dt);u.p.addScaledVector(u.v,dt);
            assert.ok(a.p.y>=-.001&&a.p.y<=67.001);
            assert.ok(clearDeck(u,previous,a.p.clone().sub(u.p)));
            assert.ok(a.v.length()<182)
         }
         assert.equal(a.latch,1);assert.ok(a.p.distanceTo(at(u,18.9,6.5,15))<.002);
         u.p.copy(initial);s.drain();count++
      }
   }
   assert.equal(count,8865)
});

test('rigid spall bounces on ground, drifts in orbit and releases bodies at match end',()=>{
   for(const [map,spin] of [[0,false],[0,true],[3,true]]){
      const d=new Debris(spin?rng(518):()=>.5),{sim}=spar(3,map);
      const fx={spalls:{add(){}},fragments:{add(){}}};
      d.add(V(0,4,0),V(3,0,0),0xffffff,.51,1.8,true);
      let lowest=4,bounced=false,swung=false;
      for(let i=0;i<120;i++){
         d.update(sim,fx,dt);
         const {body}=d.pieces[0],y=body.translation().y;
         if(Math.abs(body.rotation().w)<.99)swung=true;
         if(y>lowest+.04)bounced=true;
         lowest=Math.min(y,lowest)
      }
      if(spin)assert.ok(swung);
      if(map){close(lowest,4);close(d.pieces[0].pos.x,3,.003)}
      else{assert.ok(lowest<1&&lowest>0);if(!spin)assert.ok(bounced)}
      for(let i=0;i<100;i++)d.update(sim,fx,dt);
      assert.equal(d.pieces.length,0);assert.equal(d.world.bodies.len(),0);
      d.dispose();assert.equal(d.world,null)
   }
});
test('rigid debris is capped, respects live and demolished walls and never changes pilot damage',()=>{
   const d=new Debris(rng(518)),{sim,a}=spar(3,0);sim.cover=[{...wall}];
   const fx={spalls:{add(){}},fragments:{add(){}}};
   for(let i=0;i<95;i++)d.add(V(-2,3,0),V(86,0,0),0xffffff,.28,2,true);
   for(let i=0;i<8;i++)d.update(sim,fx,dt);
   assert.ok(d.pieces.length<=36&&d.pieces.length>=24);
   assert.ok(d.pieces.every(p=>p.pos.x<0));
   sim.cover[0].alive=false;
   for(let i=0;i<22;i++)d.update(sim,fx,dt);
   assert.equal(d.fixed.size,0);
   for(let i=0;i<220;i++)d.update(sim,fx,dt);
   d.add(V(-2,3,0),V(86,0,0),0xffffff,.28,2,true);
   for(let i=0;i<8;i++)d.update(sim,fx,dt);
   assert.ok(d.pieces[0].pos.x>0);
   assert.equal(a.hp,a.max);d.dispose()
});
test('remote pilot interpolation stays on the server segment, including an abrupt stop and reconnect',()=>{
   let now=2000;
   const rooms=new Rooms(()=>now),{code}=rooms.change('alpha','create',{unit:3,map:3,capacity:2}).room;
   rooms.change('beta','join',{unit:2,code});
   for(const name of ['alpha','beta'])rooms.change(name,'ready',{code,ready:true});
   rooms.change('alpha','start',{code});
   const sim=rooms.rooms.get(code).sim;sim.cd=0;
   const view=new Battle(sim.cfg),packet=()=>JSON.parse(JSON.stringify(rooms.sync('beta',{code})));
   applyFrame(view,packet(),2,true);
   for(let i=0;i<15;i++){
      const input={z:i<6?1:i<11?-1:0};
      rooms.sync('alpha',{code,input});
      now+=50;
      const a=view.actors[0],from=a.p.clone(),state=packet();
      applyFrame(view,state,2,false);
      const to=a.netPos.clone(),d=from.distanceTo(to);
      let advanced=0;
      for(let k=0;k<8;k++){
         smoothFrame(view,dt);
         const moved=from.distanceTo(a.p);
         close(moved+a.p.distanceTo(to),d,.0001);
         assert.ok(moved>=advanced-1e-6);advanced=moved
      }
      assert.ok(a.p.distanceTo(to)<.001);
      assert.ok(a.motion.velocity.isVector3&&a.motion.tilt.isVector3&&a.motion.thrust.isVector3);
      assert.ok(!('travel' in state.state.actors[0])&&!('history' in state.state.actors[0]))
   }
   const remote=new Battle(sim.cfg);applyFrame(remote,packet(),2,true);
   assert.ok(remote.actors[0].motion.velocity.distanceTo(sim.actors[0].motion.velocity)<.001)
});
