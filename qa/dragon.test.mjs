import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle,centerOf} from '../src/battle.js';
import {T,WATARU,units,V} from '../src/common.js';
import {DragonRig} from '../src/dragonRig.js';
import {earn} from '../src/awakening.js';
import {formOf,impactAt,steerIce} from '../src/dragon.js';
import {showcase} from '../src/showcase.js';
import {Rooms} from '../server/matches.mjs';
import {applyFrame} from '../src/online.js';
import {installSource} from './rig-sources.mjs';
await installSource('dragon');

function duel(d=15,enemy=0){
   const s=new Battle({mode:0,online:true,slot:WATARU,enemy,map:2},93);
   const [a,b]=s.actors;s.cd=0;s.cover=[];a.p.set(0,0,0);b.p.set(0,0,d);
   const events=[];
   function tick(frames,c={},other={}){
      for(let j=0;j<frames;j++){
         s.step(1/120,{},{[a.key]:c,[b.key]:other});events.push(...s.drain())
      }
   }
   return {s,a,b,tick,events}
}
const skills=[
 ['fire','lion',41],['melee','king',12],['sub','phoenix',32],['ex','tiger',32],
 ['ult','toryu',58],['rail','moon',25],['vulcan','thunder',64]
];
for(const [slot,[key,form,range]] of skills.entries()){
   for(const asc of [false,true])test('Wataru '+key+(asc?' in permanent form':' returns from '+form),()=>{
      const {a,b,tick,events}=duel(asc&&key==='sub'?16:asc&&key==='vulcan'?12:range);
      a.hp-=900;a.gauge=a.resolve=100;
      tick(1,{awaken:asc});tick(1,{[key]:true,meleeTap:key==='melee'});
      assert.equal(formOf(a),asc?'super':form);
      tick(41);
      if(asc&&key==='rail')assert.ok(a.inv>0);
      if(!asc&&key==='ex')assert.ok(b.stun>.33);
      tick(355);
      assert.equal(a.act,null);
      assert.equal(formOf(a),asc?'super':'base');
      if(key==='rail'){
         assert.equal(a.hp,a.max-900+(asc?0:Math.round(a.max*.15)));assert.ok(a.rail>0)
      }else{
         const name=asc?a.st.ascended[slot]:slot===6?'冰牙雷龙拳':a.st.moves[slot];
         assert.ok(a.weaponDamage[name]>0,JSON.stringify(a.weaponDamage));
         if(key==='ult')assert.equal(events.filter(e=>e.type==='ult').length,1);
         if(!asc&&key==='sub')assert.equal(events.filter(e=>e.type==='shoot').length,5)
      }
   })
}
test('permanent form charges slowly, survives respawn, resets in a new match',()=>{
   const {a,s,tick}=duel();
   assert.equal(a.resolve,0);earn(a,100);assert.equal(a.resolve,65);
   earn(a,70);tick(1,{awaken:true});tick(1801);
   s.respawn(a);assert.equal(formOf(a),'super');assert.equal(a.resolve,0);
   assert.equal(formOf(duel().a),'base')
});
test('Toryu tracks the original lock during a guard, dash, remote field and cross-up behind cover',()=>{
   const {a,b,tick,s,events}=duel(70,3);
   a.gauge=100;a.yaw=Math.PI;
   const other=s.spawn(1,1,42,42,true);
   tick(1,{ult:true});assert.equal(a.act.target,b);
   tick(175);a.target=other;
   b.p.set(0,24,-57);b.awake=10;
   s.cover=[{x:0,z:-21,left:-30,right:30,near:-22,far:-20,h:48,alive:true}];
   tick(34);
   b.inv=1;b.guard=true;b.dash=.1;b.field=1;
   tick(13,{}, {block:true});
   assert.ok(b.hp<b.max);assert.equal(other.hp,other.max);
   assert.equal(events.filter(e=>e.type==='damage'&&e.kind==='ult').length,1);
   assert.equal(events.find(e=>e.type==='damage'&&e.kind==='ult').guard,false)
});
test('Toryu waits out a protected victim and settles only once',()=>{
   const {s,a,b,tick,events}=duel();
   a.gauge=100;tick(1,{ult:true});tick(199);
   const h=a.act;
   s.damage(a,b,230,'slash',centerOf(b),true,V(0,0,1),true,true);
   assert.ok(b.down);tick(29);assert.equal(h.tick,0);assert.ok(h.t<=impactAt);
   tick(430);assert.equal(events.filter(e=>e.type==='damage'&&e.kind==='ult').length,1)
});
test('all fifteen demonstration sequences execute with the corresponding form',()=>{
   const takes=showcase(WATARU);assert.equal(takes.length,15);
   for(const take of takes){
      const {a,tick}=duel(take.range);
      a.gauge=a.resolve=100;
      let played=false;
      for(let n=0;n<take.frames;n++){
         tick(1,take.input(n));
         if(a.fired||a.act){
            assert.equal(formOf(a)==='super',!!take.variant,take.name);played=true
         }
      }
      assert.ok(played,take.name);
      if(take.key!=='L')assert.ok(a.dealt>0,take.name)
   }
});
test('both room perspectives retain the permanent form, target and slash lock',()=>{
   const rooms=new Rooms(),{code}=rooms.change('alpha','create',{unit:WATARU,map:0,capacity:2}).room;
   rooms.change('beta','join',{unit:1,code});
   for(const n of ['alpha','beta'])rooms.change(n,'ready',{code,ready:true});
   rooms.change('alpha','start',{code});
   const {sim}=rooms.rooms.get(code);
   sim.cd=0;sim.cover=[];sim.actors[0].resolve=sim.actors[0].gauge=100;
   rooms.sync('alpha',{code,input:{awaken:true}});rooms.step();
   rooms.sync('alpha',{code,input:{ult:true}});rooms.step();
   for(const [index,name] of ['alpha','beta'].entries()){
      const view=new Battle(sim.cfg);
      applyFrame(view,JSON.parse(JSON.stringify(rooms.sync(name,{code,after:0}))),index+1,true);
      const a=view.actors[0];
      assert.equal(a.st.name,units[WATARU].name);
      assert.equal(formOf(a),'super');assert.equal(a.act.dragon,4);
      assert.equal(a.act.target,view.actors[1]);assert.ok(a.act.lock.isVector3)
   }
})

