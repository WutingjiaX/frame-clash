import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {units} from '../src/common.js';
import {bakedSlots} from '../src/strike.js';

const dt=1/120,hold={melee:true};
function spar(slot,enemy=1,reverse=false){
   const s=new Battle({slot:reverse?enemy:slot,enemy:reverse?slot:enemy,mode:0,online:true},245);
   const [p,q]=s.actors;
   s.cd=0;s.cover=[];p.p.z=0;q.p.z=7;
   const [a,b]=reverse?[q,p]:[p,q];
   const step=(attack=hold,defense={})=>{
      s.step(dt,{},{[a.key]:attack,[b.key]:defense});
      return s.drain()
   };
   return {a,b,s,step}
}
for(const [id,st] of units.entries()){
   test(st.name+' / zero boost and overheat never disable melee or buy a free long lunge',()=>{
      for(const gap of [7,st.reach]){
         const {a,b,step}=spar(id);b.p.z=gap;
         a.energy=0;a.hot=a.regenWait=6;
         let hit=false;
         for(let i=0;i<480;i++){
            step();assert.equal(a.act?.kind,'slash');assert.equal(a.energy,0);
            if(b.hp<b.max)hit=true;
            if(gap===st.reach){
               assert.equal(a.act.catch,false);
               assert.equal(a.p.z,0)
            }
         }
         assert.equal(hit,gap===7);assert.ok(a.attackNum>=st.melee.length*2)
      }
   });
   test(st.name+' / hold through empty arena and fall under gravity, then retarget',()=>{
      const s=new Battle({mode:3,slot:id,enemy:0,drill:0,meleeDrill:id},245);
      s.cd=0;s.cover=[];
      const [a,b]=s.actors;b.dead=true;b.hp=0;
      a.p.y=a.alt=15;a.airborne=true;
      for(let i=0;i<270;i++){
         s.step(dt,hold);s.drain();
         assert.equal(a.target,null);assert.equal(a.act?.kind,'slash')
      }
      assert.equal(a.p.y,0);assert.ok(a.attackNum>st.melee.length);
      s.respawn(b);
      for(let i=0;i<205;i++){s.step(dt,hold);s.drain()}
      assert.equal(a.target,b);assert.ok(b.hp<b.max)
   });
   test(st.name+' / release on any hitstop never queues the next strike',()=>{
      for(let stage=0;stage<st.melee.length;stage++){
         const {a,step}=spar(id);
         let contact;
         for(let i=1;i<200&&!contact;i++){
            contact=step().find(e=>e.type==='damage'&&e.stage===stage);
            if(contact){
               assert.ok(a.hitStop>0&&a.hitStop===contact.pause);
               assert.ok(!contact.guard&&contact.power>.9);
               if(!stage)assert.ok(i>=13&&i<=18)
            }
         }
         assert.ok(contact);
         for(let i=0;i<125;i++)step({});
         assert.equal(a.attackNum,stage+1);assert.equal(a.act,null);assert.equal(a.recovery,0)
      }
   });
   test(st.name+' / explicit late tap starts exactly one more swing after a finisher',()=>{
      const {a,step}=spar(id);
      let tap=false;
      for(let i=0;i<360;i++){
         if(!tap&&a.act?.heavy&&a.act.t/a.act.len>=.68){
            step({meleeTap:true});tap=true
         }else step(a.act?.heavy||tap?{}:hold)
      }
      assert.ok(tap);assert.equal(a.attackNum,st.melee.length+1);assert.equal(a.act,null)
   });
   test(st.name+' / after a clean opener, mashing K loses to a timely follow-up on either seat',()=>{
      for(const peer of units.keys())for(const reverse of [false,true]){
         const {a,b,step}=spar(id,peer,reverse);
         let hits=0;
         for(let i=0;i<200&&!b.down;i++){
            const events=step(hold,hits?hold:{});
            hits+=events.filter(e=>e.type==='damage'&&e.a===a).length
         }
         const name=st.name+' vs '+units[peer].name+' seat '+a.key;
         assert.equal(hits,st.melee.length,name);assert.equal(a.hp,a.max,name);assert.ok(b.down,name)
      }
   });
   test(st.name+' / a guard held during hitstop or an emergency escape breaks the string',()=>{
      for(const block of [false,true]){
         const {a,b,step}=spar(id);
         let hits=0,defense=false,pressed=false;
         for(let i=0;i<215;i++){
            const cmd=!hits?{}:block?{block:true}:{dash:!pressed,z:-1};
            if(cmd.dash)pressed=true;
            for(const e of step(hold,cmd)){
               if(e.type==='damage'&&e.a===a&&!e.guard)hits++;
               if(e.type==='parry'||e.type==='damage'&&e.guard||e.type==='dash'&&e.emergency)defense=true
            }
         }
         assert.ok(defense);assert.equal(hits,1);assert.ok(!b.down)
      }
   })
}
test('Hi-ν / contact timing at seven metres, progressively heavier stops, no empty frame at restart',()=>{
   const {a,step}=spar(3),hits=[];
   let restart;
   for(let i=1;i<=210;i++){
      for(const e of step())if(e.type==='damage')hits.push([i,Math.round(e.pause*120)]);
      assert.equal(a.act?.kind,'slash');
      if(a.attackNum===4){restart=i;break}
   }
   assert.deepEqual(hits,[[16,7],[69,8],[131,13]]);
   assert.equal(restart,181);assert.equal(a.act.step,0)
});

