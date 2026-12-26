import {Battle} from '../src/battle.js';
const step=1/120;
for(let id=0;id<3;id++){
 const start=()=>{const s=new Battle({mode:3,slot:id,enemy:1},71);s.cd=0;s.cover=[];return s};
 const run=(s,cmd,ok)=>{for(let i=0;i<300;i++){s.step(step,cmd(i,s.player));if(ok(s.player,s))return Math.round((i+1)*step*1000)}};
 const move=start(),a=move.player,metrics={slot:a.st.code};
 metrics.accel=run(move,()=>({z:1}),p=>p.speed>=p.st.speed*.9);
 metrics.reverse=run(move,()=>({z:-1}),p=>p.forward<=-.9);
 metrics.dashGun=run(start(),i=>({dash:!i,x:1,fire:true}),p=>p.shots);
 metrics.air=run(start(),()=>({up:true}),p=>p.alt>=5);
 const s=start();s.player.target.p.z=s.player.p.z+7;
 let first=0;
 metrics.combo=run(s,(i,p)=>({meleeTap:!i||p.act?.connected&&p.act.t/p.act.len>.53&&!p.meleeBuf}),(p,g)=>{
   if(g.hitCount&&!first)first=Math.round(g.t*1000);
   return g.hitCount===p.st.melee.length
 });
 metrics.first=first;console.log(metrics)
}
