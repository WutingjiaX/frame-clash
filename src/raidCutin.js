import rosamia from '../assets/raid/Rosamia-Cut-in.png';
import ple from '../assets/raid/Ple-Two-Cut-in.png';
import stella from '../assets/raid/Stella-Cut-in.png';
import sting from '../assets/raid/Sting-Cut-in.png';
import {streaming} from './resources/bytes.js';
import {clamp} from './common.js';

// The charge is replicated by the host. Read its clock instead of queuing a
// second copy of the player's cut-in, so a part break cancels it immediately.
const images=[[rosamia,ple],[stella,sting]],portraits=[];
export function prepareBoss(id){
 const pair=portraits[id]??=images[id].map(url=>{
   const img=new Image();img.src=url;return img
 });
 return Promise.allSettled(pair.map(img=>img.decode?.()))
}
// Offline launches are synchronous and can fast-forward before the next paint.
if(!streaming&&typeof Image!=='undefined')images.forEach((_,id)=>prepareBoss(id));
export function raidCutin(h,sim,minY=0){
 const {burstAt,spec,pilotIndex,t}=sim;
 if(burstAt==null||sim.boss.dead||sim.result||!h.app.s.cutin)return;
 const u=(t-burstAt)/1.65;
 if(u<0||u>=1)return;
 if(!portraits[sim.cfg.boss])prepareBoss(sim.cfg.boss);
 const img=portraits[sim.cfg.boss][pilotIndex],c=h.ctx;
 const w=Math.min(h.w*.36,h.h*.61),height=w*.31,cut=w*.085;
 const offset=(1-clamp(u/.104,0,1))**3+clamp((u-.89)/.11,0,1)**3;
 const y=Math.max(185,h.h*(sim.watching?.255:.235),minY);
 const accent=spec.color;
 c.save();
 c.translate(h.w-w+offset*w,y);
 c.beginPath();c.moveTo(0,0);c.lineTo(w,10);c.lineTo(w,height+8);c.lineTo(cut,height);c.closePath();
 c.save();c.clip();h.rect(0,0,w,height+10,'#0d0d1d');
 if(img.complete&&img.naturalWidth){
    const zoom=(1.055+.055*u)*Math.max(w/img.naturalWidth,(height+10)/img.naturalHeight);
    const W=img.naturalWidth*zoom,H=img.naturalHeight*zoom;
    c.drawImage(img,(w-W)/2,(height+10-H)/2,W,H)
 }
 const shine=c.createLinearGradient(w*(1.4-2*u),0,w*(1.8-2*u),-height*.12);
 shine.addColorStop(0,'#fff0');shine.addColorStop(.5,'#fff6');shine.addColorStop(1,'#fff0');
 h.rect(0,0,w,height+10,shine);c.restore();
 c.lineWidth=2.5;c.strokeStyle=accent;c.stroke();
 for(const [i,d] of [8,17,24].entries())h.line(-d,0,cut-d,height,accent,i?1:4);
 h.bar(cut-8,height-13,w-cut+20,37,'#081025f5',-11);
 h.text(spec.pilots[pilotIndex],cut+8,height+6,17,accent,'left',undefined,800,0,w*.34);
 h.text(spec.ultimate,w-14,height+6,18,'#fff','right',undefined,750,0,w*.48);
 h.bar(w-175,-15,192,26,accent,-10);
 h.text('BOSS   /   '+spec.code,w-12,-2,14,'#081025','right','oxanium',800);
 c.restore()
}
