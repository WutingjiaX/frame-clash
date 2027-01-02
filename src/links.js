import {HINU} from './content/roster.js';
import {assistHit} from './modules.js';
// A hit counter includes every pellet. A combat string counts one volley
// per weapon and follows the victim, including crossfire in a team battle.
export const downLimit=7,linkDuration=.82;
const group={iceShard:'iceFan',fireOrb:'E',royalCut:'E',ice:'R',royalLift:'R',thunder:'M',royalSpin:'M',longRifle:'J',dragoon:'E',calidus:'R',xiphias:'L',bolt:'J',pellet:'J',charged:'J',slash:'K',thrust:'R',rail:'R',gravity:'R',
   facts:'R',node:'E',wheel:'E',drone:'E',unibeam:'E',pink:'E',blue:'E',gold:'E',
   missile:'E',mortar:'E',shieldBeam:'FJ'};
function weapon(a,kind){
   if(a.st?.zeta){
      if(kind==='shell'||kind==='longRifle')return 'E';
      if(kind==='wire')return 'wire';
   }
   if(a.st?.sword&&kind==='slash'){
      if(a.act?.spin)return 'L';
      if(a.act?.knife)return 'knife'
   }
   if(kind==='shell')return a.id===HINU?'R':'J';
   if(kind==='missile'&&a.id===HINU)return 'FR';
   if(kind.startsWith('aux')&&!assistHit(kind))return kind;
   return group[kind]
}
export function clearLinks(b){
   b.string=null
}
export function follow(a,b,t){
   const s=b?.string;
   return s&&s.source===a.key&&s.until>t&&!b.down&&!b.dead&&!b.retreat&&!b.tech&&!b.guard&&!b.inv?s:null
}
export function registerHit(a,b,kind,t,canLink){
   if(!canLink||b.breed||b.port||a.act?.over&&kind==='slash')return;
   const slot=weapon(a,kind);
   if(!slot)return;
   let s=b.string;
   if(!s||t>=s.until)s=b.string={count:0,bursts:{},mixed:false};
   const key=a.key+'-'+slot;
   // Interleaving a rifle shot cannot turn one multi-hit volley into two.
   const burst=slot==='K'||slot==='knife'?0:slot==='J'?.13:slot==='E'?.48:.4;
   const recent=s.bursts[key];
   // A connected M71 sequence consumes one weapon slot, even across
   // the armour break pause. Never let a fresh draw inherit this credit.
   if(slot==='knife'&&a.act.step>0&&recent&&s.source===a.key&&s.slot===slot){
      s.last=t;s.until=t+linkDuration;
      return {scale:recent.scale}
   }
   if(recent&&t-recent.t<burst)return {scale:recent.scale};
   const same=s.source===a.key;
   const volley=same&&slot==='J'&&s.slot==='J'&&t-s.last<=.56;
   // Single-weapon fire cannot build a full knockdown.
   s.mixed||=!!s.slot&&slot!==s.slot;
   s.count=s.mixed?s.count+1:Math.min(s.count+1,3);
   s.source=a.key;s.slot=slot;s.last=t;s.until=t+linkDuration;
   s.scale=s.mixed?Math.max(.6,1-.1*Math.max(0,s.count-3)):1;
   s.bursts[key]={t,scale:s.scale};
   return {scale:s.scale,slot,kind,volley,limit:s.count>=downLimit&&s.mixed}
}
export const rifleFlinch=.14;
// A clean shot can interrupt startup. Do not cut a live beam, a committed
// finisher or a swing that already connected just because its owner got grazed.
export function opening(b,hit,distance,amount){
   if(!hit?.slot||hit.kind==='node'||hit.kind==='drone'||b.linkRest||b.stun||b.guard||b.armorBreak||b.strainGrace)return 0;
   // Remote pods keep their original neutral opening, never an interrupt.
   if(hit.kind==='dragoon')return b.act?0:.29;
   const h=b.act;
   if(h&&(h.over||h.connected||h.tick||!['slash','thrust','bazooka','gravity','calidus','xiphias','unibeam'].includes(h.kind)))return 0;
   if(hit.slot==='J'){
      if(hit.kind==='bolt'&&amount<24)return 0;
      if(hit.kind==='pellet'&&distance>23)return 0;
      if(hit.volley)return .46;
      return distance<=23?.30:distance<=60?rifleFlinch:.10
   }
   if(hit.slot==='E'||hit.slot==='L'||hit.slot==='R'||hit.slot==='FJ')return .34;
   return 0
}
export function canRecover(h,link){
   // Only cut recovery after the last scheduled muzzle flash.
   return h&&link&&(
      h.kind==='calidus'&&h.tick===8&&link.slot==='R'||
      h.kind==='xiphias'&&h.tick===2&&link.slot==='L'||
      h.kind==='cannon'&&h.tick&&link.slot==='R'||
      h.kind==='gravity'&&h.tick>=3&&link.slot==='R'||
      h.kind==='unibeam'&&h.tick===5&&link.slot==='E')
}
export function chaseBonus(a,b,t){
   const s=follow(a,b,t);
   return s&&s.slot!=='K'&&t-s.last<=.48?(b.launch||b.broken?13:7):0
}
