import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Battle,centerOf} from '../src/battle.js';
import {SI,V} from '../src/common.js';
import {FlightTape,readFrame,maxFrame} from '../src/flightTape.js';
import {deflectShell,awakenings} from '../src/awakening.js';

function duel(slot,enemy=1,training=false){
 const s=new Battle({mode:training?3:0,slot,enemy},94),a=s.player,b=a.target;
 s.cd=0;s.brain=()=>({});a.p.set(0,0,-10);b.p.set(0,0,22);
 const tick=(n,cmd={})=>{for(let i=0;i<n;i++)s.step(1/120,cmd);return s.drain()};
 return {s,a,b,tick}
}
for(const [slot,skill] of awakenings.entries()){
 if(!skill)continue;
 const [name]=skill;
 test(name+' / independent meter, activation, duration, no stacking, reset',()=>{
    const {s,a,tick}=duel(slot);
    tick(1,{awaken:true});assert.equal(a.awake,0);
    a.resolve=100;a.gauge=50;a.stun=.1;tick(1,{awaken:true});assert.equal(a.resolve,100);
    tick(15);const ev=tick(3,{awaken:true});
    assert.equal(ev.filter(e=>e.type==='awaken').length,1);
    if(a.st.dragon){
       assert.equal(a.awake,12);assert.ok(a.gauge>50);assert.equal(a.resolve,0);
       tick(1800);assert.equal(a.awake,12);
       s.respawn(a);assert.equal(a.awake,12);assert.equal(a.resolve,0);return
    }
    const duration=a.st.zeta?15:a.st.unicorn?25:12;assert.ok(a.awake<duration&&a.awake>duration-.03&&a.gauge>50);assert.equal(a.resolve,0);
    tick(duration*120-2);assert.equal(a.awake,0);assert.equal(a.fatigue,slot===5?3:0);
    s.respawn(a);assert.equal(a.fatigue,0);assert.equal(a.resolve,20)
 })
}
test('earning resolve respects actual damage, immunity and precision windows',()=>{
 const {s,a,b,tick}=duel(3);b.isPlayer=true;
 s.damage(a,b,100,'bolt',centerOf(b));assert.ok(b.resolve>a.resolve&&a.resolve>20);
 const charge=a.resolve;b.inv=.1;s.damage(a,b,100,'bolt',centerOf(b));assert.equal(a.resolve,charge);
 tick(1,{x:1,dash:true});s.evade(a,b);s.evade(a,b);assert.equal(a.resolve,charge+16)
});
test('boost, regeneration, weapon cadence and fatigue are real simulation changes',()=>{
 for(const i of [0,2,4,5]){
    const yes=duel(i),no=duel(i);
    for(const d of [yes,no]){
       d.b.p.z=75; // Stay outside the automatic braking distance.
       d.a.energy=40;d.a.regenWait=1;d.a.resolve=d===yes?100:0;
       d.a.sub=d.a.ex=d.a.cd=2;
       d.tick(1,{awaken:true});d.tick(60,{dashHeld:true,z:1})
    }
    if(i===0)assert.ok(yes.a.cd<no.a.cd&&yes.a.sub<no.a.sub);
    if(i===2)assert.ok(yes.a.sprint>no.a.sprint&&yes.a.speed>no.a.speed);
    if(i===4)assert.ok(yes.a.energy>=no.a.energy+11);
    if(i===5)assert.ok(yes.a.ex<no.a.ex-.45)
 }
});
test('weapon multipliers only apply to selected weapons and heavy armour',()=>{
 function amount(i,kind,active,defending=false){
    const {s,a,b,tick}=duel(i,1);a.resolve=100;tick(1,{awaken:active&&!defending});
    if(defending&&active)b.awake=12;
    s.damage(a,b,200,kind,centerOf(b));return b.received
 }
 for(const [slot,kind] of [[1,'rail'],[2,'slash'],[4,'bolt'],[6,'singularity']]){
    assert.ok(amount(slot,kind,true)>amount(slot,kind,false));
    assert.equal(amount(slot,'node',true),amount(slot,'node',false))
 }
 assert.ok(amount(0,'bolt',true,true)<amount(0,'bolt',false,true))
});
test('Hi-Nu evades a single predicted shot with real displacement, preserving melee vulnerability',()=>{
 const {s,a,b,tick}=duel(3,1,true);tick(1,{awaken:true});
 const start=a.p.clone();
 s.shots.push({a:b,b:a,p:centerOf(a).add(V(0,0,22)),v:V(0,0,-120),radius:.2,age:0,life:1,dmg:90,type:'bolt'});
 assert.ok(tick(21).some(e=>e.type==='dash'&&e.reflex));
 assert.ok(a.p.distanceTo(start)>4);assert.equal(a.hp,a.max);assert.equal(a.inv,0);
 assert.ok(s.damage(b,a,100,'slash',centerOf(a)));assert.ok(a.hp<a.max)
});
test('Hi-Nu intercepts all axes including guaranteed hits, redirects one triangle and releases it on expiry',()=>{
 const {s,a,b,tick}=duel(3,1,true);tick(1,{awaken:true});a.bank=0;
 const kinds=['ult','xiphias','shell','singularity','dragoon','naval','rocket','node','auxD','rail','missile','calidus'];
 kinds.forEach((kind,i)=>{
    const dir=V();dir.setComponent(i%3,i%2?-1:1);
    assert.equal(s.damage(b,a,900,kind,centerOf(a),true,dir,kind==='ult'),false);
    assert.equal(a.nodes.filter(n=>n.state==='screen').length,3);
    assert.ok(a.prism.dir.dot(dir)<-.999);
    tick(2)
 });
 assert.equal(a.hp,a.max);assert.equal(a.deflects,kinds.length);
 a.awake=.01;tick(3);assert.equal(a.prism,null);
 assert.ok(s.damage(b,a,140,'bolt',centerOf(a)))
});
test('Hi-Nu: only three real fins leave a six-fin attack, screen a shell and finish the same volley',()=>{
 const {s,a,b,tick}=duel(3,1,true);
 tick(1,{awaken:true,sub:true,subHeld:true});tick(120,{subHeld:true});
 assert.ok(a.nodes.every(n=>n.state==='hunt'));
 const n=a.nodes[0],shots=n.volley;
 s.shots.push({a:b,b:a,p:centerOf(a).add(V(0,0,21)),v:V(0,0,-120),radius:.2,age:0,life:1,dmg:300,type:'shell'});
 const ev=tick(23);
 assert.ok(ev.some(e=>e.type==='intercept'&&e.psycho));
 assert.equal(a.nodes.filter(n=>n.state==='hunt').length,3);assert.equal(n.volley,shots);
 assert.equal(a.hp,a.max);assert.equal(a.field,0);
 tick(56);assert.ok(a.nodes.every(n=>n.state==='hunt'));
 const attacks=tick(220).filter(e=>e.type==='beam'&&e.kind==='node');
 assert.ok(attacks.length>=6&&n.volley>shots);assert.ok(b.hp<b.max)
});
test('Hi-Nu can launch a six-fin attack during auto interception and override an older manual shield',()=>{
 const {s,a,b,tick}=duel(3,1,true);
 tick(1,{sub:true,block:true});tick(40);assert.ok(a.field);
 tick(1,{awaken:true});assert.equal(a.field,0);
 s.damage(b,a,100,'rail',centerOf(a),false,V(0,0,1));
 tick(1,{sub:true,subHeld:true});tick(29,{subHeld:true});
 assert.equal(a.nodes.filter(n=>n.state==='screen'&&n.resume).length,3);
 tick(50);assert.ok(a.nodes.every(n=>n.state==='hunt'&&Number.isFinite(n.sync)))
});
test('singularity bends only approaching enemy ordnance and preserves speed',()=>{
 const {s,a,b,tick}=duel(6,1,true);tick(1,{awaken:true});
 for(const [type,owner,z] of [['missile',b,-100],['bolt',b,-100],['shell',a,-100],['shell',b,100]]){
    const r={type,a:owner,p:centerOf(a).add(V(1,0,8)),v:V(0,0,z),track:true};
    deflectShell(r,s.actors,1/120);assert.ok(Math.abs(r.v.length()-100)<1e-5);
    assert.equal(r.v.x>0,type==='missile')
 }
});
test('blade splits only breakable cover, no duplicate per swing',()=>{
 for(const index of [0,1]){
    const {s,a,b,tick}=duel(3,1,true),w=s.cover[index];
    a.p.set(w.x,0,w.near-5);b.p.set(w.x,0,w.far+8);
    const events=tick(160,{melee:true});
    assert.equal(events.filter(e=>e.type==='collapse').length,index?0:1);
    assert.equal(events.filter(e=>e.type==='slice').length,index?0:3);
    assert.equal(w.alive,!!index);assert.equal(b.hp,b.max)
 }
});
test('tape high bit adds Ctrl while retaining the original axes and button mask',()=>{
 const t=new FlightTape(),input={x:-1,z:.5,skip:true,melee:true};
 t.frame(input);t.frame({...input,awaken:true});
 const [n,old,m,now]=t.rows;assert.equal(n+m,2);assert.equal(now-old,2**51);
 assert.ok(Number.isSafeInteger(now)&&now<maxFrame);
 for(const cmd of [{...input,rail:true},{...input,awaken:true,rail:true}]){
   const r=new FlightTape();r.frame(cmd);
   assert.ok(r.rows[1]<maxFrame&&Number.isSafeInteger(r.rows[1]));assert.deepEqual(readFrame(r.rows[1]),cmd)
 }
 assert.deepEqual(readFrame(old),input);assert.deepEqual(readFrame(now),{...input,awaken:true})
});