// These checks exercise each baked stock rig, including its mirrored sweep.
for(const id of bakedSlots){
 const st=units[id];
 test(st.name+' / both sweeps, thrust, dive and precision counter hit exactly once',()=>{
    for(const [style,cmd] of [['flank',{x:1}],['flank',{x:-1}],['stab',{z:1}],['dive',{down:true}],['counter',{}]]){
       const {a,b,step}=spar(id);
       if(style==='dive'){a.p.y=10;a.airborne=true}
       if(style==='counter')a.riposte=.6;
       const events=step({...cmd,meleeTap:true});
       assert.equal(a.act.style,style);assert.equal(a.riposte,0);
       for(let i=0;i<85;i++)events.push(...step({}));
       assert.equal(events.filter(e=>e.type==='damage').length,1,style);
       assert.ok(b.hp<b.max);
       if(style==='dive')assert.ok(events.some(e=>e.type==='plunge'))
    }
 });
 test(st.name+' / launch buffers a single powered follow-up and still permits defender tech',()=>{
    for(const reverse of [false,true])for(const escape of [false,true]){
       const {a,b,step}=spar(id,0,reverse);
       let sent=false,peak=0;const events=[];
       for(let i=0;i<96;i++){
          const tap=!sent&&a.pursueTime>0;
          sent||=tap;
          const now=step(!i?{z:-1,meleeTap:true}:tap?{dash:true}:{},tap&&escape?{dash:true,x:1}:{});
          events.push(...now);
          if(a.act?.pursuit)peak=Math.max(peak,a.p.y);
          if(now.some(e=>e.type==='pursue'))assert.equal(a.sprint,.8)
       }
       assert.equal(events.filter(e=>e.type==='pursue').length,1);
       assert.equal(events.filter(e=>e.type==='damage').length,escape?1:2);
       if(escape)assert.ok(events.some(e=>e.tech&&e.a===b));
       else assert.ok(peak>3)
    }
 });
 test(st.name+' / mutual lock rush crosses once and pilots keep their turn limit',()=>{
    const {a,b,step}=spar(id,0);b.p.z=33;
    const events=[];let pass=false;
    for(let i=0;i<70;i++){
       const input={dash:i===0,dashHeld:true,z:1},yaw=a.yaw;
       events.push(...step(input,input));
       assert.ok(Math.abs(Math.sin(a.yaw-yaw))<=a.st.turn*dt+.00001);
       if(a.p.z>b.p.z&&a.crossCam)pass=true
    }
    assert.ok(pass);assert.equal(events.filter(e=>e.type==='cross').length,1)
 })
}