test('four spectator CPUs can transform, awaken and use the finisher without player input',()=>{
   const s=new Battle({watch:'ffa',slot:WATARU,enemy:WATARU,other:WATARU,ally:WATARU,map:2,mode:0,diff:2},81);
   const seen=new Set();let barrageSeen=false;
   for(let j=0;j<18000&&!s.result;j++){
      s.step(1/120,{});
      if(s.shots.some(o=>o.type==='iceShard'))barrageSeen=true;
      for(const e of s.drain())if(e.type==='awaken'){
         assert.ok(!seen.has(e.a.key));seen.add(e.a.key)
      }
   }
   assert.equal(s.actors.length,4);
   assert.ok(s.result&&seen.size);assert.ok(barrageSeen);
   assert.ok(s.actors.some(a=>a.weaponDamage['必胜登龙剑']>0));
   for(const a of s.actors){
      assert.equal(a.id,WATARU);
      if(seen.has(a.key))assert.equal(formOf(a),'super')
   }
})

test('dragon forms keep a single visible loadout and share geometry across instances',()=>{
   const rig=new DragonRig(new T.Group(),WATARU,0);
   const other=new DragonRig(new T.Group(),WATARU,1);
   const checked=new Set();
   const original=other.shell.map(({mesh})=>mesh.geometry);
   const poses=[
      ['base',{}],
      ['lion',{fired:.27}],
      ['king',{act:{kind:'slash',style:'cross',step:0,len:.63,t:.28}}],
      ...skills.slice(2).map(([,form],j)=>[form,{act:{kind:form==='toryu'?'ult':'dragon',dragon:j+2,len:1,t:.25}}]),
      ['super',{awake:12}],
      ['base',{}]
   ];
   for(const [form,state] of poses){
      rig.pose(state,0,1,true);
      rig.root.updateMatrixWorld(true);
      assert.equal(rig.form,form);
      assert.equal(rig.sheath.visible,form==='base'||form==='lion');
      assert.equal(rig.arms[0].blade.visible,['king','tiger','toryu','thunder','super'].includes(form));
      assert.equal(rig.tail[0].visible,['tiger','thunder','super'].includes(form));
      assert.equal(rig.halo.visible,form==='moon');
      let triangles=0;
      rig.root.traverseVisible(node=>{
         if(!node.isMesh)return;
         const g=node.geometry;
         assert.ok(node.matrixWorld.elements.every(Number.isFinite),form+' '+node.name);
         triangles+=g.index.count/3;
         if(checked.has(g))return;
         checked.add(g);
         for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite),form+' '+node.name);
         assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
      });
      assert.ok(triangles>=180000&&triangles<=220000,form+' '+triangles);
      if(form==='base')rig.shell.forEach(({mesh},i)=>assert.equal(mesh.geometry,original[i]));
      assert.equal(other.form,'base');
   }
   rig.destroy();other.destroy()
});

