import {poleCuts} from './impulseForm.js';
import {SI} from './common.js';
import {canPilot} from './awakening.js';
// At 120 Hz each row gives the swing length, first active tick and hit pause.
// Keep a quick opener. Space out the returns and give the last cut a full arc.
const timings=[
   [[51,16,6],[55,20,7],[70,29,12]],                 // Ranger
   [[62,18,9],[85,35,15]],                           // Siege
   [[40,13,5],[41,15,5],[44,16,6],[60,23,10]],      // Interceptor
   [[52,16,7],[57,21,8],[74,30,13]],                 // Hi-ν
   [[47,16,6],[51,18,7],[66,26,11]],                 // Comet
   [[50,16,6],[54,19,7],[71,28,12]],                 // Keyboard
   [[50,16,6],[55,20,8],[72,30,13]],                 // 30th
   [[51,16,6],[55,20,7],[70,29,12]],
   [[41,14,6],[42,15,6],[50,16,7],[69,28,12]]          // X20A
];
timings[SI]=[[40,13,6],[40,14,6],[42,15,7],[45,16,8],[63,23,13]];
export function slashTiming(id,step,counter){
   const [length,hit,pause]=timings[id][step];
   // Compare against the middle of the interval to avoid floating point ties.
   return {len:length/120,contact:((counter?11:hit)-.5)/length,pause:pause/120}
}
export const hitLink=.78;
// Reserve the last ~55 ms before an on-time next hit for a defensive input.
// A late contact has a shorter flinch. Delaying a follow-up opens a real gap.
// Guard, burst escape, armor, anti-stunlock and range still decide each hit.
export function bladeFlinch(a){
   const h=a.act,next=h?.kind==='slash'&&!h.over&&timings[a.id]?.[h.step+1];
   if(h?.form){
      if(h.spin)return .32;
      if(h.over)return h.step?.41:.327;
      if(next)return Math.max(.16,h.len*hitLink-h.t+poleCuts[h.step+1].len*poleCuts[h.step+1].contact-.055)
   }
   if(!next)return (a.id===2?.17:a.id===1?.246:.21);
   const ticks=Math.ceil(timings[a.id][h.step][0]*hitLink)-Math.round(h.t*120)+next[1];
   return Math.min(58,Math.max(18,ticks-7))/120
}
export const contactPhase=h=>h.contact??(h.kind==='thrust'?.40:h.style==='counter'?.29:h.heavy?.48:.416);
export const repeatMelee=(a,c)=>(canPilot(a)||a.deck>=0)&&c.melee&&!c.block&&!c.dash&&!c.ex&&!c.rail&&!c.ult&&!c.sub;
export const meleeFacing=(a,step)=>a.id===1?.51:step?.94:.82;
export const bladeReach=a=>a.id===SI?10.65:a.id===1?8:9.15;
export function impactPause(a,guard,finish,broken,heavy){
   if(guard)return 3/120;
   const pause=a.act?.pause??(finish?(a.id===1?15:12):a.id===2?5:6)/120;
   return Math.max(pause,(broken?10:heavy?8:0)/120)
}

// The two Impulse weapons share the same clock in the collider bake,
// the local battle and the authoritative online match. Each follow-up
// gets a fresh swept edge; no damage is booked on the first contact.
export const impulseCuts={
   thrust:[
      {kind:'thrust',assault:true,step:0,len:.45,contact:.52,pause:.052,power:154,style:'stab'},
      {kind:'thrust',assault:true,step:1,len:.52,contact:.32,pause:.085,power:198,style:'lift'}
   ],
   knife:[
      {kind:'slash',knife:true,step:0,len:.43,contact:.63,pause:.041,power:86,style:'draw'},
      {kind:'slash',knife:true,step:1,len:.50,contact:.31,pause:.068,power:134,style:'hook'}
   ]
};