test('clash re-press spends sprint once, mutual re-press rebinds, neutral dash withdraws',()=>{
   for(const mode of ['attack','both','escape','empty']){
      const {a,b,step}=spar(0,0);
      const events=[];let sent=false;
      for(let i=0;i<56;i++){
         const tap=!sent&&a.bindTime>0;sent||=tap;
         if(mode==='empty')a.sprint=0;
         const cmd={meleeTap:true};
         events.push(...step(!i?cmd:tap?mode==='escape'?{dash:true}:cmd:{},!i||tap&&mode==='both'?cmd:{}))
      }
      assert.equal(events.filter(e=>e.type==='clash').length,mode==='both'?2:1);
      if(mode==='escape')assert.ok(events.some(e=>e.retreat));
      if(mode==='attack'){assert.ok(b.hp<b.max&&a.sprint<.96);assert.equal(a.act.queued,0)}
      else assert.equal(b.hp,b.max)
   }
});
test('single diagonal crossing requires a real pass and does not replace a guided approach',()=>{
   for(const [x,gap,want] of [[1,10,1],[-1,10,1],[1,36,0],[0,10,0]]){
      const {a,b,step}=spar(3,0);b.p.z=gap;
      const events=[];
      for(let i=0;i<60;i++)events.push(...step({x,z:1,dash:i===0,dashHeld:true}));
      assert.equal(events.filter(e=>e.type==='cross').length,want);
      if(!x)assert.ok(a.p.z<b.p.z)
   }
});

test('Sword Impulse / two returning blades, five cuts, distinct combo weapons and clean recoveries',()=>{
   const slot=units.findIndex(u=>u.sword),u=units[slot];
   for(const [input,d,move,count] of [
      [{fire:true},36,0,1],[hold,26,1,5],[{sub:true},50,2,2],[{ex:true},40,3,2],
      [{ult:true},42,4,3],[{rail:true},7,5,1],[{vulcan:true},33,'MMI-GAU25A 20mm胸部近防机关炮',1],
      [{assist:true,fire:true},6,'M71-AAK 折叠式反装甲短刀',2]
   ]){
      const {s,a,b,step}=spar(slot);
      b.p.z=d;a.gauge=100;
      let n=0;
      for(let i=0;i<295;i++){
         const events=step(!i||input.melee&&n<count?input:{});
         n+=events.filter(e=>e.type==='damage'&&e.a===a).length;
         if(!i&&input.sub)assert.equal(s.drones.length,2)
      }
      const name=u.moves[move]??move;
      assert.equal(n,count,name);
      assert.deepEqual(Object.keys(a.weaponDamage),[name]);
      assert.ok(a.weaponDamage[name]>0);
      assert.equal(s.drones.length,0);
      if(input.assist)assert.equal(a.mag,u.mag)
   }
});
test('Sword Impulse / SEED changes pursuit and pressure, armour is conditional',()=>{
   const slot=units.findIndex(u=>u.sword);
   for(const awake of [false,true]){
      const {a,b,step}=spar(slot);
      a.resolve=100;b.p.z=35;
      step({awaken:awake,melee:true});
      assert.equal(a.act.catch,awake);
      for(let i=0;i<75;i++)step({});
      assert.equal(b.hp<b.max,awake)
   }
   const damage=running=>{
      const {s,a,b}=spar(slot);
      a.sprinting=running;s.damage(b,a,200,'bolt',a.p.clone(),false);
      return a.received
   };
   assert.equal(damage(true),Math.round(damage(false)*.88));
});

test('Impulse / reach, two real contacts, manual K continuation and guard response',()=>{
   const slot=units.findIndex(u=>u.sword);
   for(const knife of [false,true]){
      const range=knife?10:40,input=knife?{assist:true,fire:true}:{ex:true};
      for(const mode of ['edge','miss','hold','K','block','parry','escape']){
         const {a,b,step}=spar(slot);
         b.p.z=range+(mode==='miss'?2:0);
         const contacts=[],events=[];
         for(let i=0;i<155;i++){
            const attack=i===0||mode==='hold'&&knife&&i<90?input:mode==='K'&&i===44?{meleeTap:true}:{};
            const defense=mode==='block'?{block:true}:mode==='parry'?{block:i>=19}:
               mode==='escape'&&contacts.length===1?{x:1,dash:true}:{};
            for(const e of step(attack,defense)){
               events.push(e.type);
               if(e.type==='damage'&&e.a===a)contacts.push({i,stage:e.stage,amount:e.amount,launch:b.launch,
                  heat:b.heat,energy:b.energy,guard:e.guard,special:e.knife||e.assault})
            }
         }
         if(mode==='miss'||mode==='parry'){
            assert.equal(contacts.length,0);
            assert.equal(events.includes('parry'),mode==='parry')
         }else if(mode==='block'||mode==='escape'){
            assert.equal(contacts.length,1,mode);
            if(mode==='block'){
               assert.ok(contacts[0].guard);
               if(knife)assert.ok(contacts[0].energy<=b.st.boost-42)
            }
         }else{
            assert.deepEqual(contacts.map(c=>c.stage),mode==='K'?[0,1,0]:[0,1],mode);
            assert.ok(contacts[1].i-contacts[0].i>20);
            assert.ok(contacts[0].special&&contacts[1].special);
            if(knife)assert.ok(contacts[1].heat>=b.st.stability*.5+contacts[0].heat);
            else assert.ok(contacts[1].launch>0);
            if(mode==='K')assert.ok(!contacts[2].special);
            assert.equal(a.mag,a.st.mag)
         }
      }
   }
});