test('Red SEED reduces damage by 45% and keeps a live swing through gunfire, launchers and guaranteed finishers',()=>{
 for(const [kind,finish,guaranteed] of [['bolt'],['shell'],['slash'],['thrust'],['singularity',true],['ult',true,true]]){
    const strike=awake=>{
       const {s,a,b,tick}=duel(SI,0,true);
       b.p.z=a.p.z+9;
       tick(1,{awaken:awake,melee:true,meleeTap:true});
       const action=a.act,hp=a.hp;
       assert.equal(action?.kind,'slash');
       a.kick.setScalar(0);
       assert.ok(s.damage(b,a,285,kind,centerOf(a),finish,null,guaranteed));
       if(awake){
          assert.equal(a.act,action);
          assert.ok(!a.down&&!a.stun&&!a.broken&&!a.hitStop&&!a.launch&&!a.reaction);
          assert.equal(a.kick.length(),0)
       }
       assert.equal(a.received,hp-a.hp);
       assert.equal(b.dealt,a.received);
       return hp-a.hp
    };
    const amount=strike(true);
    assert.ok(amount>0);
    assert.ok(Math.abs(amount-strike(false)*.55)<=1,kind)
 }
});
test('Red SEED expires on time, allows lethal damage and never protects another frame',()=>{
 const {s,a,b,tick}=duel(SI,0,true);
 tick(1,{awaken:true});assert.equal(a.awake,12);
 tick(1441);assert.equal(a.awake,0);
 s.damage(b,a,200,'slash',centerOf(a),true);assert.ok(a.down);
 const v=duel(SI,1,true);v.tick(1,{awaken:true});
 v.s.damage(v.b,v.a,20000,'bolt',centerOf(v.a));assert.ok(v.a.dead);
 const other=duel(6,0,true);other.tick(1,{awaken:true});
 other.s.damage(other.b,other.a,200,'slash',centerOf(other.a),true);assert.ok(other.a.down)
});
