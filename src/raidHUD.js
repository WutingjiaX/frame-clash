import {centerOf} from './simulation/rules.js';
import {chargeTime} from './raidData.js';
import {exposedTo} from './raid.js';
export function raidHUD(h,sim,cam){
 const {boss,parts,spec,phase,stagger,t,player:a}=sim;
 const width=Math.min(h.w*.48,680),x=(h.w-width)/2,y=sim.watching?Math.max(78,70/h.scale):76;
 const exposed=t<stagger,color=exposed?'#54faff':phase===3?'#ff5260':spec.color;
 h.rect(x-9,y-4,width+18,75,'#04101ee6');
 h.text(spec.name+'   /   PHASE 0'+phase,x,y+10,17,color,'left',undefined,700,0,width*.42);
 h.text('增援 × '+sim.reserves[0],h.w/2,y+10,14,'#9bdefa','center');
 h.text(boss.hp+' / '+boss.max,x+width,y+10,16,'#fff','right');
 h.rect(x,y+24,width,9,'#443344');h.rect(x,y+24,width*boss.hp/boss.max,9,color);
 for(const v of [.3,.65])h.rect(x+width*v,y+23,3,11,'#081425');
 const slot=width/5;
 parts.forEach((b,i)=>{
    const locked=b===a.target,c=b.dead?'#7791a3':locked?'#ecff5f':'#ebf5ff';
    h.text((locked?'▸ ':'')+spec.parts[i]+(b.dead?' ×':''),x+slot*(i+.5),y+48,14,c,'center');
    h.rect(x+slot*i+4,y+61,slot-8,3,'#385064');h.rect(x+slot*i+4,y+61,(slot-8)*b.hp/b.max,3,c)
 });
 const threat=sim.pattern.find(q=>q.fire>t&&exposedTo(q,centerOf(a)));
 const countdown=sim.burstAt==null?0:sim.burstAt+chargeTime-t;
 const line=countdown>0?spec.ultimate+'   /   '+countdown.toFixed(1)+' s':exposed?'核心暴露  ×1.6   '+(stagger-t).toFixed(1)+' s':threat?
    '警告   /   '+spec.skills[threat.kind==='pulse'?3:threat.kind==='lance'?0:threat.part===3?2:threat.part?1:0]+'   '+(threat.fire-t).toFixed(1)+' s':
    !sim.watching&&t<9?'Z / Tab 切换部位　·　击破部位打断齐射':'';
 if(line)h.text(line,h.w/2,y+91,16,exposed?'#77ffff':threat||countdown>0?'#ff846b':'#deefff','center',undefined,700,4);
 if(!a.target||a.target.dead||sim.cd>.65)return;
 const p=centerOf(a.target),v=h.project(p,cam);
 if(v.behind||v.y<y+70)return;
 const r=28;
 for(const i of [-1,1])for(const j of [-1,1]){
    const X=v.x+r*i,Y=v.y+r*j;
    h.line(X,Y,X-10*i,Y,'#f7ff80',3);h.line(X,Y,X,Y-10*j,'#f7ff80',3)
 }
 h.text(a.target.st.name+'  '+Math.round(p.distanceTo(centerOf(a)))+' m',v.x,v.y+45,15,'#ffffbe','center',undefined,700,4)
}