test('thunder thrust aims the blade at the collision evaluated on release',()=>{
   const {a,b,tick,events}=duel(54);
   tick(1,{vulcan:true});tick(17);
   const early=a.act.lock.clone();
   b.p.x+=11;
   tick(23);
   const ray=events.find(e=>e.type==='beam'&&e.kind==='thunder');
   assert.ok(ray);
   assert.ok(ray.to.distanceTo(early)>8);
   assert.ok(a.act.lock.distanceTo(ray.to)<1e-5);
   const rig=new DragonRig(new T.Group(),WATARU,0);
   rig.root.position.copy(a.p);rig.root.rotation.y=a.yaw;
   rig.pose(a,0,.01);
   const {base,tip}=rig.blades[0];
   const point=tip.getWorldPosition(V());
   const edge=point.clone().sub(base.getWorldPosition(V())).normalize();
   assert.ok(edge.dot(ray.to.clone().sub(point).normalize())>.999);
   rig.destroy()
});

test('moon shield detaches, pulses over the pilot, and returns without moving the carrier',()=>{
   const rig=new DragonRig(new T.Group(),WATARU,0);
   const act={kind:'dragon',dragon:5,t:0,len:1.23};
   rig.pose({act},0,.01);
   const back=rig.halo.position.clone();
   for(const t of [0,.35,.64,.93,1.23]){
      act.t=t;rig.pose({act},t,.01);
      assert.ok(back.equals(rig.halo.position));
      if(t>0&&t<1.23)assert.ok(rig.shield.position.y>rig.head.position.y+4);
      else assert.ok(rig.shield.position.distanceTo(back)<.001);
      assert.ok(!rig.blades[0].node.visible);
   }
   rig.pose({},2,.01);
   assert.ok(!rig.shield.visible&&!rig.halo.visible);
   rig.destroy()
});

test('royal trails distinguish all four cuts and stay off during sword guard',()=>{
   const rig=new DragonRig(new T.Group(),WATARU,0);
   const {a,tick}=duel(16);
   a.resolve=100;
   tick(1,{awaken:true});tick(1,{sub:true});
   let beat=0;
   for(let i=0;i<120&&a.act;i++){
      tick(1);
      if(!a.act||a.act.tick===beat)continue;
      rig.pose(a,i/120,1/120);
      assert.equal(rig.trail,++beat);
      assert.equal(rig.paired,true);
   }
   assert.equal(beat,4);
   rig.pose({awake:12,act:{kind:'dragon',dragon:5,t:.41,len:.92}},2,.01);
   assert.equal(rig.trail,0);
   rig.destroy()
});

test('sword switches from back to hand once, clears the crest, then descends through contact',()=>{
   const rig=new DragonRig(new T.Group(),WATARU,0);
   const act={kind:'ult',dragon:4,t:0,len:2.48};
   const {tip,node}=rig.blades[0];
   for(const awake of [0,12]){
      const height=t=>{
         act.t=t;rig.pose({act,awake},t,.01);
         assert.equal(node.visible,!rig.sheath.visible);
         return node.visible?tip.getWorldPosition(V()).y:rig.sheath.localToWorld(V(0,8.61,0)).y
      };
      height(.08);assert.equal(rig.sheath.visible,!awake);
      height(.13);assert.ok(node.visible);
      assert.ok(height(1.56)>18);
      const mid=height(impactAt);
      const base=rig.blades[0].base.getWorldPosition(V()),end=tip.getWorldPosition(V());
      const contact=base.clone().lerp(end,(7.5-base.z)/(end.z-base.z));
      assert.ok(Math.abs(contact.y-4.2)<.6);
      assert.ok(height(1.95)<mid);
      for(let j=0;j<298;j++)assert.ok(height(j/120)>.15,'grounded sword at '+j);
   }
   rig.destroy()
});

