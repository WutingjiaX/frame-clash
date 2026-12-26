import {test} from 'node:test';
import assert from 'node:assert/strict';
import {V,UP} from '../src/common.js';
import {Battle,centerOf} from '../src/battle.js';
import {carriage,launchPose,boreLength} from '../src/shoulderLauncher.js';
import {Rooms} from '../server/matches.mjs';
import {applyFrame,smoothFrame} from '../src/online.js';

function range(map=2){
 const s=new Battle({mode:3,slot:3,enemy:1,map},71);
 s.cd=0;s.cover=[];
 const a=s.player,b=a.target;
 a.p.set(0,0,-18);a.yaw=0;b.p.set(0,0,18);
 s.brain=()=>({});
 return {s,a,b}
}
function tick(s,cmd={}){
 s.step(1/120,cmd);
 return s.drain()
}
const heavy=e=>e.type==='auxShot'&&e.heavy;
test('solver tracks the marked unit while moving without resampling spread or firing the rifle',()=>{
 for(const map of [2,3]){
   const {s,a,b}=range(map);
   const rng=s.rand;let calls=0;
   s.rand=()=>{calls++;return rng()};
   let release;
   for(let i=0;i<24;i++){
     b.p.y=map===3?25:7;b.p.x=2+i*.11;
     const events=tick(s,{ex:i===0,x:1});
     if(i<23)assert.ok(!events.some(heavy));
     else release=events.find(heavy)
   }
   assert.ok(release&&a.p.x<-.2&&a.rocketPitch>0);
   const axis=V(0,0,1).applyAxisAngle(V(1,0,0),-a.rocketPitch).applyAxisAngle(UP,a.yaw+a.rocketYaw);
   const lip=carriage(a.rocketPitch).applyAxisAngle(UP,a.yaw).add(a.p).addScaledVector(axis,boreLength);
   assert.ok(release.pos.distanceTo(lip)<1e-9&&release.dir.distanceTo(axis)<1e-9);
   const shell=s.shots.find(o=>o.a===a);
   assert.ok(shell.p.clone().addScaledVector(shell.v,-1/120).distanceTo(lip)<1e-9);
   assert.ok(Math.abs(shell.v.clone().add(V(0,shell.gravity/120,0)).length()-140)<1e-7);
   assert.equal(a.mag,a.st.mag);assert.equal(a.aim,0);assert.equal(a.recoilTime,0);
   if(map===2)assert.equal(calls,3)
 }
});
test('hitstop freezes the latch, a real stagger cancels it with no delayed shot',()=>{
 const {s,a,b}=range();
 tick(s,{ex:true});
 for(let i=0;i<13;i++)tick(s);
 const t=a.act.t;
 a.hitStop=.05;
 for(let i=0;i<6;i++){assert.ok(!tick(s).some(heavy));assert.equal(a.act.t,t)}
 assert.ok(s.damage(b,a,280,'shell',centerOf(a)));assert.equal(a.act,null);
 for(let i=0;i<96;i++)assert.ok(!tick(s).some(heavy));
 assert.equal(a.shots,0);assert.equal(a.rocketTime,0);
 assert.ok(a.ex>0&&a.stun===0);
});
test('lost target behind the pilot cannot swivel the carriage through 180 degrees',()=>{
 const {s,a,b}=range();
 for(let i=0;i<18;i++)tick(s,{ex:i===0});
 const p=launchPose(a);
 b.p.z=a.p.z-31;
 for(let i=18;i<23;i++)tick(s);
 const e=tick(s).find(heavy);
 assert.ok(e&&e.dir.angleTo(p.axis)<.12);assert.ok(e.dir.z>.9)
});
test('near cover between the bearing and mouth intercepts the explosive round once',()=>{
 const {s,a}=range();
 const wall={left:-3.8,right:-.2,near:a.p.z+3.2,far:a.p.z+3.5,h:12,alive:true,breakable:true,hp:1000};
 s.cover.push(wall);
 for(let i=0;i<23;i++)tick(s,{ex:i===0});
 const events=tick(s);
 assert.equal(events.filter(heavy).length,1);
 const blasts=events.filter(e=>e.type==='blast'&&e.kind==='shell');
 assert.equal(blasts.length,1);assert.ok(blasts[0].pos.z<wall.near);
 assert.equal(wall.hp,1000-325*1.31);assert.equal(a.shots,1);
 assert.equal(s.shots.length,0);assert.equal(a.dealt,0)
});
test('the next J can fire independently while the tube is returning',()=>{
 const {s,a}=range();
 for(let i=0;i<24;i++)tick(s,{ex:i===0});
 const events=tick(s,{fire:true,fireTap:true});
 assert.ok(events.some(e=>e.type==='shoot'));assert.ok(!events.some(heavy));
 assert.equal(a.mag,a.st.mag-1);assert.ok(a.aim>0&&a.recoilTime>0&&a.rocketTime>1)
});
test('network arm interpolates through 50 ms updates, never predicts firing on a lost packet',()=>{
 const rooms=new Rooms(()=>0);
 const {code}=rooms.change('p','create',{unit:3,map:2,capacity:2}).room;
 rooms.change('q','join',{unit:1,code});
 for(const name of ['p','q'])rooms.change(name,'ready',{code,ready:true});
 rooms.change('p','start',{code});
 const s=rooms.rooms.get(code).sim;s.cd=0;
 const view=new Battle(s.cfg),pilot=view.actors[0];
 let after=0;
 const read=first=>{
    const data=JSON.parse(JSON.stringify(rooms.sync('q',{code,after})));
    after=data.cursor;return applyFrame(view,data,2,first)
 };
 read(true);rooms.sync('p',{code,input:{ex:true}});
 let prior=0;
 for(let i=0;i<3;i++){
    for(let j=0;j<6;j++)rooms.step();
    assert.ok(!read(false).some(heavy));
    for(let j=0;j<3;j++){
       smoothFrame(view,1/60);
       assert.ok(pilot.act.poseT>=prior&&pilot.act.poseT-prior<.05);
       prior=pilot.act.poseT
    }
 }
 smoothFrame(view,.8);
 assert.equal(pilot.act.poseT,.2);assert.equal(pilot.rocketTime,0);assert.equal(view.shots.length,0);
 for(let i=0;i<6;i++)rooms.step();
 assert.equal(read(false).filter(heavy).length,1);assert.equal(pilot.act,null);
 const time=pilot.poseRocket;smoothFrame(view,1/60);
 assert.ok(pilot.poseRocket<time&&pilot.rocketTime===1.25);
 assert.equal(read(false).filter(heavy).length,0)
});

test('independent shoulder arm allows full strafe, climb, descent and sprint through ignition',()=>{
 for(const cmd of [{x:-1},{x:1,z:.6,up:true},{z:1,down:true},{x:1,dashHeld:true}]){
    const control=range(),armed=range();
    for(const {a} of [control,armed])if(cmd.down){a.p.y=24;a.airborne=true}
    for(let i=0;i<24;i++){
       tick(control.s,cmd);tick(armed.s,{...cmd,ex:i===0});
       assert.ok(control.a.p.distanceTo(armed.a.p)<1e-9);
       assert.ok(control.a.v.distanceTo(armed.a.v)<1e-9)
    }
    assert.equal(armed.a.shots,1)
 }
});
