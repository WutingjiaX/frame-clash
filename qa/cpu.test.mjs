import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {Armada} from '../src/armada.js';
import {Raid} from '../src/raid.js';
import {WATARU} from '../src/content/roster.js';
import {at,DOCK} from '../src/warfleet.js';
import {registerHit} from '../src/links.js';
import {equip} from '../src/auxiliary.js';

const dt=1/120;
function setup(slot=0,d=50,diff=1){
   const s=new Battle({watch:'1v1',slot,enemy:1,diff},245);
   s.cd=0;s.t=3;s.cover=[];
   const [a,b]=s.actors;
   a.p.set(0,0,-d/2);b.p.set(0,0,d/2);
   s.rand=()=>.35;
   const step=()=>{s.step(dt,{}, {1:s.brain(a,dt),2:{}});return s.drain()};
   return {s,a,b,step}
}
test('30th CPU uses the available finisher independently and respects the range and mission restrictions',()=>{
   for(const [distance,main,sword,allowed,expected] of [
      [18,0,100,true,'overdriveCut'],[18,100,0,true,'collapse'],[55,100,100,true,'collapse'],
      [55,0,100,true,null],[18,100,100,false,null]
   ]){
      const {a,step}=setup(6,distance);
      a.gauge=main;a.cutGauge=sword;a.bot.allowBurst=allowed;
      const ult=step().find(e=>e.type==='ult');
      assert.equal(!!ult,!!expected);
      if(expected)assert.equal(a.act.kind,expected)
   }
});
test('CPU spends real resolve once and remains a spectator seat',()=>{
   for(let id=0;id<7;id++){
      const {a,step}=setup(id,26);
      a.resolve=100;
      assert.ok(step().some(e=>e.type==='awaken'&&e.a===a));
      assert.equal(a.resolve,0);assert.ok(!a.isPlayer&&a.awake);
      assert.ok(!step().some(e=>e.type==='awaken'||e.type==='awakeDenied'))
   }
});
test('pursuit spends sprint, stops at weapon range and respects the reaction interval',()=>{
   const {s,a,b,step}=setup(2,104);
   for(let n=0;n<26;n++)step();
   assert.ok(a.sprinting&&a.sprint<1);
   b.p.copy(a.p);b.p.z+=9;
   assert.ok(s.brain(a,dt).dashHeld);
   s.t=a.bot.think;
   assert.ok(!s.brain(a,dt).dashHeld);
   const delay=level=>{const {s,a}=setup(1,80,level);s.brain(a,dt);return a.bot.think-s.t};
   assert.ok(delay(0)>delay(1)&&delay(1)>delay(2))
});
test('different pilots keep different ranges and a flanker answers a guard',()=>{
   const order=id=>{const {s,a}=setup(id,40);return s.brain(a,dt)};
   assert.ok(order(1).z<0&&order(2).z>0);
   const {s,a,b}=setup(2,18);b.guard=true;
   assert.ok(s.brain(a,dt).ex);
   assert.ok(!s.brain(a,dt).ex)
});
test('linked fire switches to a heavy weapon or spends energy on extended melee',()=>{
   const {s,a,b}=setup(6,56);
   registerHit(a,b,'bolt',s.t-.23,true);registerHit(a,b,'bolt',s.t-.02,true);
   assert.ok(s.brain(a,dt).ex);
   const near=setup(0,25);
   registerHit(near.a,near.b,'bolt',near.s.t-.03,true);
   near.step();
   assert.ok(near.a.act?.catch&&near.a.energy<near.a.st.boost)
});
test('recovery uses legal escape and tech windows and cannot spend a cooling escape',()=>{
   for(const mode of ['tech','emergency','cooldown']){
      const {a,b,step}=setup(0,8,2);
      a.stun=.32;a.meleeSource=b;
      if(mode==='tech')a.launch=.2;else a.escapeWindow=.23;
      if(mode==='cooldown')a.escapeCD=1;
      const dash=step().find(e=>e.type==='dash');
      if(mode==='cooldown')assert.ok(!dash&&a.stun);
      else assert.ok(dash?.[mode]&&!a.stun)
   }
});
test('a protected victim cancels held fire and offensive module use',()=>{
   const {s,a,b,step}=setup(6,52);a.bot.skill=8;
   assert.ok(s.brain(a,dt).fire);
   equip(a,'D00');a.rack.next=0;
   b.inv=1;
   assert.ok(!s.brain(a,dt).fire);
   assert.ok(!step().some(e=>e.type==='shoot'||e.type==='aux'));
   assert.equal(a.rack.cells[0].cd,0)
});
test('an incoming shell prompts barrier deployment, a receding shell does not',()=>{
   for(const sign of [1,-1]){
      const {s,a,b}=setup(3,50,2);
      s.shots.push({a:b,type:'shell',p:a.p.clone().add({x:0,y:4,z:19}),v:a.v.clone().set(0,0,sign*100),life:2,age:0,radius:.4});
      const c=s.brain(a,dt);
      assert.equal(!!(c.block&&c.sub),sign===-1)
   }
});
test('damaged part focus uses the regular cycle button and keeps novice aim centered',()=>{
   for(const diff of [0,2]){
      const {a,b,step}=setup(1,60,diff);
      b.wear[0]=630;step();
      assert.equal(a.focus,diff?0:-1)
   }
});
test('wingman changes away from an invulnerable target, then releases controls on transfer',()=>{
   const s=new Battle({mode:1},4),[p,b,a,d]=s.actors;
   s.cover=[];s.t=4;a.target=b;b.inv=.72;
   d.p.copy(b.p);d.p.x+=3;
   s.brain(a,dt);assert.equal(a.target,d);
   a.request='sub';a.focus=1;s.transferTo(a);
   assert.ok(!p.isPlayer&&a.isPlayer&&!a.bot.pilot&&!a.request&&a.focus===-1)
});
test('scripted training remains inert outside counter mode',()=>{
   const s=new Battle({mode:3},4),b=s.actors[1];s.t=5;
   s.dummy=2;s.brain(b,dt);
   s.dummy=0;assert.deepEqual(s.brain(b,dt),{});assert.ok(!b.bot.pilot);
   s.dummy=1;assert.ok(!s.brain(b,dt).fire)
});
test('a damaged wingman returns, holds dock for the service time and departs',()=>{
   const s=new Armada({},518),a=s.actors[2],home=s.fleet.flag(a.team);
   s.cd=0;a.hp=800;a.p.copy(at(home,22,15,20));
   s.taskAI(a);assert.equal(a.target,home.ports[DOCK]);
   for(let n=0;n<185;n++){
      s.step(dt,{}, {1:{},2:{},4:{}});
      if(n===75)assert.equal(a.repairs,0)
   }
   assert.ok(a.repairs===1&&a.supplyCD&&a.hp>800&&a.target.team!==a.team)
});
test('computer can call a salvo on an escort but leaves the human team cooldown alone',()=>{
   const s=new Armada({},518);
   for(const a of s.actors.slice(1,3)){
      const b=s.objective(a);
      a.p.copy(b.p);a.p.z-=70;a.yaw=0;
      s.lock(a,b,false);a.bot.assign=9;
      const c=s.brain(a,dt);
      assert.equal(!!c.salvo,a.team!==s.player.team);
      if(c.salvo){s.updateActor(a,c,dt);assert.ok(s.fleet.flag(a.team).salvo>0)}
   }
});
test('CPU training exhibitions can awaken, while solo training opponents still hold fire on awakening',()=>{
   for(const watch of ['training',undefined]){
      const s=new Battle({mode:3,slot:0,enemy:3,watch,diff:2},245);
      s.dummy=2;s.cover=[];s.cd=0;
      const b=s.actors[1];
      b.p.copy(s.player.p);b.p.z+=26;
      s.step(dt);
      assert.equal(s.drain().some(e=>e.type==='awaken'&&e.a===b),!!watch);
      assert.equal(b.awake>0,!!watch)
   }
});
test('dragon pilots tap boost once, hold a 3D chase and circle during protected recovery',()=>{
   const {s,a,b,step}=setup(WATARU,125);
   b.p.y=27;a.bot.skill=10;
   const before=a.energy;
   let taps=0;
   for(let i=0;i<36;i++)taps+=step().filter(e=>e.type==='dash'&&e.a===a).length;
   assert.equal(taps,1);
   assert.ok(a.sprinting&&a.sprint<1&&a.energy<before&&a.p.y>2&&a.closing);
   b.inv=1;s.t=a.bot.think;
   for(let i=0;i<2;i++){
      const c=s.brain(a,dt);
      assert.ok(Math.abs(c.x)>.5&&!c.fire&&!c.melee&&!c.ult)
   }
});
test('dragon uses real form-specific skills in response to range, motion and damage',()=>{
   for(const [d,awake,prepare,action] of [
      [32,0,()=>{},3], [38,0,(a,b)=>b.strafe=1,7], [78,0,()=>{},2], [118,0,()=>{},6],
      [48,0,a=>a.hp=1300,5], [46,12,()=>{},3], [21,12,()=>{},2], [12,12,(a,b)=>b.guard=true,6],
      [12,12,(a,b)=>{b.yaw=Math.PI;b.act={kind:'slash',target:a,t:0,len:.5}},5]
   ]){
      const {s,a,b}=setup(WATARU,d);
      a.awake=awake;prepare(a,b);
      const c=s.brain(a,dt);
      s.updateActor(a,c,dt);
      assert.equal(a.act?.dragon,action,JSON.stringify({d,awake,c}));
      assert.equal(!!(c.fire&&c.assist),action===7);
      if(action===3)assert.ok(a.ex&&a.energy<a.st.boost)
   }
});
test('dragon gets an opening before lifting and chains a confirmed slash into the next weapon',()=>{
   const {s,a,b}=setup(WATARU,33);
   a.awake=12;
   let c=s.brain(a,dt);
   assert.ok(c.fire&&!c.ex);
   registerHit(a,b,'bolt',s.t,true);s.t=a.bot.think;
   c=s.brain(a,dt);assert.ok(c.ex);
   a.ex=4;a.bot.skill=0;
   a.p.z=b.p.z-10;s.t=a.bot.think;
   a.act={kind:'slash',connected:true,target:b,step:0,t:.25,len:.5};
   registerHit(a,b,'slash',s.t,true);
   c=s.brain(a,dt);assert.ok(c.sub&&!c.dash);
   s.updateActor(a,c,dt);assert.equal(a.act.dragon,2)
});
test('dragon pilots keep their weapons against both warships and boss parts',()=>{
   for(const s of [new Armada({watch:'fleet',slot:WATARU},518),new Raid({watch:'raid',slot:WATARU},518)]){
      const a=s.actors[0];
      if(s.armada){
         assert.ok(!a.target.port);
         s.lock(a,s.objective(a),false)
      }
      const b=a.target;
      assert.ok(b.port);
      s.t=3;s.cd=0;s.rand=()=>.35;
      a.bot.assign=10;a.yaw=0;a.p.copy(b.p);a.p.z-=38;
      a.sub=3;a.headGun=3;
      const volley=s.brain(a,dt);
      assert.ok(volley.assist&&volley.fire);
      a.awake=12;a.p.z-=7;s.t=a.bot.think;
      const lift=s.brain(a,dt);
      assert.ok(lift.ex&&!lift.assist&&!lift.dash);
      a.ex=2;s.t=a.bot.think;
      assert.ok(!s.brain(a,dt).ex)
   }
});
test('autonomous raids actually start varied attacks in both dragon forms on both bosses',()=>{
   for(const boss of [0,1]){
      const s=new Raid({watch:'raid',slot:WATARU,ally:2,blue:2,diff:1,boss},518+boss);
      const a=s.actors[0],base=new Set(),awake=new Set();
      // No forced cooldowns, action injection or staged ranges. Count
      // executed moves, not decisions that the input layer may reject.
      for(let i=0;i<65/dt&&!s.result;i++){
         s.step(dt);s.drain();
         if(a.act?.dragon>=2)(a.awake?awake:base).add(a.act.dragon);
         if(base.size>=5&&awake.size>=4)break
      }
      assert.ok(base.size>=5&&base.has(7),'missing normal tools: '+[...base]);
      assert.ok(awake.size>=4,'missing sword tools: '+[...awake]);
      assert.ok(!awake.has(7))
   }
});
