import {HINU,RAPTOR} from './content/roster.js';
// A repeatable, imperfect pilot. Only the normal command surface is used.
export function guide(s,frame,style='pilot'){
   if(style==='idle')return {};
   const p=s.player,e=s.entry;
   if(s.cd)return {skip:true};
   const o=s.odessa,director=s.story;
   if(director&&style!=='basic'){
      if(director.field){
         const f=director.field,x=Math.max(-1,Math.min(1,(f.goal-f.cursor)*5.4));
         return {x,z:1,dashHeld:f.heat<.82&&f.elapsed%4<2.3,block:true}
      }
      if(director.scanning)return {block:true,x:.83};
      if(director.nav){
         const n=director.nav,gap=Math.hypot(p.p.x-n.at.x,p.p.z-n.at.z);
         return {z:1,dashHeld:gap>26,block:gap<=n.radius}
      }
      if(director.scene)return {}
   }
   if(o){
      if(s.stage==='trace')return style==='blind'?{}:{z:1};
      if(o.locked)return {z:1,dashHeld:true,melee:style!=='miss'};
      if(o.train&&style!=='basic'){
         const u=s.t-o.train.ready;
         if(u>-.63)return {x:u<.18?1:0,dash:u<-.61,fire:p.id!==HINU||p.charge<=.76,up:u>.02&&u<.54}
      }
   }
   if(e?.ground)return {z:1,down:p.p.y>25};
   if(e?.altitude<111&&style!=='burn')return {block:true,x:e.solo?Math.max(-1,Math.min(1,-e.drift*1.4-e.wind*.49)):0};
   const b=p.target;if(!b)return {};
   const d=p.p.distanceTo(b.p),q=Math.sin(s.t*1.93),chase=d>(p.st.sword?15:Math.min(p.st.range*.6,58));
   if(style==='basic')return {fire:true,z:chase?1:0};
   const locked=s.line(p,b);
   const c={z:chase||!locked?1:d<21&&p.id!==RAPTOR?-.6:0,
      x:chase?0:Math.sign(q)*.71,melee:d<p.st.reach,fire:true,
      sub:frame%71===0,ex:frame%64===0,ult:frame%15===0,
      up:p.energy>14&&(!locked||b.p.y>p.p.y+9&&d<55),down:p.p.y>b.p.y+13,
      dash:frame%265===0&&!p.act&&Math.abs(q)>.48,
      aux1:frame%137===0,aux2:frame%107===0,aux3:frame%167===0};
   if(p.id===HINU&&p.charge>.76)c.fire=false;
   // Leave mandatory navigation and objective inputs intact.
   if(s.watching && p.aiLevel != null){
      const stride=[3,2,1,1][p.aiLevel];
      if(frame%stride){c.fire=c.sub=c.ex=c.dash=c.melee=false}
      if(p.aiLevel===0&&frame%180<60)c.fire=c.melee=false
      if(p.aiLevel===3){
         c.ult=!!(p.gauge>=100&&locked&&d<110);
         c.dashHeld=chase&&p.sprint>.24&&locked;
         if(p.counter&&d<p.st.reach)c.meleeTap=true
      }
   }
   if(s.watching){c.awaken=p.resolve>=100;c.rail=(p.st.sf||p.st.sword&&d<10)&&frame%109===0}
   if(director){
      if(!chase&&b.breed==='section')c.x=0;
      if(b.bubble&&d>19){c.z=1;c.x=0;c.dashHeld=true}
      if(b.lit||b.sealed){c.lock=frame%47===0;c.fire=false}
      if(b.solar){c.z=d<34?-1:d>Math.min(65,b.markRange-4)?1:0;c.melee=false;c.dash=false;c.ex=c.ult=false}
      if(director.id==='crossfire'&&b.team===2){
         if(s.bots.some(a=>!a.dead&&a.team===1))return {lock:frame%29===0};
         return {block:true}
      }
      const warning=director.hazards.find(h=>!h.fired&&h.end-s.t<1.33&&h.kind!=='solar');
      if(warning){
         const left=warning.end-s.t;
         if(style==='medals'&&(warning.kind==='mega'||warning.kind==='fan')){
            // Strafe during the telegraph, saving the dash for the instant
            // the gun fires. Do not start a charge under the fortress guns.
            if(left<.12)return {x:1,dash:!p.dash,dashHeld:true};
            if(left<1.25)return {x:1,z:c.z,fire:director.id!=='breach'&&p.charge<.7};
            return c
         }
         // Commit to a lateral evasion before the cannon fires. A charge
         // or a long weapon action would lock the pilot in the danger zone.
         const drift=p.p.x>48?-1:p.p.x< -48?1:1;
         if(left<.79)return {x:drift,dash:left<.36&&frame%8===0,dashHeld:true};
         return {z:c.z,x:drift,fire:p.id!==HINU}
      }
   }
   return c
}
