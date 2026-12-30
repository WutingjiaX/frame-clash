import {controller} from './unicorn.js';
import {EDGE} from './layout.js';
import {cycleTime} from './career.js';
import {T,V,PI,UP,sat} from './common.js';
import {broken,SHIELD,MOUNT,tracking,focusPoint} from './wear.js';
// The same six anchor points drive the model, flight, shield mesh and collision planes.
const center=(a,y=4.2)=>a.p.clone().add(V(0,y,0));
const spoke=i=>PI*(i+.5)/3;
// A pair of three-funnel binders. Render and simulation use the same pivots.
const wingSlot=i=>Math.min(i,5-i);
export const dockAngle=i=>(i<3?1:-1)*[.478,.329,.177][wingSlot(i)];
export const rake=i=>[.308,.276,.244][wingSlot(i)];
export function dock(i){
 const j=wingSlot(i),s=i<3?1:-1;
 return V(0,-2.206,0).applyEuler(new T.Euler(rake(i),0,dockAngle(i))).add(V(s*(2.246-.628*j),6.132-.181*j,-2.279+.574*j))
}
export const faces=[[0,2,4],[1,3,5],...[0,1,2,3,4,5].map(i=>[i,(i+1)%6,(i+2)%6])];
export function resetArray(a){
 a.nodes=Array.from({length:6},(_,i)=>({i,p:dock(i).applyAxisAngle(UP,a.yaw).add(a.p),axis:V(),path:[],state:'dock',time:0,len:1,flash:0}));
 a.rocketYaw=a.rocketPitch=a.rocketTime=0;
 a.prism=null;a.reflexCD=a.sidestep=0;a.bank=100;a.field=0;a.charge=0;a.expand=0;a.guardBeam=a.silo=a.gatling=a.headGun=0;
 a.planes=[];a.ripple=null;a.wave=0
}
function move(n,state,len){
 n.resume=false;n.rejoin=false;n.state=state;n.time=0;n.len=len;n.start=n.p.clone();n.volley=0;n.aim=null
}
function recall(a){
 for(const n of a.nodes)if(n.state!=='dock')move(n,'back',.25+n.p.distanceTo(a.p)/205);
 a.field=a.expand=0;a.planes=[];a.sub=.68
}
// All pods share a firing clock even though the second pair launches later.
const salvos=[.13,1.22,2.22,3.32,4.29,5.5];
export function nodeDelay(n,time){
 const locked=n.volley===salvos.length-1||n.volley===2;
 const offset=locked?0:((n.i+n.volley)%3)*.107;
 return n.volley<salvos.length?n.sync+salvos[n.volley]+offset-time:Infinity
}
function deploy(sim,a,all){
 const cost=all?(a.isPlayer?18:28):10;
 if(!a.target||a.target.dead)return;
 const range=a.p.distanceTo(a.target.p),limit=a.target.port?180:Math.min(180,tracking(a));
 if(range>limit||a.bank<cost+(all?9:3)){
    sim.emit('arrayInfo',{a,name:range>limit?'超出浮游炮射程':'浮游炮充能中'});return
 }
 a.bank-=cost;
 a.sub=.4;
 if(!all||!a.isPlayer)a.sync=sim.t+.44+range/175;
 for(const n of a.nodes){
    if(broken(a,MOUNT)&&(n.i===0||n.i===5))continue;
    if(!all&&n.i!==1&&n.i!==4)continue;
    if(n.state!=='dock'&&n.state!=='screen'&&!(a.awake&&n.state==='back'))continue;
    n.b=a.target;n.heading=a.yaw;n.angle=spoke(n.i);
    if(n.state==='screen'){n.resume=true;n.sync=a.sync;n.volley=0;continue}
    const rejoin=n.state==='back';
    move(n,'hunt',.44+range/175);n.rejoin=rejoin;
    n.time=a.awake?0:-.043*(n.i%3);n.sync=a.sync;
 }
 sim.emit('sub',{a,pos:center(a),name:all?(broken(a,MOUNT)?'四炮围猎':'六炮围猎'):'双翼夹击'})
}
export function commandArray(sim,a,c,dt){
   if(controller(sim,a))return;
 if(!a.awake&&a.prism)release(a);
 if(c.sub){
   a.request='';
   if(c.block){
      if(a.awake){screen(a,V(Math.sin(a.yaw),0,Math.cos(a.yaw)));return}
      if(a.field||a.nodes[0].state==='guard')return;
      if(a.bank<15){sim.emit('arrayInfo',{a,name:'屏障充能中'});return}
      a.expand=0;a.bank-=6;a.wave=0;a.sub=.31;
      const len=.18+Math.max(...a.nodes.map(n=>n.p.distanceTo(a.p)))/335;
      for(const n of a.nodes)move(n,'guard',len);
      sim.emit('sub',{a,pos:center(a),name:'星环屏障'})
   }else if(a.field||a.nodes[0].state==='guard')recall(a);
   else if(!a.sub&&a.nodes.every(n=>n.state==='dock'||n.state==='screen'&&!n.resume||a.awake&&n.state==='back')){
      deploy(sim,a,!a.isPlayer);
      if(a.isPlayer&&a.nodes[1].state==='hunt')a.expand=.22
   }
 }
 if(a.expand>0){
   if(!c.subHeld)a.expand=0;
   else if((a.expand-=dt)<=0)deploy(sim,a,true)
 }
}
// Segment clipping against all eight faces, including glancing hits outside the hull.
export function fieldHit(a,p,q,r=0){
 if(a.awake&&screenReady(a)){
    const [x,y,z]=triangle.map(i=>a.nodes[i].p),ray=q.clone().sub(p);
    if(ray.lengthSq()<1e-10)return Infinity;
    const hit=new T.Ray(p,ray.normalize()).intersectTriangle(x,y,z,false,V());
    if(hit&&hit.distanceToSquared(p)<=q.distanceToSquared(p))return hit.distanceTo(p)/q.distanceTo(p)
 }
 if(!a.field)return Infinity;
 let enter=0,exit=1;
 for(const plane of a.planes){
    const d=plane.distanceToPoint(p)-r, e=plane.distanceToPoint(q)-r;
    if(d>0&&e>0)return Infinity;
    if(d>0)enter=Math.max(enter,d/(d-e));
    if(e>0)exit=Math.min(exit,d/(d-e));
    if(enter>exit)return Infinity
 }
 return enter
}
export function absorb(sim,a,pos,dmg){
 a.bank=Math.max(0,a.bank-dmg*.093);a.deflects++;a.defense.blocks++;
 a.ripple={p:pos.clone().sub(a.p),t:0};
 sim.emit('intercept',{a,pos:pos.clone(),dir:a.ripple.p.clone().sub(V(0,4.2,0)).normalize()});
 if(!a.bank)recall(a)
}
// The same three physical fins leave their current job, then resume the
// unspent portion of the salvo. The other three never stop firing.
export const triangle=[0,2,3];
export const screenReady=a=>a.prism&&triangle.every(i=>a.nodes[i].time>=a.nodes[i].len*.75);
function screen(a,dir){
 if(a.prism){a.prism.dir.copy(dir);a.prism.hold=.34;return}
 const side=V().crossVectors(Math.abs(dir.y)>.98?V(0,0,1):UP,dir).normalize();
 a.prism={dir:dir.clone(),normal:dir.clone(),side,hold:.34};
 for(const i of triangle){
    const n=a.nodes[i];
    n.resume=n.state==='hunt'&&n.volley<salvos.length;
    n.state='screen';n.time=0;n.len=.068+Math.min(.077,n.p.distanceTo(a.p)/1200);
    n.start=n.p.clone();n.flash=0;n.aim=null
 }
}
function release(a){
 a.prism=null;
 for(const i of triangle){
    const n=a.nodes[i];
    if(n.resume&&n.b&&!n.b.dead&&a.bank>0){
       n.state='hunt';n.rejoin=true;n.start=n.p.clone();n.time=0;n.len=.15+n.p.distanceTo(n.b.p)/520;
       n.sync+=n.len
    }else move(n,'back',.24);
    n.resume=false
 }
}
export function resonate(a){
 a.bank=100;a.reflexCD=a.sidestep=0;a.evadeNext=a.dodgeSign=false;
 if(a.field||a.nodes[0].state==='guard'){recall(a);a.sub=0}
}
// Use a lateral impulse in the movement solver, not invulnerability frames.
// If the path is obstructed or the suit is committed, let the fins take it.
function sidestep(sim,a,dir){
 if(a.reflexCD||a.prism||a.down||a.act||a.guard||a.dash||a.stun||a.fall)return false;
 const lateral=V(dir.z,0,-dir.x);
 if(lateral.lengthSq()<.01)lateral.set(Math.cos(a.yaw),0,-Math.sin(a.yaw));
 lateral.normalize();if(lateral.dot(a.v)<0||!a.v.lengthSq()&&a.dodgeSign)lateral.negate();
 for(let side=0;side<2;side++,lateral.negate()){
    const from=center(a,1),to=from.clone().addScaledVector(lateral,10);
    if(Math.max(Math.abs(to.x),Math.abs(to.z))>(sim.edge||EDGE)-2||sim.coverHit(from,to,2).cover)continue;
    a.dodgeSign=!a.dodgeSign;a.kick.addScaledVector(lateral,62);
    a.reflexCD=.89;a.sidestep=.21;a.defense.dodges++;a.evadeNext=false;
    sim.emit('dash',{a,pos:center(a),dir:lateral,reflex:true});return true
 }
 return false
}
function anticipate(sim,a){
 if(a.sidestep>0)return;
 const cp=center(a);let threat,eta=.205,count=0;
 for(const shot of sim.shots){
    if(shot.a.team===a.team)continue;
    const approach=shot.v.clone().sub(a.v),offset=cp.clone().sub(shot.p);
    const time=offset.dot(approach)/Math.max(.01,approach.lengthSq());
    if(time<=0||time>.205||time>shot.life-shot.age)continue;
    const miss=offset.clone().addScaledVector(approach,-time);
    if(Math.hypot(miss.x,miss.z)>3.3+shot.radius||Math.abs(miss.y)>5.1+shot.radius||sim.coverHit(shot.p,cp).cover)continue;
    count++;
    if(time<=eta){eta=time;threat=shot}
 }
 if(!threat)return;
 const dir=threat.v.clone().normalize().negate();
 if(count===1&&eta>.105&&['bolt','pellet','missile'].includes(threat.type)&&sidestep(sim,a,dir))return;
 if(!a.prism||a.prism.hold<.25||a.prism.dir.dot(dir)>.8)screen(a,dir)
}
export function psiBlock(sim,a,source,pos,incoming,kind){
 const dir=incoming?.clone().negate()||source.p.clone().sub(a.p);
 if(dir.lengthSq()<.0001)dir.set(Math.sin(a.yaw),0,Math.cos(a.yaw));
 dir.normalize();
 if(a.sidestep>0||a.evadeNext&&!['ult','shell','mortar','singularity','naval'].includes(kind)&&sidestep(sim,a,dir))return;
 screen(a,dir);a.evadeNext=true;a.deflects++;a.defense.blocks++;
 const hit=center(a).addScaledVector(dir,5.8);
 a.ripple={p:hit.clone().sub(a.p),t:0};
 // Clip the endpoint of a ray on the incoming line. A shared explosion
 // position must not move when another actor is also in its radius.
 if(incoming&&pos&&pos!==a.p&&pos!==source.p&&kind!=='shell'&&kind!=='mortar'&&kind!=='singularity'){
    const d=hit.clone().sub(pos).dot(dir);
    if(d>0&&d<10)pos.addScaledVector(dir,d)
 }
 sim.emit('intercept',{a,pos:hit,dir,psycho:true})
}
// Transport the entire triangle around the suit, including at the zenith.
// A sudden 180 degree switch must not drag three vertices through the torso.
function swivel({normal,dir,side},dt){
 const arc=normal.angleTo(dir);
 if(arc<1e-6)return;
 const axis=V().crossVectors(normal,dir);
 if(axis.lengthSq()<1e-7)axis.crossVectors(normal,side);
 axis.normalize();
 const angle=Math.min(arc,dt*36);
 normal.applyAxisAngle(axis,angle).normalize();side.applyAxisAngle(axis,angle).normalize()
}
function screenStep(a,n,dt){
 const {normal:dir,side}=a.prism;
 const up=V().crossVectors(dir,side),theta=triangle.indexOf(n.i)*2*PI/3;
 const dest=center(a).addScaledVector(dir,5.8).addScaledVector(side,6.45*Math.sin(theta)).addScaledVector(up,6.45*Math.cos(theta));
 dest.y=Math.max(.85,dest.y);
 if(n.time<=n.len){
    const u=sat(n.time/n.len);
    n.p.lerpVectors(n.start,dest,1-(1-u)**3);n.p.y+=Math.sin(u*PI)*2.5
 }else n.p.copy(dest);
 n.axis.copy(dir);if(n.resume)n.sync+=dt
}

