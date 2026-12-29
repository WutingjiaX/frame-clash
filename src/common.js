import * as T from 'three';
export {T};
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), PI=Math.PI, TAU=PI*2;
export const {clamp,lerp,smoothstep}=T.MathUtils, sat=x=>clamp(x,0,1);
export const damp=(x,y,s,dt)=>lerp(x,y,1-Math.exp(-s*dt)),wrap=r=>Math.atan2(Math.sin(r),Math.cos(r)),angleLerp=(a,b,t)=>a+wrap(b-a)*t;
export const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
export const rand=(a,b)=>a+Math.random()*(b-a);
export const sides=[-1,1], UP=V(0,1,0), FWD=V(0,0,1), XAXIS=V(1,0,0);
export const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);if(parent)parent.add(g);return g};
export const toHex=n=>'#'+n.toString(16).padStart(6,'0');
export {MARK42,PT30,XFRAME,SF,SI,RX0,WATARU,impulseReach,units} from './content/roster.js';
export const cutRange=32;
// Both finishers earn the same combat rewards. Spending one never resets the other.
export function gainBurst(a,amount,kind){
   if(a.st?.pt30&&(kind==='salvo30'||kind==='collapseRifle'||kind==='slash'&&a.act?.over))return;
   a.gauge=Math.min(100,a.gauge+amount);
   if(a.st?.pt30)a.cutGauge=Math.min(100,a.cutGauge+amount)
}
export const arenas=[
 {name:'潮汐港',en:'TIDAL DOCK',tag:'海上发射场',sky:0x203247,horizon:0xa9b6bb,fog:0x83939f,sun:0xffd5a3,ground:0x48525c,ambient:0xb5d8ff,dir:V(-.32,.24,1).normalize()},
 {name:'赤砂断层',en:'EMBER FAULT',tag:'峡谷矿区',sky:0x414876,horizon:0xffae70,fog:0xe6a376,sun:0xffba77,ground:0x987265,ambient:0xffe4ee,dir:V(.7,.38,-.62).normalize()},
 {name:'静海星环',en:'LUNAR RELAY',tag:'月面中继站',sky:0x06091d,horizon:0x2c3865,fog:0x414e79,sun:0xcbe7ff,ground:0x464f68,ambient:0xb8ccff,dir:V(-.72,.45,-.33).normalize()},
 {name:'星海会战',en:'ORBITAL WAR',sky:0x060b1d,horizon:0x142443,fog:0x172442,sun:0xffe6c6,ambient:0xc7ddff,dir:V(-.65,.175,1).normalize()}
];
