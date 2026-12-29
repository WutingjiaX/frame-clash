import {controller} from './unicorn.js';
import {startProtection} from './simulation/ultimate.js';
import {ignition,fireRay} from './beamClash.js';
import {sfBeam} from './freedomLight.js';
import {V,TAU,clamp} from './common.js';
import {centerOf,forward,right,canAim} from './simulation/rules.js';
import {broken,SHIELD,MOUNT,tracking} from './wear.js';
const alive=b=>b&&!b.dead&&b.hp>0;
const range=(a,b)=>a.p.distanceTo(b.p);
export function resetFreedom(a){
   a.mountKick=a.rail=a.railPose=a.join=a.sniper=a.headGun=a.wings=a.volleyTime=0;
   a.pods=[];a.multi=a.fullBurst=false
}
function targets(sim,a,b,split){
   const all=[b];
   if(split){
      all.push(...sim.opponents(a));
      if(sim.armada)for(const ship of sim.escortsFor(a))all.push(ship.ports[0].hp?ship.ports[0]:ship.ports[3])
   }
   return [...new Set(all)].filter(q=>alive(q)&&q.team!==a.team&&range(a,q)<=Math.min(191,q.port?Infinity:tracking(a))).slice(0,8)
}
function muzzle(a,x,y,z){
   return centerOf(a,y+z*Math.sin(a.pitch)).addScaledVector(right(a.yaw),-x).addScaledVector(forward(a.yaw),z*Math.cos(a.pitch))
}
// One collision query per physical emitter. Use distinct channels for the
// simultaneous rays so that two muzzles never share a cached beam.
function ray(sim,a,from,to,damage,kind,width,duration,index,last=false){
   const color=sfBeam(kind,index);
   const origin=centerOf(a,5);
   if(index<5&&sim.coverHit(origin,from,.09).cover)from=origin;
   const dir=to.clone().sub(from).normalize();
   const hit=sim.collide(from,from.clone().addScaledVector(dir,221),a.team,width*.72);
   fireRay(sim,{a,from:from.clone(),to:hit.point.clone(),kind,width,duration,index,color,contact:hit.t<1},hit,damage,dir,last)
}
// Mounted weapons must also end the previous rifle follow-through on a cancel.
function lowerRifles(a){
   a.aim=a.join=a.sniper=a.recoilTime=a.recoil=0
}
export function launch(sim,a,b){
   lowerRifles(a);
   a.multi=false;a.volleyTime=0;a.wings=10;
   a.pods=Array.from({length:broken(a,MOUNT)?6:8},(_,i)=>({
      i,b,p:muzzle(a,i%2?2:-2,6.8,-1.82),age:0,clock:.66+.15*(i>>1),flash:0
   }))
}
function podShot(sim,a,p,b,focused){
   if(!alive(b)||p.p.distanceTo(b.p)>185)return;
   p.flash=.16;
   ray(sim,a,p.p,centerOf(b).addScaledVector(b.v,.027),focused?26:12,'dragoon',.23,.117,p.i+5)
}
export function pods(sim,a,dt){
   if(a.dead){a.pods=[];a.wings=0;return}
   const full=a.act?.kind==='ult',b=a.target;
   if(!full){
      if(a.fullBurst){a.fullBurst=false;a.wings=.45}
      a.wings=Math.max(0,a.wings-dt)
   }
   if(!a.pods.length)return;
   const jack=!full&&controller(sim,a);
   if(jack)a.wings=Math.max(a.wings,.55);
   const list=targets(sim,a,b,a.multi||full&&a.act.split);
   for(const p of a.pods){
      p.age+=dt;p.flash=Math.max(0,p.flash-dt);
      const q=jack?a:list[p.i%list.length];
      if(q)p.b=q;
      const theta=p.i*TAU/8+sim.t*.91;
      const recall=!full&&a.wings<=.45;
      let dest=muzzle(a,p.i%2?2:-2,6.8,-1.7);
      if(full)dest=muzzle(a,(p.i%2?1:-1)*(5+2.33*(p.i>>1)),8+Math.cos((p.i>>1)*1.01)*5,-2);
      else if(!recall&&q){
         dest=centerOf(q,6.4+4*Math.sin(theta*3)).add(V(Math.sin(theta)*19,0,Math.cos(theta)*19));
         dest.y=clamp(dest.y,3,66)
      }
      const d=p.p.distanceTo(dest);
      p.p.lerp(dest,Math.min(1,dt*(recall?540:full?230:162)/Math.max(.001,d),dt*12));
      if(full||recall||!q)continue;
      p.clock-=dt*(a.awake?1.4:1);
      if(p.clock<=0&&d<14){podShot(sim,jack||a,p,q,false);p.clock=1.46}
   }
   if(!a.wings&&!full)a.pods=[]
}
export function auxiliary(sim,a,b,c,dt,free,aligned){
   a.mountKick=Math.max(0,(a.mountKick||0)-dt/.145);
   for(const key of ['rail','railPose','sniper','headGun'])a[key]=Math.max(0,a[key]-dt);
   if(a.pods.length&&a.wings>9.52&&c.subHeld&&a.wings<9.77)a.multi=true;
   if(!free||!aligned||!alive(b)||a.reload||!c.fire||a.guard){a.join=0}
   else if(a.join){
      a.join+=dt;
      if(a.join>=.72){
         a.join=0;
         if(a.mag>=3){
            a.mag-=3;a.cd=.34;a.aim=.51;a.sniper=.255;a.recoilTime=.19;
            if(!a.mag)a.reload=a.st.reload;
            const from=muzzle(a,0,5.91,7);
            sim.emit('beamStart',{a,pos:from,kind:'longRifle'});
            ray(sim,a,from,centerOf(b),308,'longRifle',.63,.215,0);
            a.kick.addScaledVector(forward(a.yaw),-5)
         }
      }
   }
   if(!free||!aligned||!alive(b))return;
   if(c.sub&&a.wings>.5&&a.wings<9.42&&range(a,b)<190){
      for(const p of a.pods)podShot(sim,a,p,b,true);
      a.wings=.445;a.request=''
   }
   if(a.guard&&c.fire&&!a.cd&&a.mag&&!a.reload&&!broken(a,SHIELD)){
      a.gunSide=1;sim.shoot(a,b,range(a,b),a.st);a.join=0;a.aim=.42
   }
   if(c.vulcan&&!a.headGun&&!a.hot&&a.energy>=2&&range(a,b)<70){
      a.energy-=2;a.headGun=.089;
      ray(sim,a,muzzle(a,.24,7.51,.77),sim.aimPoint(a,b,a.p,366),13,'vulcan',.093,.067,0)
   }
}
export function rail(a,b){
   a.request='';a.rail=a.st.railCD;a.railPose=.86;lowerRifles(a);
   a.act={kind:'xiphias',t:0,len:.74,tick:0,target:b,lock:centerOf(b)}
}
export function abdomen(a,b){
   a.act={kind:'calidus',t:0,len:1.42,tick:0,target:b,lock:centerOf(b)};
   lowerRifles(a)
}
export function burst(sim,a,b){
   if(!a.pods.length)launch(sim,a,b);
   a.act={kind:'ult',t:0,len:4,tick:0,target:b,lock:centerOf(b),split:false};
   a.fullBurst=true;a.multi=false;a.wings=4;a.sub=Math.max(a.sub,6);a.aim=4;a.brace=3.45;startProtection(a)
}
export function action(sim,a,h,c){
   const {target:b,t,tick:i}=h,valid=alive(b)&&canAim(a,b);
   if(h.kind==='ult'){
      if(t>=.28&&t<.52&&c.assist)h.split=true;
      if(t<1.32&&valid)h.lock.copy(centerOf(b));
      if(t>=ignition.burst+i*.295&&i<7){
         const list=targets(sim,a,b,h.split);
         if(!i)sim.emit('beamStart',{a,pos:centerOf(a),big:true});
         for(let k=0;k<5+a.pods.length;k++){
            if(k===4&&(h.coreLost||a.beamBind))continue;
            const pod=a.pods[k-5],side=k%2?1:-1;
            const from=pod?pod.p:k===4?muzzle(a,0,5.66,.98):k<2?sim.muzzle(a,side):muzzle(a,side*.94,4.51,3.72);
            const q=list[k%list.length];
            const aim=q?centerOf(q):h.lock.clone();
            if(pod){pod.flash=.25;if(q)pod.b=q}
            ray(sim,a,from,aim,(k===4?68:k<4?23:10)*(h.split&&list.length>1?.86:1),'ult',
                k===4?1.22:k<4?.47:.31,.31,k,i===6&&k===4)
         }
         a.recoilTime=.154;h.tick++
      }
      a.wings=Math.max(.45,h.len-t);
      if(t>=h.len){a.fullBurst=false;a.wings=.44;a.recovery=.28}
   }else{
      const waist=h.kind==='xiphias',next=waist?.29+i*.117:ignition.calidus+i*.119;
      if(valid&&t<next-.069)h.lock.copy(centerOf(b)).addScaledVector(b.v,.067);
      if(i<(waist?2:8)&&t>=next){
         const from=waist?muzzle(a,i?.94:-.94,4.51,3.72):muzzle(a,0,5.66,.98);
         if(!i)sim.emit('beamStart',{a,pos:from,kind:h.kind});
         ray(sim,a,from,h.lock,waist?158:69,h.kind,waist?.32:.91,waist?.16:.141,waist?2+i:4);
         a.kick.addScaledVector(forward(a.yaw),waist?-4:-1.5);
         a.mountKick=1;h.tick++
      }
   }
   if(t>=h.len)a.act=null
}
