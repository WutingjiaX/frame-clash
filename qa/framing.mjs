import {Battle,centerOf} from '../src/battle.js';
import {Chase} from '../src/chase.js';
import {T,V} from '../src/common.js';
let count=0,occluded=0,offCam=0,offTarget=0,footCut=0,meleeOccluded=0,mcount=0,close=0,spin=0,maxSpin=0,last=null;
let kinds={};
for(let idx=0;idx<9;idx++){
const s=new Battle({slot:idx%3,enemy:Math.floor(idx/3),mode:1,map:idx%3,diff:2},440+idx*18);
const camera=new T.PerspectiveCamera(44,1.6,.11,1500),chase=new Chase(camera,{zoom:1,shake:false});s.cd=0;last=null;
for(let i=0;i<4100&&!s.result;i++){
 const a=s.player,b=a.target;if(!b)break;
 const d=a.p.distanceTo(b.p);
 let cmd={fire:true,x:Math.cos(s.t*1.4),z:d>27?.4:.03,up:s.t%7.39<1.51,dash:i%73===0,ex:d<46,melee:d<36,sub:true,ult:true,lock:i%375===298};
 s.step(1/120,cmd);s.step(1/120,{...cmd,dash:false,lock:false});s.events.length=0;
 if(a.dead||b.dead)continue;
 count++;chase.update(s,{objects:s.cover.map(v=>({...v}))},1/60);
 const p=centerOf(a).project(camera),r=centerOf(b).project(camera);
 const head=centerOf(a,7.75).project(camera),toe=centerOf(a,.12).project(camera);
 const bHead=centerOf(b,7.61).project(camera);
 const parts=Math.hypot((p.x-r.x)*1.6,p.y-r.y);
 const size=Math.hypot(head.y-toe.y,1.6*(head.x-toe.x));
 if(last){const v=camera.quaternion.angleTo(last)*60;maxSpin=Math.max(v,maxSpin);if(v>6)spin++}last=camera.quaternion.clone();
 if(d<15)mcount++;
 if(Math.abs(p.x-r.x)*1.6<size*.244&&Math.abs(p.y-r.y)<size*.55){occluded++;if(d<15)meleeOccluded++;
    const k=a.dash?'dash':a.act?.kind||'shot';kinds[k]=(kinds[k]||0)+1
 }
 if(Math.abs(p.x)>.9||Math.abs(p.y)>.83||p.z>1)offCam++;
 if(Math.abs(r.x)>.85||Math.abs(r.y)>.74||r.z>1)offTarget++;
 if(Math.abs(toe.y)>.98||Math.abs(head.y)>.97)footCut++;
 if(parts<.12)close++
}
}
console.log({count,occluded,offCam,offTarget,footCut,mcount,meleeOccluded,close,kinds,spin,maxSpin})
