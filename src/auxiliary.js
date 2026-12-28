import {redArmor} from './awakening.js';
import {cycleTime} from './career.js';
import {resetPosition} from './dynamics.js';
import {V,clamp} from './common.js';
import {centerOf,forward,right,facing} from './simulation/rules.js';
import {supporting,charging} from './support.js';
import {modules,cleanKit,stock} from './modules.js';

const alive=a=>a&&!a.dead&&a.hp>0;
const cinematic=a=>a.act?.over||['ult','collapse','overdriveCut','assemble','sign','stamp','orbit'].includes(a.act?.kind);
const protectedFromForce=b=>redArmor(b)||b.guard||b.dash||b.brace||b.fall||b.inv||b.field||supporting(b)||b.act?.kind==='orbit';
const clear=(sim,p,q,r=.12)=>!sim.coverHit(p,q,r).cover;
const mount=(a,id)=>a.rack?.cells.find(m=>m?.id===id);
export function equip(a,raw){
 const code=cleanKit(raw);
 if(code===stock){delete a.rack;return}
 a.rack={code,lock:0,queued:-1,next:.7+.13*a.key,cursor:0,cells:[...code].map((id,i)=>id==='0'?null:{
   id,i,cd:0,phase:'',left:0,flare:0,point:null,aim:null,target:null,n:0
 })}
}
export function resetRack(a){
 if(!a.rack)return;
 const {code,cells}=a.rack;
 equip(a,code);
 for(const m of a.rack.cells)if(m)m.cd=cells[m.i].cd
}
function phase(m,kind='',time=0){
 m.phase=kind;m.left=time;m.n=0;
 if(!kind)m.aim=m.point=m.target=null
}
function signal(sim,a,m,stage='fire',to=null,from=null,surface=null){
 if(!['prime','end','scrap'].includes(stage)&&(stage!=='burst'||m.id==='H'))m.flare=.24;
 sim.emit('aux',{a,id:m.id,slot:m.i,stage,pos:from?.clone()||null,to:to?.clone()||null,...surface})
}
function hint(sim,a,msg){if(a.isPlayer)sim.emit('auxHint',{a,msg})}
function ready(sim,a,m){
 m.cd=cycleTime(a,modules[m.id].cd);
 signal(sim,a,m)
}
// Authoritative casts use a short, hull-bound feed. Long cosmetic wings cannot
// extend a weapon's range or turn a corner on behalf of a player.
export function feedPoint(sim,a,i){
 // Local +X is the pilot's left when the rig looks down +Z.
 const core=centerOf(a,4.7),p=centerOf(a,i===2?7.5:5.7).addScaledVector(right(a.yaw),[-1.94,1.94,0][i]);
 return clear(sim,core,p,.3)?p:core
}
function nearest(sim,a,p,r,excluded){
 let pick=null;
 if(sim.raid){
   const hit=sim.hull.closest(sim,p,r);
   return hit&&!excluded.has(hit.target)?hit.target:null
 }
 for(const q of sim.actors){
   if(!alive(q)||q.team===a.team||excluded.has(q))continue;
   const d=centerOf(q).distanceTo(p);
   if(d<=r&&clear(sim,p,centerOf(q))){pick=q;r=d}
 }
 return pick
}
function fireLine(sim,a,m,damage,width){
 let from=feedPoint(sim,a,m.i);
 const dir=m.aim.clone().sub(from).normalize(),end=from.clone().addScaledVector(dir,modules[m.id].range);
 let hit=sim.collide(from,end,a.team,width);
 if(m.id==='C'&&hit.cover?.breakable){
   sim.damageCover(hit.cover,hit.cover.hp+1,hit.point,a);
   damage*=.64;
   hit=sim.collide(from,end,a.team,width)
 }
 if(hit.cover&&m.id!=='C')sim.damageCover(hit.cover,damage,hit.point,a);
 // The validated impact can be closer to the hull than the moving barrel.
 // Let the renderer terminate on this same face, along the actual sight line.
 signal(sim,a,m,'fire',hit.point,null,hit.cover?{wall:hit.cover.id,sight:end}:null);
 sim.fleet?.sweep(sim,a,from,hit.point,width+1);
 const b=hit.target;
 if(!b)return;
 const resist=protectedFromForce(b);
 if(!sim.damage(a,b,damage,'aux'+m.id,hit.point,false,dir))return;
 if(m.id==='A'&&alive(b)&&!resist&&!protectedFromForce(b)){
   phase(m,'tow',.57);m.target=b;m.n=18;return true
 }
 if(m.id==='D'){
   const used=new Set([b]);let pos=hit.point;
   for(let n=0;n<2;n++){
     const q=nearest(sim,a,pos,26,used);
     if(!q)break;
     used.add(q);
     const to=centerOf(q);damage*=.8;
     signal(sim,a,m,'arc',to,pos);
     if(!sim.damage(a,q,damage,'auxD',to,false,to.clone().sub(pos)))break;
     pos=to
   }
 }
}
function salvo(sim,a,m){
 const from=feedPoint(sim,a,m.i),all=sim.opponents(a).filter(q=>q.p.distanceTo(a.p)<120&&clear(sim,from,centerOf(q)));
 const b=m.n%2===0&&all.includes(m.target)?m.target:all[Math.floor(m.n/2)%all.length];
 if(b){
   const d=from.distanceTo(b.p),side=m.n%2?-1:1;
   m.aim=centerOf(b);
   const dir=m.aim.clone().sub(from).normalize();
   const arc=clamp((d-8)/41,0,1);
   const v=dir.multiplyScalar(58).addScaledVector(right(a.yaw),side*arc*(15+m.n*2));
   v.y+=arc*(22-(m.n%3)*6);
   sim.shots.push({a,b,type:'missile',damageKind:'auxB',track:true,age:0,p:from,v,dmg:65,life:2.4,radius:.36,port:m.i});
   signal(sim,a,m,'fire',from.clone().addScaledVector(v,.072))
 }
 m.n++
}
function pulse(sim,a,m,r,amount,force=0){
 const p=m.point;
 for(const {target:b,point:to} of sim.areaTargets(a,p,r)){
   const dir=to.clone().sub(p),d=dir.length();
   if(d>r||!clear(sim,p,to))continue;
   const resist=protectedFromForce(b);
   if(sim.damage(a,b,amount,'aux'+m.id,to,false,dir)&&force&&!resist&&!protectedFromForce(b)){
     if(dir.lengthSq()<.01)dir.copy(forward(a.yaw));
     b.kick.copy(dir.normalize()).multiplyScalar(force);
     // A release must interrupt pursuit. Otherwise the very next step of
     // an already committed swing simply accelerates back into the ring.
     if(m.id==='H'&&!cinematic(b)){
       if(b.act?.kind==='slash'||b.act?.kind==='thrust'){
         b.act=null;b.v.multiplyScalar(.16)
       }
       b.chain=b.meleeBuf=b.comboWait=0;
       // Deny homing during ejection. The displaced pilot can still swing.
       b.pursuitLock=Math.max(.91,b.pursuitLock)
     }
   }
 }
 signal(sim,a,m,'burst',null,p)
}
function intercept(sim,a,m,r){
 const p=centerOf(a);
 for(let i=sim.shots.length-1;i>=0;i--){
   const s=sim.shots[i];
   if(s.a.team===a.team||s.p.distanceToSquared(p)>r*r||!clear(sim,p,s.p))continue;
   sim.shots.splice(i,1);
   signal(sim,a,m,'scrap',s.p)
 }
}
function jumpIssue(sim,a,m){
 if(a.act||a.dash||a.guard||a.retreat||a.launch)return '动作结束后可回跃';
 if(sim.actors.some(b=>alive(b)&&b!==a&&Math.abs(b.p.y-m.point.y)<6&&Math.hypot(b.p.x-m.point.x,b.p.z-m.point.z)<4.25))return '落点被占用';
 for(const h of [1.66,5.93]){
   if(!clear(sim,centerOf(a,h),m.point.clone().add(V(0,h,0)),1.62))return '回跃路径受阻'
 }
 return ''
}
function use(sim,a,m){
 const d=modules[m.id],b=a.target;
 if(d.auto)return hint(sim,a,d.name+(d.passive?' · 常驻生效':' · 自动触发'));
 if(cinematic(a)||a.fall||a.launch||a.stun&&m.id!=='H')return hint(sim,a,'当前动作中无法展开');
 if(a.rack.lock>0){
   // Accept short rolls between different keys, including a caller whose
   // 50 ms network tick delivered two taps in the same packet.
   if(a.isPlayer&&a.rack.lock<=.261&&(!m.phase&&!m.cd||m.phase==='mark')){
     a.rack.queued=m.i;return
   }
   return hint(sim,a,'武装切换中')
 }
 if(m.phase==='mark'){
   const reason=jumpIssue(sim,a,m);if(reason)return hint(sim,a,reason);
   const old=centerOf(a);
   a.p.copy(m.point);a.v.setScalar(0);a.kick.setScalar(0);
   sim.constrain(a,a.p.clone());resetPosition(a);a.airborne=!!sim.fleet||a.p.y>a.ground+.01;
   a.rack.lock=.25;phase(m);signal(sim,a,m,'jump',centerOf(a),old);
   return
 }
 if(m.phase||m.cd>0)return hint(sim,a,d.name+(m.phase?' · 运行中':' · 冷却 '+m.cd.toFixed(1)+' 秒'));
 if(d.range){
   if(!alive(b))return hint(sim,a,'请先锁定目标');
   if(a.p.distanceTo(b.p)>d.range)return hint(sim,a,d.name+' · 射程 '+d.range+' 米');
   if(facing(a,b)>1.29)return hint(sim,a,'等待机体转向目标');
   if(!['G','C'].includes(m.id)&&!clear(sim,feedPoint(sim,a,m.i),centerOf(b)))return hint(sim,a,'射线被掩体阻挡');
   m.aim=centerOf(b);m.target=b
 }
 a.rack.lock=Math.max(.26,d.wind);m.cd=cycleTime(a,d.cd);
 phase(m,'wind',d.wind);signal(sim,a,m,'prime',m.aim)
}
function fire(sim,a,m){
 const subject=m.target;
 switch(m.id){
 case 'A':if(fireLine(sim,a,m,98,.50))return;break;
 case 'B':phase(m,'swarm',.66);salvo(sim,a,m);return;
 case 'C':fireLine(sim,a,m,515,1.15);break;
 case 'D':fireLine(sim,a,m,222,.38);break;
 case 'E':m.point=centerOf(a,1.06);phase(m,'mine',7.35);signal(sim,a,m,'drop',m.point);return;
 case 'F':{
   const from=feedPoint(sim,a,m.i);
   const wish=m.aim.clone();
   if(alive(subject))wish.addScaledVector(subject.v.clone().clampLength(0,28),.20);
   wish.y=Math.max(3.6,wish.y);
   m.point=from.lerp(wish,Math.max(0,Math.min(1,sim.coverHit(from,wish,.3).t-.015)));
   phase(m,'well',1.8);signal(sim,a,m,'drop',m.point);return
 }
 case 'G':m.point=m.aim.clone();phase(m,'sky',1.92);signal(sim,a,m,'drop',m.point);return;
 case 'H':
   m.point=centerOf(a);intercept(sim,a,m,18);pulse(sim,a,m,18,103,116);
   a.stun=0;a.broken=0;a.heat=0;a.strainGrace=Math.max(.3,a.strainGrace);break;
 case 'I':phase(m,'mirror',1.65);signal(sim,a,m);return;
 case 'J':m.point=a.p.clone();phase(m,'mark',5);signal(sim,a,m,'drop',centerOf(a,1));return;
 case 'K':
   a.energy=Math.min(a.st.boost,a.energy+25);a.hot=0;
   phase(m,'chaff',1.8);intercept(sim,a,m,12);signal(sim,a,m);return;
 case 'L':phase(m,'repair',2.5);m.target=partner(sim,a);signal(sim,a,m);return
 }
 phase(m)
}
function partner(sim,a){
 const from=centerOf(a);
 return sim.living(a.team).filter(b=>a!==b&&b.hp<b.max&&a.p.distanceTo(b.p)<=36&&clear(sim,from,centerOf(b)))
   .sort((b,c)=>b.hp/b.max-c.hp/c.max)[0]||null
}
function repair(sim,a,m){
 m.target=partner(sim,a);
 for(const b of [a,m.target])if(b){
   b.hp=Math.min(b.max,b.hp+60);signal(sim,a,m,'heal',centerOf(b))
 }
}
// These cameras have their own targets. Never replace the pilot's lock or
// occupy the shared manual cast lock. Check the firing line again at release.
function inSight(sim,a,b,m){
 return alive(b)&&b.team!==a.team&&!b.down&&!b.inv&&!b.field&&!charging(b)&&b.fall<=.06&&
    b.p.distanceToSquared(a.p)<=modules[m.id].range**2&&clear(sim,feedPoint(sim,a,m.i),centerOf(b))
}
function track(sim,a,m,b){
 if(!m||m.cd||m.phase||!alive(a)||a.down||!inSight(sim,a,b,m))return;
 phase(m,'assist',m.id==='X'?.065:.14);
 m.target=b;m.aim=centerOf(b)
}
function automatic(sim,a,m,dt){
 if(m.id==='Y')m.n=Math.min(4,m.n+dt);
 if(m.cd||a.down||!alive(a))return;
 switch(m.id){
 case 'V':{
   if(!sim.shots.length)return;
   const p=centerOf(a);
   if(sim.shots.some(s=>s.a.team!==a.team&&s.p.distanceToSquared(p)<=144&&clear(sim,p,s.p))){
     phase(m,'chaff',1.2);ready(sim,a,m);intercept(sim,a,m,12)
   }
   break
 }
 case 'W':
   if(a.energy<=a.st.boost*.25){
     a.energy=Math.min(a.st.boost,a.energy+30);a.sprint=Math.min(1,a.sprint+.3);a.hot=0;
     ready(sim,a,m)
   }
   break;
 case 'Y':
   if(a.hp<=.6*a.max&&m.n>=4){
     m.n=0;m.cd=cycleTime(a,modules.Y.cd);a.hp=Math.min(a.max,a.hp+220);
     signal(sim,a,m,'heal',centerOf(a))
   }
   break;
 case 'Z':{
   // Scan at 10 Hz, including behind the pilot, without allocating a target list.
   if((m.n-=dt)>0)return;
   m.n=.1;
   let pick=null,r=modules.Z.range**2;
   for(const b of sim.actors){
     const dist=a.p.distanceToSquared(b.p);
     if(dist<=r&&inSight(sim,a,b,m)){pick=b;r=dist}
   }
   if(pick)track(sim,a,m,pick)
 }
 }
}
function advance(sim,a,m,dt){
 m.cd=Math.max(0,m.cd-dt*(sim.training&&a.isPlayer?3:1));
 m.flare=Math.max(0,m.flare-dt);
 if(!m.phase){
   if('VWYZ'.includes(m.id))automatic(sim,a,m,dt);
   return
 }
 m.left=Math.max(0,m.left-dt);
 const b=m.target;
 switch(m.phase){
 case 'assist':{
   if(a.down||!inSight(sim,a,b,m))return phase(m);
   m.aim.copy(centerOf(b));
   if(m.left)return;
   const to=m.aim,from=feedPoint(sim,a,m.i);
   phase(m);m.cd=cycleTime(a,modules[m.id].cd);
   signal(sim,a,m,'fire',to);
   sim.damage(a,b,m.id==='X'?195:m.id==='Z'?175:160,'aux'+m.id,to,false,to.clone().sub(from));
   return
 }
 case 'wind':
   if(alive(b)&&!(m.id==='C'&&m.left<=.36)&&facing(a,b)<1.52)m.aim=centerOf(b);
   if(!m.left)fire(sim,a,m);
   return;
 case 'tow':{
   if(!alive(b))return phase(m);
   const v=a.p.clone().sub(b.p),d=v.length(),dir=v.normalize();
   const toward=b.kick.dot(dir);
   if(protectedFromForce(b)||!sim.line(a,b)||d<5.6||d>55||m.n<.05){
     if(toward>0)b.kick.addScaledVector(dir,-toward*.88);
     return phase(m)
   }
   // Pay out only the velocity actually reached, including acceleration
   // and drag. The final kick coasts to a stop inside the remaining cable.
   const cap=Math.min(48,(d-5.1)*6.36,m.n*6.36);
   const next=Math.min(cap,toward+dt*515);
   b.kick.addScaledVector(dir,next-toward);
   m.n-=Math.max(0,next)*dt;break
 }
 case 'swarm':while(m.n<6&&.66-m.left>=m.n*.107)salvo(sim,a,m);break;
 case 'mine':
   if(m.left<7&&nearest(sim,a,m.point,8,new Set())){
     pulse(sim,a,m,11,293,43);return phase(m)
   }
   break;
 case 'well':
   for(const q of sim.opponents(a)){
     if(protectedFromForce(q))continue;
     const dir=m.point.clone().sub(centerOf(q));
     if(dir.lengthSq()<289&&clear(sim,m.point,centerOf(q)))q.kick.addScaledVector(dir.clampLength(0,6),dt*34)
   }
   if(!m.left)pulse(sim,a,m,11,218);break;
 case 'sky':
   if(m.left>1.32&&alive(b))m.point=centerOf(b);
   while(m.n<3&&m.left<=.67-m.n*.29){pulse(sim,a,m,10,213);m.n++}break;
 case 'chaff':intercept(sim,a,m,12);break;
 case 'repair':while(m.n<5&&m.left<=2-.5*m.n){repair(sim,a,m);m.n++}break
 }
 if(!m.left)phase(m)
}

