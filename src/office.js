// State is per pilot. Shots and follow-up effects still use the arena's normal hit checks.
import {V} from './common.js';
export function newDesk(){return {version:1,samples:0,sampleKey:0,skills:[],level:0}}
export function feedback(sim,a,b,kind,slot){
 const d=a.desk;
 if(kind==='bolt')d.version=Math.min(5,d.version+1);
 if(kind==='slash')b.exposed=4;
 if(kind==='pink'&&!a.dead)a.hp=Math.min(a.max,a.hp+100);
 if(kind==='blue')a.energy=Math.min(a.st.boost,a.energy+20);
 if(kind==='facts'){
   if(d.sampleKey===b.key)d.samples=0
 }else{
   if(d.sampleKey!==b.key){d.samples=0;d.sampleKey=b.key}
   d.samples=Math.min(5,d.samples+1)
 }
 if(d.level>=3||slot==null||d.skills.includes(slot))return;
 d.skills.push(slot);
 if(d.skills.length===3){
    d.skills=[];d.level++;
    for(const mate of sim.actors)if(mate.team===a.team){
       mate.max+=120;
       if(!mate.dead)mate.hp=Math.min(mate.max,mate.hp+120)
    }
    sim.emit('growth',{a,pos:a.p.clone(),level:d.level})
 }
}
export function proposals(sim,a,b,source=a.p,damageKind){
 for(const [i,type] of ['pink','gold','blue'].entries()){
   const side=(i-1)*4.55;
   const p=source.clone().add(V(side*Math.cos(a.yaw),(i===1?7.8:5)-(source===a.p?0:5),-side*Math.sin(a.yaw)));
   const origin=source.clone();if(source===a.p)origin.y+=4;
   if(sim.coverHit(origin,p,.3).cover)p.copy(origin);
   const speed=151-i*27;
   sim.shots.push({key:++sim.lastID,a,b,type,damageKind,p,v:sim.aimAt(a,b,p,speed).multiplyScalar(speed),
     dmg:i===1?194:74,radius:.46,age:0,life:162/speed})
 }
}
export function stamp(sim,a,b){
 const p=b.p.clone();p.y+=4.1;
 sim.zones.push({kind:'stamp',key:++sim.lastID,a,b,p,r:19,left:1.1});
 a.act={kind:'sign',t:0,len:.64,target:b}
}
export function updateStamp(sim,z){
 if(z.left>.45&&!z.b.dead){z.p.copy(z.b.p);z.p.y+=4.1}
 if(z.left>0)return;
 const a=z.a,previous=a.dealt;
 sim.blast(a,z.p,1850,z.r,'stamp');
 if(a.dealt===previous&&!a.dead){
    a.stun=Math.max(a.stun,.8);a.act=null;a.guard=false;a.dash=a.retreat=0;
    sim.emit('rework',{a,pos:a.p.clone()})
 }
}
