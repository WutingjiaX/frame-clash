import {Battle,facing} from '../src/battle.js'
const dt=1/120;
for(let id of [0,1,2]){
 for(let dist of [10,22,36,48]){
 const s=new Battle({slot:2,enemy:id,mode:3},14);s.cd=0;let a=s.player,b=a.target;b.p.z=a.p.z+dist;let stop,ready,first,front;
 for(let i=0;i<300;i++){s.step(dt,{ex:!i});if(!stop&&!a.act){stop=s.t;front=[facing(b,a),facing(a,b),a.p.distanceTo(b.p)].map(v=>+v.toFixed(2))}if(stop&&!ready&&facing(b,a)<.42)ready=s.t}
 console.log('orbit',id,dist,stop.toFixed(2),front,'reaction',ready?(ready-stop).toFixed(2):'-')
 }
 for(let d of [8,25,48,85]){
 const t=new Battle({slot:id,mode:3},21);t.cd=0;t.player.target.p.z=t.player.p.z+d;for(let i=0;i<240;i++)t.step(dt,{fire:!i});console.log('shot',id,d,t.player.dealt)
 }
 for(let cmd of [{},{z:1},{z:-1},{x:-1}]){
 const s=new Battle({slot:id,mode:3},21),a=s.player,b=a.target;s.cd=0;b.p.z=a.p.z+a.st.reach;
 let hits=0,tap=-1;
 for(let i=0;i<270;i++){s.step(dt,{...cmd,meleeTap:!i||i===tap});if(s.hitCount>hits){hits=s.hitCount;tap=i+12}}
 console.log('chain',id,cmd,hits,a.attackNum)
 }
}