function tryBot(sim,a,r){
 const b=a.target;if(!alive(b)||a.fall||a.launch||cinematic(a)||r.lock)return;
 const d=b.p.distanceTo(a.p),danger=sim.incoming(a);
 const incoming=danger&&danger.label!=='近战';
 for(let j=0;j<3;j++){
   const i=(r.cursor+j)%3,m=r.cells[i];
   if(!m||a.stun&&m.id!=='H'||modules[m.id].auto||m.phase!=='mark'&&(m.phase||m.cd))continue;
   if(modules[m.id].range&&(b.down||b.inv>.12||b.retreat))continue;
   const ready={
     A:d>14&&d<42,B:d>16,C:d>25&&!b.dash,D:true,E:d<23,F:!b.dash,G:!b.dash&&(b.stun||b.act||b.speed<24),H:d<18&&(a.stun||d<12||danger),
     I:incoming||d>16&&b.aim,J:m.phase==='mark'?d<11||m.left<1:d>29,K:incoming||a.energy<23,L:!danger&&(a.hp<a.max-235||sim.living(a.team).some(q=>q.hp<q.max-240&&q.p.distanceTo(a.p)<35))
   }[m.id];
   if(ready){use(sim,a,m);r.cursor=(i+1)%3;if(r.lock)return}
 }
}
export function tickRack(sim,a,cmd,dt){
 const r=a.rack;
 r.lock=Math.max(0,r.lock-dt);
 for(const m of r.cells)if(m){
   advance(sim,a,m,dt);
   if(a.dead)return
 }
 if(a.target?.port&&a.target.team===a.team){r.queued=-1;return}
 if(!r.lock&&r.queued>=0){
   const index=r.queued;r.queued=-1;
   if(r.cells[index]&&!cmd['aux'+(index+1)])use(sim,a,r.cells[index])
 }
 if(!a.isPlayer&&(!sim.training||sim.dummy===2)&&(r.next-=dt)<=0){
   r.next=[.78,.46,.27,.09][a.aiLevel??sim.combatRank]||.46;tryBot(sim,a,r)
 }
 for(const m of r.cells)if(m&&cmd['aux'+(m.i+1)])use(sim,a,m)
}

