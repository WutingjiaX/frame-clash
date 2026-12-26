import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {Chase} from '../src/chase.js';
import {T,units,SF} from '../src/common.js';
import {awakenings} from '../src/awakening.js';
const names=['MA-M21KF 高能光束步枪','MA-M02G 超级蝎虎座光束军刀','EQFU-3X 超级龙骑兵','MGX-2235 复相光束炮','高机动全弹齐射','MMI-M15E 旗鱼3电磁炮'];
function range(){
   const s=new Battle({mode:3,slot:SF,enemy:1,ally:2,other:0,drill:3},12),a=s.player;
   s.cover=[];s.cd=0;
   function run(ticks,press={},hold={}){
      const events=[];
      for(let i=0;i<ticks;i++){
         s.step(1/120,i?hold:{...hold,...press});
         events.push(...s.drain())
      }
      return events.filter(e=>e.type==='beam'&&e.a===a)
   }
   return {s,a,run}
}
test('X20A / weapon roster, alternate rifles, couple only when held, SEED independent of X',()=>{
   assert.deepEqual(units[SF].moves,names);assert.equal(awakenings[SF][0],'SEED觉醒');
   const {a,run}=range();
   run(40,{fire:true});const side=a.gunSide;run(40,{fire:true});
   assert.equal(a.gunSide,-side);assert.equal(a.mag,10);
   const rays=run(94,{awaken:true},{fire:true});
   assert.deepEqual(rays.map(e=>e.kind),['longRifle']);assert.equal(a.mag,6);
   assert.equal(rays[0].color,0x0dff32);
   assert.ok(a.weaponDamage[names[0]]>0);assert.ok(a.awake>11);assert.equal(a.gauge,100)
});
test('X20A / two rail muzzles and abdomen have independent cooldowns and attribution',()=>{
   const {a,run}=range();
   const rail=run(110,{rail:true});
   assert.deepEqual(rail.map(e=>e.index),[2,3]);
   assert.ok(rail.every(e=>e.color===0xffcf08));
   assert.ok(a.rail>0&&!a.ex);assert.ok(a.weaponDamage[names[5]]>0);
   const red=run(180,{ex:true});
   assert.equal(red.length,8);assert.ok(red.every(e=>e.index===4&&e.kind==='calidus'&&e.color===0xff0923));
   assert.ok(a.rail>0&&a.ex>0&&a.weaponDamage[names[3]]>0)
});
test('X20A / eight DRAGOONs distribute, focus on second tap, dock without firing through cooldown',()=>{
   const {a,run}=range();
   const waves=run(210,{sub:true},{subHeld:true});
   assert.equal(a.pods.length,8);assert.equal(new Set(a.pods.map(p=>p.b)).size,3);
   assert.equal(new Set(waves.map(e=>e.index)).size,8);
   assert.ok(a.weaponDamage[names[2]]>0);
   const recall=run(65,{sub:true});
   assert.ok([...waves,...recall].every(e=>e.color===0x0dff32));
   assert.equal(recall.length,8);assert.equal(a.pods.length,0);assert.ok(a.sub>0);
   run(20,{sub:true});assert.equal(a.pods.length,0)
});
test('X20A / tap concentrates and hold splits 13 emitters in seven colour-matched volleys',()=>{
   for(const assist of [false,true]){
      const {a,run}=range();
      const rays=run(426,{ult:true},{assist});
      assert.equal(rays.length,91);
      assert.equal(new Set(a.pods.map(p=>p.b)).size,assist?3:1);
      // Every volley preserves the standalone weapon colours, including all eight pods.
      const colors=[0x0dff32,0x0dff32,0xffcf08,0xffcf08,0xff0923,...Array(8).fill(0x0dff32)];
      for(const ray of rays)assert.equal(ray.color,colors[ray.index]);
      for(let i=0;i<13;i++)assert.equal(rays.filter(e=>e.index===i).length,7);
      assert.ok(a.weaponDamage[names[4]]>0);
      run(130);assert.equal(a.pods.length,0);assert.equal(a.act,null)
   }
});

test('J / every chassis and unlisted variants produce finite recoil',()=>{
   const chase=new Chase(new T.PerspectiveCamera(),{zoom:1,shake:true});
   for(let id=0;id<=units.length;id++){
      chase.resetMotion();
      chase.event({type:'shoot',a:{id,st:units[id],isPlayer:true,gunSide:1}});
      assert.ok(chase.vel.toArray().every(Number.isFinite)&&chase.vel.z<0,'slot '+id);
   }
});

test('X20A / chase camera stays finite through J taps, joined rifle and recovery',()=>{
   const sim=new Battle({mode:3,slot:SF,enemy:1,ally:2,other:0,drill:3},12);
   const camera=new T.PerspectiveCamera(44,1.6,.11,1500);
   const chase=new Chase(camera,{zoom:1,shake:true});
   sim.cover=[];sim.cd=0;
   const sides=[];let joined=false;
   for(let i=0;i<300;i++){
      sim.step(1/120,{fire:i===5||i===45||(i>=85&&i<200)});
      for(const e of sim.drain()){
         if(e.a===sim.player&&e.type==='shoot')sides.push(e.a.gunSide);
         if(e.a===sim.player&&e.type==='beam'&&e.kind==='longRifle')joined=true;
         chase.event(e);
      }
      chase.update(sim,null,1/120);
      assert.ok(camera.matrixWorld.elements.every(Number.isFinite),'world at tick '+i);
      assert.ok(camera.projectionMatrix.elements.every(Number.isFinite),'projection at tick '+i);
   }
   assert.equal(sides[1],-sides[0]);
   assert.ok(joined);
});
test('X20A / mounted weapons and DRAGOON launch do not inherit rifle aim or muzzle recoil',()=>{
   for(const key of ['rail','ex','sub']){
      const {a,run}=range();
      run(5,{fire:true});assert.ok(a.aim>0&&a.recoilTime>0);
      run(1,{[key]:true});
      assert.equal(a.aim,0,key);assert.equal(a.join,0,key);
      if(key==='sub')assert.equal(a.pods.length,8);
      else assert.equal(a.act.kind,key==='rail'?'xiphias':'calidus');
      let peak=0;
      for(let i=0;i<84;i++){
         run(1);peak=Math.max(peak,a.mountKick);
         assert.equal(a.recoilTime+a.recoil+a.aim,0,key)
      }
      assert.equal(peak,key==='sub'?0:1,key)
   }
});
