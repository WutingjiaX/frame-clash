import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle} from '../src/battle.js';
import {impulseReach,units} from '../src/common.js';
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
   test(st.name+(st.sword?' / confirmed cuts beat a late guard or retreat':' / a guard held during hitstop or an emergency escape breaks the string'),()=>{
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
         assert.equal(defense,!st.sword);assert.equal(hits,st.sword?5:1);assert.equal(!!b.down,!!st.sword)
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
 test(st.name+' / launch buffers one powered follow-up, only Impulse seals the tech window',()=>{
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
       const tech=escape&&!st.sword;
       assert.equal(events.filter(e=>e.type==='damage').length,tech?1:2);
       assert.equal(events.some(e=>e.tech&&e.a===b),tech);
       if(!tech)assert.ok(peak>3)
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
      [{assist:true,fire:true},6,'M71-AAK 折叠式反装甲短刀',4]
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
   const damage=(running,awake)=>{
      const {s,a,b,step}=spar(slot);
      a.resolve=100;step({awaken:awake});
      a.sprinting=running;s.damage(b,a,200,'bolt',a.p.clone(),false);
      return a.received
   };
   // Both reductions apply before the final rounding of the 142 HP hit.
   assert.equal(damage(false,false),142);
   assert.equal(damage(true,false),125);
   assert.equal(damage(false,true),78);
   assert.equal(damage(true,true),69);
});

test('Impulse / real short blade and thrust contacts, range limits, K continuation and early guard',()=>{
   const slot=units.findIndex(u=>u.sword);
   for(const knife of [false,true]){
      const range=knife?20:60,input=knife?{assist:true,fire:true}:{ex:true};
      for(const mode of ['edge','miss','hold','K','block','parry','sidestep','escape']){
         const {a,b,step}=spar(slot);
         b.p.z=range+(mode==='miss'?2:0);
         const contacts=[],events=[];
         for(let i=0;i<225;i++){
            const attack=i===0||mode==='hold'&&knife&&i<90?input:mode==='K'&&i===44?{meleeTap:true}:{};
            const defense=mode==='block'?{block:true}:mode==='parry'?{block:i>=(knife?19:35)}:
               mode==='sidestep'?{x:1,dash:i===10}:mode==='escape'&&contacts.length===1?{x:1,dash:true}:{};
            for(const e of step(attack,defense)){
               events.push(e.type);
               if(e.type==='damage'&&e.a===a)contacts.push({i,stage:e.stage,amount:e.amount,launch:b.launch,
                  heat:b.heat,energy:b.energy,guard:e.guard,special:e.knife||e.assault})
            }
         }
         if(mode==='miss'||mode==='parry'||mode==='sidestep'){
            assert.equal(contacts.length,0);
            assert.equal(events.includes('parry'),mode==='parry')
         }else if(mode==='block'){
            assert.equal(contacts.length,1,mode);
            assert.ok(contacts[0].guard);
            if(knife)assert.ok(contacts[0].energy<=b.st.boost-42)
         }else{
            const stages=knife?[0,1,2,3]:[0,1];
            assert.deepEqual(contacts.map(c=>c.stage),mode==='K'?[...stages,0]:stages,mode);
            assert.ok(contacts.slice(0,stages.length).every((c,i)=>c.special&&!c.guard&&(!i||c.i-contacts[i-1].i>20)));
            if(knife)assert.ok(contacts[1].heat>=b.st.stability*.5+contacts[0].heat);
            else assert.ok(contacts[1].launch>0);
            if(mode==='K')assert.ok(!contacts.at(-1).special);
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
test('Impulse L / both edges sweep the full circle, including late and rear contacts, once per target',()=>{
   for(const awaken of [false,true]){
      for(let angle=0;angle<360;angle+=15){
         const {a,b,step}=spar(impulse);
         const rad=angle*Math.PI/180;
         a.resolve=100;b.p.set(10.5*Math.sin(rad),0,10.5*Math.cos(rad));
         let hits=0;
         for(let n=0;n<120;n++){
            hits+=step(n?{}:{rail:true,awaken}).filter(e=>e.type==='damage'&&e.b===b).length
         }
         assert.equal(hits,1,'angle '+angle+' SEED '+awaken)
      }
      const {a,b,s}=spar(impulse);
      a.resolve=100;b.p.z=9;
      const ring=[b,s.spawn(0,1,-9,0,true),s.spawn(0,1,9,0,true),s.spawn(0,1,0,-9,true)];
      const friend=s.spawn(0,0,6,6,true);
      const hits=[];
      for(let n=0;n<125;n++){
         s.step(dt,{},Object.fromEntries(s.actors.map(q=>[q.key,n||q!==a?{}:{rail:true,awaken}])));
         for(const e of s.drain())if(e.type==='damage')hits.push(e.b)
      }
      for(const q of ring)assert.equal(hits.filter(v=>v===q).length,1);
      assert.equal(hits.length,4);
      assert.equal(friend.hp,friend.max)
   }
});
test('Impulse L / the forward step closes a gap, never hits by distance alone or through cover',()=>{
   for(const awaken of [false,true]){
      for(const [x,y,z,mode,expected] of [
         [0,0,impulseReach.spin,'front',1],[0,4,15,'high',1],
         [0,0,impulseReach.spin+.5,'outside',0],[15,0,0,'side',0],
         [0,0,10,'wall',0],[0,0,15,'retreat',0],[0,0,8,'invulnerable',0]
      ]){
         const {a,b,s,step}=spar(impulse);
         a.resolve=100;b.p.set(x,y,z);b.airborne=y>0;
         if(mode==='wall')s.cover=[{alive:true,left:-7,right:7,near:4.5,far:5.5,h:24}];
         if(mode==='invulnerable')b.inv=2;
         let hits=0;
         for(let i=0;i<120;i++){
            const events=step(i?{}:{awaken,rail:true},i===1&&mode==='retreat'?{dash:true,z:-1}:{});
            for(const e of events)if(e.type==='damage'&&e.b===b){
               hits++;assert.ok(a.p.z>2,'the attacker has to actually step in')
            }
         }
         assert.equal(hits,expected,mode+' SEED '+awaken);
         if(mode==='outside'||mode==='side')assert.ok(a.p.length()<.01)
      }
   }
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
      assert.deepEqual(strikes,knife?['slash','knife','knife','knife','knife']:['slash','bolt']);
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
test('Impulse / frontal O damage per strike in normal and Red SEED forms',()=>{
   for(const [awaken,expected] of [[false,[219,263,687]],[true,[284,342,893]]]){
      const {a,b,step}=spar(impulse,0);
      a.gauge=a.resolve=100;b.p.z=42;
      const amounts=[];
      for(let i=0;i<360;i++){
         for(const e of step(i?{}:{awaken,ult:true}))if(e.type==='damage'&&e.over)amounts.push(e.amount)
      }
      assert.deepEqual(amounts,expected);
      assert.equal(b.max-b.hp,expected.reduce((sum,n)=>sum+n,0))
   }
});
test('Impulse / one O tap closes on a moving lock before spending any strike frames',()=>{
   for(const awake of [false,true])for(const reverse of [false,true]){
      for(const [distance,height,yaw,move] of [
         [41,0,.2,{x:1,dashHeld:true}],[84,0,Math.PI,{x:1}],
         [92,43,0,{x:-1}],[80,-41,0,{up:true,x:1}],[0,50,0,{}],[105,0,0,{z:-1}]
      ]){
         const {a,b,step}=spar(impulse,0,reverse);
         a.p.set(0,Math.max(-height,0),-distance/2);a.yaw=yaw;
         b.p.set(0,Math.max(height,0),distance/2);b.yaw=Math.PI;
         a.gauge=a.resolve=100;
         let casts=0,chasing=0,hits=0;
         for(let i=0;i<420&&!b.down;i++){
            const prev=a.p.clone();
            const events=step({ult:!i,awaken:!i&&awake},move);
            if(a.act?.chaseLeft){
               chasing++;
               assert.equal(a.act.t,0);assert.equal(a.act.target,b);
               assert.ok(a.p.distanceTo(prev)<2);
               assert.ok(!events.some(e=>e.type==='swing'||e.type==='damage'))
            }
            for(const e of events)if(e.a===a){
               if(e.type==='ult')casts++;
               if(e.type==='damage'){
                  assert.ok(e.over&&e.b===b);
                  if(!hits)assert.ok(a.p.distanceTo(b.p)<9);
                  hits++
               }
            }
         }
         assert.equal(casts,1);assert.ok(chasing>0);
         assert.equal(hits,3);assert.ok(b.down)
      }
   }
});
test('Impulse / cover and failed sensors keep the gauge, a lost lock cannot redirect the rush',()=>{
   for(const reason of ['遮挡','超距']){
      const {a,b,s,step}=spar(impulse);a.gauge=100;
      a.p.z=-52;b.p.z=52;
      if(reason==='遮挡')s.cover=[{alive:true,left:-5,right:5,near:-2,far:2,h:20}];
      else a.wear[0]=1000;
      const events=step({ult:true});
      assert.ok(events.some(e=>e.type==='arrayInfo'&&e.name.endsWith(reason)));
      assert.equal(a.gauge,100);assert.ok(!a.act)
   }
   const {a,b,s,step}=spar(impulse);
   const spare=s.spawn(0,1,30,0,true);
   a.gauge=100;b.p.z=84;step({ult:true});
   assert.ok(a.act.chaseLeft);
   b.dead=true;b.hp=0;a.target=spare;
   step({});
   assert.ok(!a.act);assert.equal(spare.hp,spare.max)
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
test('Impulse / 60 m diagonal launcher keeps the target through the knife and either finisher',()=>{
   for(const awake of [false,true])for(const reverse of [false,true]){
      for(const route of ['IINNNNKKKKK','IINNNNOOO','IIOOO'])for(const defend of [{fire:true,z:-1},{fire:true,dash:true,x:1,z:-1},{block:true}]){
         const {a,b,step}=spar(impulse,1,reverse);
         a.p.setScalar(0);a.yaw=.34;b.p.set(0,19.8,Math.sqrt(60**2-19.8**2));b.yaw=Math.PI;
         a.gauge=a.resolve=100;
         let cmd={ex:true,awaken:awake},hits='';
         for(let i=0;i<560&&!b.down;i++){
            const events=step(cmd,hits?defend:{});
            cmd=cmd.melee?hold:{};
            for(const e of events)if(e.type==='damage'&&e.a===a){
               assert.ok(!e.guard);
               hits+=e.assault?'I':e.knife?'N':e.over?'O':'K';
               const next=route[hits.length];
               if(next==='N'&&!e.knife)cmd={assist:true,fire:true};
               if(next==='O'&&!e.over)cmd={ult:true};
               if(next==='K')cmd=hold
            }
            if(hits&&!b.down)assert.ok(b.stun||b.hitStop,'escape gap after '+hits)
         }
         assert.equal(hits,route);assert.ok(b.down);assert.equal(b.impulseHold,0);
         assert.equal(b.shots,0);assert.equal(a.hp,a.max)
      }
   }
});
test('Impulse / lost contact stops the knife and dropping the combo releases the defender',()=>{
   for(const separate of [false,true]){
      const {a,b,step}=spar(impulse,0);b.p.z=20;
      let hits=0;
      for(let i=0;i<285;i++){
         for(const e of step(i?{}:{fire:true,assist:true},hits?{fire:true}:{}))if(e.type==='damage'&&e.a===a){
            hits++;
            if(separate)b.p.z+=24
         }
         if(b.shots)break
      }
      assert.equal(hits,separate?1:4);
      assert.ok(b.shots>0);assert.equal(b.impulseHold,0)
   }
});
test('Impulse / a pre-existing SEED armour window still resists the knife',()=>{
   const {a,b,step}=spar(impulse,impulse);
   b.awake=5;
   for(let i=0;i<80;i++){
      step(i?{}:{fire:true,assist:true});
      assert.ok(!b.impulseHold&&!b.stun)
   }
   assert.ok(b.hp<b.max)
});