const direct=new Set(['bolt','charged','pellet','vulcan','gatling','shieldBeam','drone','node','rail','unibeam','facts','pink','gold','blue','wheel','missile','auxA','auxB','auxC','auxD','auxU','auxZ']);
export function reflect(sim,b,a,kind,value){
 const m=mount(b,'I');
 if(m?.phase!=='mirror'||!direct.has(kind)||a===b||a.team===b.team)return false;
 phase(m);
 const from=centerOf(b),source=centerOf(a);
 const hit=sim.collide(from,source,b.team,.34);
 const contact=from.clone().lerp(hit.point,Math.min(1,3.94/Math.max(.001,hit.point.distanceTo(from))));
 signal(sim,b,m,'bounce',hit.point,contact);
 if(hit.target)sim.damage(b,hit.target,clamp(value*.83,65,275),'auxI',hit.point,false,hit.point.clone().sub(from));
 return true
}
export function recycle(sim,a){
 const m=mount(a,'N');if(!m||m.cd)return;
 ready(sim,a,m);
 a.energy=Math.min(a.st.boost,a.energy+18);a.sprint=Math.min(1,a.sprint+.35);
 a.dashCD=Math.max(0,a.dashCD-.17)
}
export function afterHit(sim,a,b,amount,melee,guard,contact,ordinary,stockShot){
 if(a.rack&&stockShot&&!guard)track(sim,a,mount(a,'U'),b);
 if(b.rack){
   if(ordinary&&melee&&!guard)track(sim,b,mount(b,'X'),a);
   const medic=mount(b,'Y');if(medic)medic.n=0;
   const l=mount(b,'L');
   if(l&&(l.phase==='repair'||l.phase==='wind')){
     phase(l);hint(sim,b,'共生修复 · 受到伤害，中断')
   }
   const o=mount(b,'O');
   if(o&&!o.cd&&b.hp<=.35*b.max&&b.hp+amount>.35*b.max){
     ready(sim,b,o);phase(o,'shell',2);b.heat=0
   }
 }
 if(melee&&!guard&&a.rack&&alive(a)){
   const m=mount(a,'M');if(!m||m.cd)return;
   m.cd=cycleTime(a,modules.M.cd);
   // Keep the delayed discharge attached to the cut as the victim recoils.
   const rack=a.rack,offset=contact.clone().sub(b.p);
   sim.schedule(.055,()=>{
     if(a.rack!==rack||!alive(a)||!alive(b)||charging(b)||!sim.line(a,b)||b.p.distanceTo(a.p)>25)return;
     const p=centerOf(b);signal(sim,a,m,'arc',p,b.p.clone().add(offset));
     sim.damage(a,b,135,'auxM',p)
   })
 }
}
export function shellActive(b){return mount(b,'O')?.phase==='shell'}
export const statusText={assist:'瞄准',tow:'牵引',swarm:'齐射',mine:'设防',well:'聚敌',sky:'轰击',mirror:'反射',mark:'再按回跃',chaff:'拦截',repair:'修复',shell:'减伤',wind:'展开'};
