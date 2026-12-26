import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle,centerOf,forward,right} from '../src/battle.js';
import {units,SI,T} from '../src/common.js';
import {poseRecovery} from '../src/recoveryMotion.js';
import {Chase} from '../src/chase.js';
import {CEILING,EDGE} from '../src/layout.js';
import {total,flight,rise,skid,prone,liftCost} from '../src/knockdown.js';

function duel(slot=3,enemy=0,online=true,map=0){
   const sim=new Battle({mode:0,slot,enemy,online,map,kits:['000','000']},734);
   sim.cd=0;sim.cover=[];
   const [a,b]=sim.actors;
   a.p.set(0,map===3?32:0,0);b.p.set(0,map===3?32:0,7);a.yaw=0;b.yaw=Math.PI;
   const step=(attack={},defend={})=>{
      sim.step(1/120,{}, {[a.key]:attack,[b.key]:defend});return sim.drain()
   };
   const cut=()=>sim.damage(a,b,200,'slash',centerOf(b),true);
   return {sim,a,b,step,cut}
}
test('ground recovery keeps a finite pivot on either side, including rigs without custom rest angles',()=>{
   for(const id of [...units.keys(),units.length])for(const side of [-1,1]){
      const {b,cut,step}=duel(0,id<units.length?id:SI);
      const rig={id,cradle:new T.Group(),hip:new T.Group(),body:new T.Group(),head:new T.Group(),legs:[],arms:[]};
      cut();b.down.side=side;
      for(let tick=0;tick<=Math.ceil(120*total)+2;tick++){
         poseRecovery(rig,b);
         rig.cradle.updateMatrix();
         assert.ok(rig.cradle.matrix.elements.every(Number.isFinite),`unit ${id}, side ${side}, tick ${tick}`);
         if(tick===100)assert.ok(Math.abs(rig.cradle.rotation.x)>1);
         step()
      }
      assert.ok(!b.down);
      assert.ok(rig.cradle.matrix.equals(new T.Matrix4()))
   }
});

test('a low crate masking the fallen Sword Impulse clears for the chase camera until it stands up',()=>{
   const sim=new Battle({mode:0,slot:SI,enemy:0,online:true,map:0},734);
   const [a,b]=sim.actors;
   sim.cd=0;a.p.set(19,0,-16.32);a.yaw=0;b.p.set(19,0,61);a.target=b;
   const crate=sim.cover.find(c=>c.x===15&&c.z===-32);
   const chase=new Chase(new T.PerspectiveCamera(44,16/9,.16,1550),{zoom:1,shake:false});
   const hidden=()=>{chase.update(sim,null,1/60);return chase.hide.includes(crate.id)};
   assert.equal(hidden(),false);
   a.down={space:false,duration:total,groundAt:total-flight,side:1,move:''};a.fall=rise+.2;
   assert.equal(hidden(),true);
   assert.ok(crate.alive);
   a.down=null;a.fall=0;
   assert.equal(hidden(),false)
});

test('the player chase view keeps both prone Sword Impulse boots above the HP display',()=>{
   const {sim,a,b}=duel(SI,3);
   a.p.set(0,0,16);a.yaw=Math.PI;a.target=b;b.p.set(0,0,0);
   a.down={space:false,duration:total,groundAt:total-flight,side:1,move:''};a.fall=.68;
   const camera=new T.PerspectiveCamera(44,1.6,.16,1550);
   new Chase(camera,{zoom:1,shake:false}).update(sim,null,1/60);
   // Ankle offsets sampled from the rendered frame after the slide.
   for(const offset of [[1.31,1.46,4.71],[-2.12,1.55,4.29]]){
      const p=new T.Vector3(...offset).add(a.p).project(camera);
      assert.ok(Math.abs(p.x)<.9&&Math.abs(p.y)<.7)
   }
   assert.ok(Math.abs(centerOf(b,4).project(camera).y)<.8)
});

const near=(n,t)=>assert.ok(Math.abs(n-120*t)<=2,n+' ticks for '+t+' s');

for(const online of [false,true])for(const map of [0,1,2,3]){
   test((online?'room':'local')+' map '+map+' / every full K matchup knocks down once and releases on time',()=>{
     for(const [slot,u] of units.entries())for(const enemy of units.keys()){
        const {a,b,sim,step}=duel(slot,enemy,online,map);
        const hits=[],touch=[],wake=[];
        let hit,free,protection;
        for(let n=0;n<425;n++){
           for(const e of step(hit==null?{melee:true,meleeTap:n===0}:{},n-hit>135?{block:true}:{})){
              if(e.type==='damage'&&e.a===a&&e.b===b&&e.kind==='slash'){
                 hits.push(e);if(e.finish)hit=n
              }
              if(e.a===b&&e.type==='slam')touch.push(n-hit);
              if(e.a===b&&e.type==='wake')wake.push(n-hit)
           }
           if(hit==null)continue;
           if(b.down){
             assert.ok(b.inv&&b.fall&&b.stun&&!b.guard);
             if(n-hit===99){
                const hp=b.hp;
                assert.equal(sim.damage(a,b,140,'bolt',centerOf(b)),false);
                assert.equal(sim.damage(a,b,330,'slash',centerOf(b),true),false);
                assert.equal(b.hp,hp)
             }
           }else if(free==null){
              free=n-hit;assert.ok(!b.fall&&!b.stun&&b.inv&&b.guard)
           }
           if(!b.inv){protection=n-hit;break}
        }
        assert.equal(hits.length,u.melee.length,slot+'/'+enemy);
        assert.ok(hits.at(-1).finish);assert.equal(wake.length,1);near(wake[0],flight+skid+prone);
        if(map===3){assert.deepEqual(touch,[]);assert.ok(b.airborne)}
        else{assert.equal(touch.length,1);near(touch[0],flight);assert.equal(b.p.y,0)}
        near(free,total);near(protection,total+.18)
     }
   })
}