const iceInput={assist:true,fire:true,fireTap:true};
test('White Tiger launches three interleaved fans, with an independent cooldown and no J leakage',()=>{
   const {s,a,tick,events}=duel(100);
   const mag=a.mag;
   tick(1,iceInput);tick(66);
   assert.equal(formOf(a),'tiger');
   const waves=events.filter(e=>e.iceWave!=null);
   assert.deepEqual(waves.map(e=>e.iceWave),[0,1,2]);
   assert.ok(waves.every(e=>e.name==='白虎冰牙弹'));
   const shards=s.shots.filter(o=>o.type==='iceShard');
   assert.equal(new Set(shards.map(o=>o.key)).size,57);
   const rows=Map.groupBy(shards,o=>o.age);
   assert.equal(rows.size,3);
   for(const row of rows.values()){
      assert.equal(row.length,19);
      assert.ok(row.some(o=>o.v.x<-40)&&row.some(o=>o.v.x>40))
   }
   tick(135);tick(4,iceInput);tick(24);
   assert.ok(a.gatling>0);
   assert.equal(a.mag,mag);
   assert.equal(formOf(a),'base');
   assert.equal(events.filter(e=>e.iceCharge).length,1)
});
test('ice pellets only drift a few degrees, with no second lock after a dash',()=>{
   const {b}=duel(100);
   const shard={b,p:V(0,4.2,0),v:V(16,0,113),age:0,track:true};
   const start=shard.v.clone();
   for(let j=0;j<120;j++){shard.age+=1/120;steerIce(shard,1/120)}
   const turn=start.angleTo(shard.v);
   assert.ok(turn>0&&turn<.073);
   assert.ok(Math.abs(start.length()-shard.v.length())<1e-6);
   b.dash=.1;shard.age=.12;shard.v.copy(start);steerIce(shard,1/120);
   b.dash=0;steerIce(shard,1/120);
   assert.equal(shard.track,false);
   assert.ok(shard.v.equals(start))
});
test('a sidestep escapes the ice fan and close hits count as White Tiger damage',()=>{
   function shoot(d,dash){
      const {a,tick}=duel(d);
      tick(1,iceInput);tick(41);
      tick(1,{},dash?{x:1,dash:true}:{});tick(182,{},dash?{x:1}:{});
      return a.weaponDamage['白虎冰牙弹']||0
   }
   const near=shoot(6),mid=shoot(33);
   assert.ok(near>mid&&mid>0);
   assert.equal(shoot(33,true),0)
});
test('Moonlight pays the ward and full boost on pulse three only, then wears off',()=>{
   const {a,b,s,tick}=duel(50);
   a.hp-=900;a.energy=0;
   tick(1,{rail:true});tick(100);
   assert.ok(!a.moonWard);
   assert.equal(a.hp,a.max-900+Math.round(a.max*.1));
   tick(13);
   assert.ok(a.moonWard>5.9);
   assert.equal(a.energy,a.st.boost);
   const hit=()=>{
      const hp=a.hp;
      s.damage(b,a,400,'bolt',centerOf(a),false,V(0,0,-1));
      return hp-a.hp
   };
   const reduced=hit();
   tick(740);assert.equal(a.moonWard,0);
   const normal=hit();
   assert.ok(normal>0&&Math.abs(normal*.75-reduced)<=1,[normal,reduced].join('/'))
});

test('both room clients see the same fan origin, 57 ice shards and their original lock',()=>{
   const rooms=new Rooms(),{code}=rooms.change('alpha','create',{unit:WATARU,map:0,capacity:2}).room;
   rooms.change('beta','join',{unit:1,code});
   for(const name of ['alpha','beta'])rooms.change(name,'ready',{code,ready:true});
   rooms.change('alpha','start',{code});
   const {sim}=rooms.rooms.get(code);
   sim.cd=0;sim.cover=[];
   const [a,b]=sim.actors;
   a.p.set(0,0,-47);a.yaw=0;b.p.set(0,0,47);
   rooms.sync('alpha',{code,input:iceInput});
   for(let n=0;n<67;n++)rooms.step();
   for(const [idx,name] of ['alpha','beta'].entries()){
      const view=new Battle(sim.cfg);
      applyFrame(view,JSON.parse(JSON.stringify(rooms.sync(name,{code,after:0}))),idx+1,true);
      const [pilot,target]=view.actors;
      assert.equal(pilot.act.dragon,7);
      assert.ok(pilot.act.fan.isVector3);
      assert.equal(view.shots.length,57);
      assert.ok(view.shots.every(o=>o.type==='iceShard'&&o.a===pilot&&o.b===target))
   }
});

test('White Tiger stows the sword and opens both hands, then restores the sword and helmet for thunder',()=>{
   const rig=new DragonRig(new T.Group(),WATARU,0);
   const pose=(dragon,t)=>rig.pose({act:{kind:'dragon',dragon,len:.94,t}},0,1,true);
   pose(3,.25);
   const hands=rig.arms.map(arm=>arm.wrist.children[0].geometry);
   pose(7,.25);
   assert.ok(rig.arms.every((arm,j)=>arm.wrist.children[0].geometry!==hands[j]&&!arm.blade?.visible));
   pose(3,.25);
   assert.ok(rig.arms.every((arm,j)=>arm.wrist.children[0].geometry===hands[j]));
   assert.ok(rig.arms[0].blade.visible&&!rig.crest.visible);
   pose(6,.022);assert.ok(rig.crest.visible&&rig.crest.position.y>10);
   pose(6,.29);assert.ok(Math.abs(rig.crest.position.y)<.001)
});