const impulse=units.findIndex(u=>u.sword);
test('SEED / alternating edges complete five independent contacts from the boosted reach',()=>{
   const {a,b,step}=spar(impulse);
   a.resolve=100;b.p.z=35;
   const cuts=[];
   for(let i=0;i<275;i++){
      for(const e of step({awaken:i===0,melee:true}))if(e.type==='damage')cuts.push(e.form)
   }
   assert.deepEqual(cuts,['reap','reverse','vault','return','breaker']);
   assert.ok(b.down);assert.equal(a.highCombo,5)
});
test('SEED / only the awakened sweep can be linked into K before knockdown',()=>{
   for(const awake of [false,true]){
      const {a,b,step}=spar(impulse);a.resolve=100;
      let next=0;
      const hits=[];
      for(let i=0;i<135;i++){
         const input=i===0?{awaken:awake,rail:true}:{meleeTap:i===next};
         for(const e of step(input))if(e.type==='damage'){
            hits.push(e.form);next=i+2;
            if(hits.length===1)assert.equal(!!b.down,!awake);
            else next=0
         }
      }
      assert.deepEqual(hits,awake?['wheel','reap']:[undefined])
   }
});
test('Impulse / period + J and plain J survive a one-tick tap during a K freeze',()=>{
   for(const knife of [false,true])for(const awake of [false,true]){
      const {a,step}=spar(impulse);a.resolve=100;
      const strikes=[];
      let go=false;
      for(let i=0;i<180;i++){
         const input=!i?{awaken:awake,meleeTap:true}:go?{assist:knife,fire:true,fireTap:true}:{};
         go=false;
         for(const e of step(input))if(e.type==='damage'){
            strikes.push(e.knife?'knife':e.kind);
            if(strikes.length===1){assert.ok(a.hitStop>0);go=true}
         }
      }
      assert.deepEqual(strikes,knife?['slash','knife','knife']:['slash','bolt']);
      assert.equal(a.mag,knife?6:5)
   }
});
test('Impulse / chain U I K L O uses real contacts and a lethal-only split',()=>{
   for(const hp of [2500,4300]){
      const {a,b,step}=spar(impulse,0);a.gauge=a.resolve=100;b.p.z=28;b.hp=hp;
      const cuts=[],kills=[];
      for(let i=0;i<580;i++){
         for(const e of step({awaken:i===25,sub:i===110,ex:i===148,meleeTap:i===225,rail:i===273,ult:i===322})){
            if(e.type==='damage')cuts.push(e.form||e.kind);
            if(e.type==='kill')kills.push(e.cleaved)
         }
      }
      assert.deepEqual(cuts,['wheel','lance','wheel','lever','reap','wheel','cross','rise','cleave']);
      assert.equal(a.highCombo,9);
      assert.deepEqual(kills,hp===2500?[true]:[]);
      assert.equal(!!b.down,hp>2500)
   }
});
test('Impulse / overhead finisher commits late in either form, escape still beats it',()=>{
   for(const awake of [false,true])for(const escaped of [false,true]){
      const {a,b,step}=spar(impulse);b.p.z=42;a.gauge=a.resolve=100;
      let hits=0,windup=0;
      for(let i=0;i<290;i++){
         if(a.act?.form==='cleave'&&!a.act.connected&&++windup===20&&escaped)b.p.x+=28;
         for(const e of step({awaken:!i&&awake,ult:!i}))if(e.type==='damage'){
            if(++hits===3){
               assert.ok(windup>=81);assert.equal(e.form,'cleave');assert.ok(e.finish&&e.pause>.14);
               assert.ok(b.down)
            }
         }
      }
      assert.equal(hits,escaped?2:3)
   }
});