test('pressure protection blocks extra stun but not a clean finisher, armor, front guard and dash win',()=>{
   const {sim,a,b,cut}=duel();
   b.heat=230;sim.damage(a,b,100,'slash',centerOf(b));
   assert.ok(b.broken&&b.strainGrace);
   const stun=b.stun;
   sim.damage(a,b,35,'slash',centerOf(b));assert.equal(b.stun,stun);
   cut();assert.ok(b.down&&!b.broken);
   for(const prop of [{brace:.3},{guard:true,guardTime:.4},{guard:true,guardTime:.06},{dash:.13},{inv:.4}]){
      const q=duel();Object.assign(q.b,prop);q.cut();
      assert.ok(!q.b.down&&!q.b.fall)
   }
});

for(const map of [0,3])for(const [move,cmd] of Object.entries({stand:{},back:{z:-1},left:{x:-1},right:{x:1},lift:{up:true}})){
   test('map '+map+' / late input chooses '+move+' once, no double dash',()=>{
      const {b,cut,step}=duel(2,3,true,map);cut();
      let start,energy,wakes=0;
      const side=right(b.yaw),f=forward(b.yaw);
      for(let i=0;i<183;i++){
         if(i===116){start=b.p.clone();energy=b.energy}
         const ev=step({},i>=116&&i<122?cmd:i===160?{dash:true}:{});
         for(const e of ev){
            assert.notEqual(e.type,'dash');
            if(e.type==='wake'){assert.equal(e.move,move);wakes++}
         }
      }
      assert.equal(wakes,1);
      const delta=b.p.clone().sub(start);
      if(move==='back')assert.ok(delta.dot(f)<-8);
      if(move==='left'||move==='right')assert.ok(delta.dot(side)*(move==='left'?-1:1)>6);
      if(move==='lift'){assert.ok(delta.y>5&&b.airborne);assert.equal(b.energy,energy-liftCost)}
      else assert.equal(b.energy,energy);
      if(move==='stand')assert.ok(delta.length()<.5)
   })
}

test('old stick input decays, overheated launch is free to fall back to standing',()=>{
   for(const hot of [false,true]){
      const {b,step,cut}=duel();cut();b.hot=hot?3:0;
      for(let n=0;n<153;n++)step({},{x:n<77?1:0,up:hot});
      assert.equal(b.down.move,'stand');assert.ok(!b.airborne)
   }
});

test('descent at altitude has a fixed recovery deadline, terrain contact cannot re-lock the pilot',()=>{
   for(const h of [3,20,CEILING]){
      const {b,step,cut}=duel();
      b.airborne=true;b.p.y=h;cut();let wakes=0,slams=0;
      for(let i=0;i<365;i++){
         const events=step();
         wakes+=events.filter(e=>e.type==='wake').length;
         slams+=events.filter(e=>e.type==='slam').length;
         if(i>=181)assert.ok(!b.down&&!b.fall&&!b.stun)
      }
      assert.equal(wakes,1);assert.ok(slams<=1);assert.equal(b.p.y,0)
   }
});

test('platform, outer border and respawn do not strand the recovery state',()=>{
   const {b,sim,step,cut}=duel();
   sim.cover.push({alive:true,left:-22,right:22,near:0,far:EDGE,h:6});
   b.p.set(0,6.183,EDGE-5);b.ground=6.183;cut();
   for(let i=0;i<152;i++)step({},{z:-1});
   assert.equal(b.down.move,'back');assert.ok(b.down.groundAt>0);
   assert.equal(b.p.z,EDGE);assert.equal(b.p.y,b.ground);
   sim.respawn(b);assert.ok(!b.down&&!b.techDown&&!b.fall&&!b.stun);
   for(let i=0;i<185;i++)assert.ok(!step().some(e=>e.type==='wake'))
});

test('a guaranteed cannon waits through prone protection without dropping pulses',()=>{
   const {sim,a,b,step}=duel();a.gauge=100;
   let shots=0,paused=false,old;
   for(let i=0;i<690;i++){
     if(!old&&a.act?.support&&a.act.t>1.20){
        sim.damage(a,b,120,'slash',centerOf(b),true);old=b.down
     }
     for(const e of step({ult:i===0})){
       if(e.type==='damage'&&e.kind==='ult'){assert.ok(b.down!==old);shots++}
     }
     if(old&&b.down===old&&a.act?.support&&a.act.t>1.55)paused=true;
   }
   assert.ok(paused);assert.equal(shots,11);assert.equal(a.act,null)
});

test('drill uses normal melee, accepts the stop switch, and leaves the standard dummy order intact',()=>{
 for(const map of [0,3])for(const slot of units.keys()){
   const sim=new Battle({mode:3,drill:0,recoveryDrill:true,slot,enemy:3,map},734);sim.cd=0;
   const seen=[];
   for(let n=0;n<1120;n++){
      sim.step(1/120,{dummy:n===720});
      for(const e of sim.drain())if(e.type==='damage'&&e.finish)seen.push(e)
   }
   assert.equal(seen.length,2);assert.equal(sim.dummy,0);
   assert.ok(seen.every(e=>e.b===sim.player&&e.kind==='slash'));
   sim.step(1/120,{dummy:true});assert.equal(sim.dummy,3)
 }
});
