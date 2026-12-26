import {Battle} from '../src/battle.js';
import assert from 'node:assert/strict';
export function pressure(s){
 const h=s.player.target.act;
 return {z:1,meleeTap:!h||h.connected&&h.t/h.len>.37}
}
export function encounter(slot,enemy,wall=false){
 const s=new Battle({slot,enemy,mode:0,map:0,diff:2},83);s.cd=0;
 const a=s.player,b=a.target;
 a.p.set(0,0,wall?-105:-20);b.p.copy(a.p);b.p.z+=6;
 s.brain=()=>pressure(s);return s
}
if(process.argv[1]?.endsWith('escape.mjs')){
for(let slot=0;slot<3;slot++)for(let type of ['normal','hit','empty','wall']){
 const s=encounter(slot,2,type==='wall'),a=s.player,b=a.target;
 if(type==='empty'){a.energy=0;a.hot=1.12;a.dashCD=.32}
 let first=Infinity,pressed=false,time=0,at25=0,hits=0,at50=0,dashes=0;
 for(let i=0;i<180;i++){
   const press=!pressed&&s.halt<=0&&s.t>=(type==='normal'?0:first+.05);
   if(press){time=s.t;pressed=true}
   s.step(1/120,{dash:press,z:pressed?-1:0,fire:pressed});
   for(const e of s.drain()){
     if(e.type==='damage'&&e.b===a){first=Math.min(first,s.t);hits++}
     if(e.type==='dash'&&e.a===a)dashes++
   }
   if(pressed&&s.t>=time+.25&&!at25)at25=a.p.distanceTo(b.p).toFixed(1);
   if(pressed&&s.t>=time+.5&&!at50)at50=a.p.distanceTo(b.p).toFixed(1)
 }
 console.log(a.st.code,type,{hits,dashes,at25,at50})
 if(process.argv.includes('--verify'))assert.ok(dashes===1&&hits<=(type==='normal'?0:1)&&at25>18);
}
}
