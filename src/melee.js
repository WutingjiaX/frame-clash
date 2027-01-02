import {RAPTOR,SIEGE} from './content/roster.js';
import {tickRate} from './simulation/clock.js';
import {poleCuts,cleave,poleOver} from './impulseForm.js';
import {SI,RX0,WATARU} from './common.js';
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
import {ZETA} from './content/roster.js';
timings[ZETA]=[[45,15,6],[47,17,6],[43,14,8],[68,27,12]];
timings[RX0]=[[47,14,6],[49,16,7],[67,26,12],[33,12,6],[32,11,6],[36,13,7],[57,21,12]];
timings[WATARU]=[[49,16,6],[53,18,7],[70,28,12]];
timings[SI]=[[40,13,6],[40,14,6],[42,15,7],[45,16,8],[63,23,13]];
export function slashTiming(id,step,counter){
   const [length,hit,pause]=timings[id][step];
   // Compare against the middle of the interval to avoid floating point ties.
   return {len:length/tickRate,contact:((counter?11:hit)-.5)/length,pause:pause/tickRate}
}
export const hitLink=.78;
// Measure from the actual contact to the next buffered blade, not from
// the start of the animation. Leave three ticks for sweep and seat order.
// Guard can recover earlier than weapons. Impulse has its own hold below.
export function bladeFlinch(a){
   const h=a.act,next=h?.kind==='slash'&&!h.over&&timings[a.id]?.[h.step+1];
   if(h?.form){
      if(h.spin)return .32;
      if(h.over)return h.step?.41:.327;
      if(next)return Math.max(.16,h.len*hitLink-h.t+poleCuts[h.step+1].len*poleCuts[h.step+1].contact-.055)
   }
   if(!next)return (a.id===RAPTOR?.17:a.id===SIEGE?.246:.21);
   const ticks=Math.ceil(timings[a.id][h.step][0]*hitLink)-Math.round(h.t*tickRate)+next[1];
   if(a.st.sword)return Math.min(58,Math.max(18,ticks-7))/tickRate;
   return Math.min(70,Math.max(21,ticks+3))/tickRate
}
export const contactPhase=h=>h.contact??(h.kind==='thrust'?.40:h.style==='counter'?.29:h.heavy?.48:.416);
export const repeatMelee=(a,c)=>(canPilot(a)||a.deck>=0)&&c.melee&&!c.block&&!c.dash&&!c.ex&&!c.rail&&!c.ult&&!c.sub;
export const meleeFacing=(a,step)=>a.id===SIEGE?.51:step?.94:.82;
export const bladeReach=a=>a.id===SI?10.65:a.id===SIEGE?8:9.15;
export function impactPause(a,guard,finish,broken,heavy){
   if(guard)return 3/tickRate;
   const pause=a.act?.pause??(finish?(a.id===SIEGE?15:12):a.id===RAPTOR?5:6)/tickRate;
   return Math.max(pause,(broken?10:heavy?8:0)/tickRate)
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
      {kind:'slash',knife:true,step:0,len:.43,contact:.63,pause:.045,power:82,style:'draw',clip:'knife'},
      {kind:'slash',knife:true,step:1,len:.34,contact:.40,pause:.052,power:89,style:'hook',clip:'hook'},
      {kind:'slash',knife:true,step:2,len:.36,contact:.42,pause:.057,power:103,style:'rake',clip:'rake'},
      {kind:'slash',knife:true,step:3,len:.52,contact:.36,pause:.082,power:148,style:'pierce',clip:'pierce'}
   ]
};

// Only an actual, unguarded Impulse contact buys the next beat. Hitstop
// freezes both actors, so these windows are in unfrozen simulation time.
export function impulseHold(a){
   const h=a.act;
   if(h.over){
      const next=h.step===1?cleave:h.form?poleOver[1]:{len:.382,contact:.416};
      return .77*h.len-h.t+next.len*next.contact+.075
   }
   if(h.assault)return h.step?.52:.32;
   if(h.knife)return h.step===impulseCuts.knife.length-1?.44:.29;
   // Cover the buffered next K (including the slow SEED breaker) or
   // the draw of a sidearm, without extending a late or missed follow-up.
   return Math.max(.36,bladeFlinch(a)+.135)
}