export function updateArray(sim,a,dt){
 if(a.dead)return;
 if(a.ripple)a.ripple.t+=dt;
 if(a.awake){
    a.reflexCD=Math.max(0,a.reflexCD-dt);a.sidestep=Math.max(0,a.sidestep-dt);
    anticipate(sim,a)
 }
 if(a.prism){
    a.prism.hold-=dt;
    if(!a.awake||a.prism.hold<=0)release(a);else swivel(a.prism,dt)
 }
 if(a.nodes.every(n=>n.state==='dock'||n.state==='screen'&&!n.resume))a.bank=Math.min(100,a.bank+dt*(sim.training?38:16)/cycleTime(a,1));
 if(a.field){
    const drain=14;
    a.field=Math.max(0,Math.min(a.field,a.bank/drain)-dt);
    a.bank=Math.max(0,a.bank-dt*drain);
    if(!a.bank||!a.field)recall(a)
 }
 if(a.nodes[0].state==='guard')a.wave+=dt;
 for(const n of a.nodes){
    const i=n.i,old=n.p.clone(),base=dock(i).applyAxisAngle(UP,a.yaw).add(a.p);
    if(broken(a,MOUNT)&&(i===0||i===5)&&!['dock','guard','back','screen'].includes(n.state))move(n,'back',.25+n.p.distanceTo(a.p)/205);
    n.time+=dt;n.flash=Math.max(0,n.flash-dt);
    const u=sat(n.time/n.len),ease=u*u*(3-2*u),arc=Math.sin(PI*u);
    if(n.state==='dock'){
       n.time=0;n.p.copy(base);n.path.length=0;continue
    }
    if(n.state==='screen')screenStep(a,n,dt);
    else if(n.state==='guard'){
       const theta=spoke(i)+a.wave*.91;
       const dest=center(a,i%2?.55:10.35).add(V(9.3*Math.sin(theta),0,9.3*Math.cos(theta)));
       n.p.lerpVectors(n.start,dest,ease);n.p.y+=arc*3;
       n.axis.copy(dest).sub(center(a)).normalize()
    }else if(n.state==='back'){
       n.p.lerpVectors(n.start,base,ease);n.p.y+=arc*4;
       n.axis.copy(n.p).sub(old).normalize();
       if(u>=1){n.state='dock';n.path.length=0;continue}
    }else{
       const jack=controller(sim,a),b=jack?a:n.b;
       if(!b||b.dead||a.bank<=0||a.p.distanceTo(b.p)>204){move(n,'back',.26+n.p.distanceTo(a.p)/199);continue}
       if(n.time<0){n.p.copy(base);n.start.copy(base);continue}
       const t=n.time-n.len;
       const theta=n.angle+n.heading+1.29*Math.max(0,t)+.24*Math.sin(2.74*Math.max(0,t));
       const radius=13+2*Math.sin(t*5+i)+2.6*Math.sin(t*2.7);
       const end=center(b,8+5.4*Math.cos(2*theta+i*.4+t*.32)).add(V(radius*Math.sin(theta),0,radius*Math.cos(theta)));
       const wing=V(Math.sin(n.angle)*12,9+6*Math.cos(n.angle),-3).applyAxisAngle(UP,n.heading);
       n.p.lerpVectors(n.start,end,ease).addScaledVector(wing,arc);
       n.axis.copy(u<.84?n.p.clone().sub(old):center(b).sub(n.p)).normalize();
       // Alternate crossfire, a synchronized volley and a final convergent strike.
       const final=n.volley===salvos.length-1,locked=final||n.volley===2;
       if(n.volley<salvos.length){
          const until=nodeDelay(n,sim.t);
          if(until<=(final?.19:.128)&&!n.aim)n.aim=center(b).addScaledVector(b.v,final?.095:.071);
          if(until<=0&&u===1){
             sim.cast(jack||a,n.p.clone(),jack?center(a):n.aim,final?52:locked?38:28,'node',final?.31:locked?.224:.155,final?.223:.16);
             n.flash=final?.23:.158;n.volley++;n.aim=null;a.bank=Math.max(0,a.bank-1.25);
             if(i===1)sim.emit('salute',{a,pos:n.p.clone(),final})
          }
       }else if(!n.flash)move(n,'back',.31+n.p.distanceTo(a.p)/188)
    }
    if(n.p.distanceToSquared(old)>.002)n.path.unshift(old);
    if(n.path.length>16)n.path.pop()
 }
 if(a.nodes[0].state==='guard'&&a.nodes[0].time>=a.nodes[0].len){
    if(!a.field){a.field=5.5;sim.emit('unfold',{a,pos:center(a)})}
    const cp=center(a);
    faces.forEach(([i,j,k],f)=>{
       const plane=a.planes[f]??=new T.Plane();
       plane.setFromCoplanarPoints(a.nodes[i].p,a.nodes[j].p,a.nodes[k].p);
       if(plane.distanceToPoint(cp)>0)plane.negate()
    })
 }
}
function port(a,x,y,z){return V(x,y,z).applyAxisAngle(UP,a.yaw).add(a.p)}
function pellet(sim,a,b,p,dmg,vel,damageKind){
 const v=sim.aimAt(a,b,p,vel).multiplyScalar(vel);
 sim.shots.push({key:++sim.lastID,a,b,p,v,dmg,type:'pellet',damageKind,radius:.142,gravity:0,age:0,life:.48});
 sim.emit('auxShot',{a,pos:p.clone(),heavy:false,kind:damageKind})
}
export function auxiliaries(sim,a,c,dt,free,aligned){
 const b=a.target;
 for(const key of ['guardBeam','silo','gatling','headGun'])a[key]=Math.max(0,a[key]-dt);
 if(!free||!aligned||!c.fire||a.guard||c.assist||a.reload)a.charge=0;
 if(!free||!aligned)return;
 if(c.vulcan&&!a.headGun&&a.energy>2){
   pellet(sim,a,b,port(a,.34,7.1,1.42),9,162,'vulcan');a.headGun=.087;a.energy-=1.8;a.regenWait=.16
 }
 if(a.guard){
    if(broken(a,SHIELD)){if(c.ex)a.request='';return}
    if(c.fire&&!a.guardBeam&&a.energy>=15){
       const from=port(a,1.53,5.16,2.19);
       sim.cast(a,from,center(b),162,'shieldBeam',.45,.16);
       a.guardBeam=cycleTime(a,1.32);a.energy-=14;sim.emit('salute',{a,pos:from})
    }
    if(c.ex){
       a.request='';
       if(!a.silo){
         for(let i=0;i<4;i++){
           const p=port(a,1.7,5+i*.31,1.9);
           const v=V(10+i*6,12+i*4,27-i*6).applyAxisAngle(UP,a.yaw);
           sim.shots.push({key:++sim.lastID,a,b,p,v,dmg:66,type:'missile',radius:.36,age:0,life:3.1,track:true})
         }
         a.silo=cycleTime(a,6);sim.emit('ex',{a,pos:center(a),name:'盾载四联导弹'})
       }
    }
 }else if(c.assist&&c.fire){
    if(!a.gatling&&a.energy>=3){
       pellet(sim,a,b,port(a,-1.77,5.5,2.01),21,203,'gatling');a.gatling=.071;a.aim=.24;a.energy-=2.5;a.regenWait=.18
    }
 }else if(c.fire&&!a.reload&&a.mag){
    a.aim=.35;
    if(a.charge>0&&(a.charge+=dt)>=.7){
       const from=sim.muzzle(a);
       sim.cast(a,from,focusPoint(a,b,4.1),248,'charged',.588,.189);
       sim.emit('salute',{a,pos:from,final:true});
       a.charge=0;a.mag=Math.max(0,a.mag-3);a.cd=.29;a.recoilTime=.21;a.shots++;
       if(!a.mag)a.reload=a.st.reload
    }
 }
}
