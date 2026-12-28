import { rifleAt, coreAt, bladeRifleAt } from './thirtyTiming.js';
import {T,V,PI,TAU,group,sides,clamp,smoothstep} from './common.js';
import {sprite} from './geometry.js';
import {library} from './foundry.js';

const euler=new T.Euler(),q=new T.Quaternion(),aim=new T.Quaternion(),chest=new T.Quaternion();
const origin=V(),point=V(),target=V(),pole=V(),down=V(0,-1,0);
const suffix=s=>s<0?'R':'L';
const petals=['High','Outer','Low'];

// All three bores are drawn on the +Y axis. Stow points in the file are
// relative to Hull. Keep them on the moving breastplate even during a fall.
export function equip(r){
 const nodes=library('pilot_30th').nodes;
 const kit=r.pt={nodes,fins:[],guns:[]};
 function cradle(name,reach,s){
    const rest=nodes.get(name),barrelRoot=group(r.root);
    const offset=rest.position.clone().sub(nodes.get('pelvis').position).sub(nodes.get('chest').position);
    return {s,barrelRoot,tip:group(barrelRoot,0,reach,0),offset,rotation:rest.quaternion,travel:0}
 }
 for(const s of sides){
    kit.fins.push({s,pivot:group(r.body)});
    kit.guns.push(cradle('secondary'+suffix(s),3.79,s))
 }
 kit.main=cradle('cannon',4.09,0);
 kit.cannon=kit.main.barrelRoot;
 kit.flare=sprite(kit.main.tip,0,0,0,0xc968ff,1,0)
}

// Untwist the combat stance in the hangar. Use the exact neutral transforms
// from Blender, so joint lengths and stowed weapon angles have a single source.
export function park(r,t){
 const kit=r.pt;
 kit.parked??=Array.from(kit.nodes,([name,entry])=>[r.studio.links[name],entry]);
 r.cradle.position.setScalar(0);r.cradle.quaternion.identity();
 for(const [link,entry] of kit.parked){
    if(link===r.root)continue;
    link.position.copy(entry.position);link.quaternion.copy(entry.quaternion)
 }
 r.body.rotateX(.007*Math.sin(t*2.4));
 r.head.rotateY(.029*Math.sin(t*.97));
 for(const {gunRoot,blade} of r.arms)gunRoot.visible=blade.visible=false;
 for(const {exhaust,halo} of r.nozzles){exhaust.visible=false;halo.material.opacity=.18}
 for(const {contact,ankle} of r.legs)if(contact){
    contact.visible=true;
    r.root.worldToLocal(ankle.getWorldPosition(contact.position));
    contact.position.y=.025;contact.position.z+=.177
 }
 r.mat.userData.flash.value=kit.flare.material.opacity=0
}

// The twin guns can dock above the shoulders (salvo) or in the pilot's
// hands (gravity burst). The big cannon pivots about both receiver pins.
function shoulder(s){
 return pole.set(s*1.396,1.376,-.048).applyQuaternion(chest).add(origin)
}
const pin=1.66,palm=.705,gripHeight=1.15;
function deploy(g,w,a,overhead,dt,join,kick){
 // Finish the return stroke on an interrupted cast, including a cancelled lock.
 if(!w&&g.travel>0)w=Math.max(0,g.travel-dt*4.9);
 else if(w)g.overhead=overhead;
 g.travel=w;
 const item=g.barrelRoot,s=g.s;
 item.position.copy(g.offset).applyQuaternion(chest).add(origin);
 item.quaternion.copy(chest).multiply(g.rotation);
 if(!w)return;
 let forward;
 if(s&&g.overhead){
    point.set(s*1.617,2.136,-.35).applyQuaternion(chest).add(origin);
    point.z-=kick*.48;
    forward=1.54
 }else if(s){
    point.copy(shoulder(s));point.x+=s*.34;point.y-=1.31;point.z+=1.58;
    // Bring both receivers onto parallel tracks in front of the breastplate.
    const mid=shoulder(0);mid.x+=s*.46;mid.y-=.94;mid.z+=1.44;
    point.lerp(mid,join);point.z-=kick*.39;
    forward=1.04
 }else{
    point.copy(shoulder(0));point.y-=gripHeight-.18;point.z+=1.78-kick*.47;
    forward=pin
 }
 const lock=a.act?.lock;
 const d=lock&&a.p?target.subVectors(lock,a.p).applyAxisAngle(T.Object3D.DEFAULT_UP,-a.yaw).sub(point):null;
 const yaw=d?clamp(Math.atan2(d.x,d.z),-.61,.61):-s*.028;
 const elev=d?clamp(Math.atan2(d.y,Math.hypot(d.x,d.z)),-1.05,1.05):a.pitch||0;
 aim.setFromEuler(euler.set(PI*.5-elev,yaw,0,'YXZ'));
 point.add(pole.set(0,forward,0).applyQuaternion(aim));
 // Lift the breech above the horns before translating it forward. The
 // barrels drop into the firing line only after the rear caps clear the mask.
 const across=smoothstep(w,.17,.78),lift=smoothstep(w,0,.36),seat=smoothstep(w,.61,1);
 const y=T.MathUtils.lerp(item.position.y,s?9.33:10.91,lift);
 item.position.lerp(point,across);
 item.position.y=T.MathUtils.lerp(y,point.y,seat);
 if(s)item.position.x+=s*(g.overhead?.46:1.08)*Math.sin(PI*w);
 else item.position.z+=1.08*Math.sin(PI*seat);
 item.quaternion.slerp(aim,smoothstep(w,.26,.72))
}

// Two-link IK. Guide each elbow out and down, keeping the grip on the
// receiver's side rails while the cannon tracks an airborne target.
function grip(g,{s,arm,elbow,wrist},weight){
 const reach=-elbow.position.y,fore=-wrist.position.y;
 const gun=g.barrelRoot;
 if(g.s)point.set(-s*.237,-1.04,-.232);
 else point.set(s*palm,-pin,0);
 point.applyQuaternion(gun.quaternion).add(gun.position);
 point.sub(origin).applyQuaternion(q.copy(chest).invert()).sub(arm.position);
 const dist=clamp(point.length(),Math.abs(reach-fore)+.001,reach+fore-.001);
 const bend=Math.acos(clamp((dist*dist-reach**2-fore**2)/(2*reach*fore),-1,1));
 const fold=Math.atan2(fore*Math.sin(bend),reach+fore*Math.cos(bend));
 q.setFromUnitVectors(down,point.normalize());
 pole.set(s*.58,-1,-.38).applyQuaternion(aim.copy(q).invert());
 aim.setFromEuler(euler.set(fold,Math.atan2(-pole.x,-pole.z),0,'YXZ'));
 arm.quaternion.slerp(q.multiply(aim),weight);
 elbow.quaternion.slerp(q.setFromEuler(euler.set(-bend,0,0)),weight)
}

export function pose(r,a,t,dt){
 const kit=r.pt,h=a.act,main=h?.kind==='collapse',sword=h?.kind==='overdriveCut',combo=h?.over;
 const gravity=h?.kind==='gravity',time=h?.t||0;
 const recoil=at=>smoothstep(time,at,at+.064)*(1-smoothstep(time,at+.10,at+.33));
 const kick=main?recoil(coreAt):gravity?recoil(1.016):0;
 const join=gravity?smoothstep(time,.56,.91)*(1-smoothstep(time,1.275,1.47)):0;
 // Lift the centre piece, float it past the crest, then lower it into
 // both palms. Keep the muzzle steady during the missile and recoil beats.
 const raise=main?(smoothstep(time,.095,.48)*.64+smoothstep(time,.48,.788)*.36)*(1-smoothstep(time,1.73,2.138)):0;
 const set=main?smoothstep(h.t,.09,.47)*(1-smoothstep(h.t,1.64,2.09)):
    sword?smoothstep(h.t,0,.056):gravity?smoothstep(h.t,0,.262)*(1-smoothstep(h.t,1.31,1.59)):
    combo&&h.step===0?1-smoothstep(h.t,0,.18):0;
 if(main||gravity){
    const brace=main?raise:join;
    r.body.rotation.x+=.14*brace-.29*kick;
    r.body.rotation.y*=1-.91*brace;
    r.head.rotation.x-=.11*brace-.16*kick;
 }
 const shots=main?rifleAt:sword?bladeRifleAt:null;
 if(shots)r.body.rotation.y+=(recoil(shots[1])-recoil(shots[0]))*.058;
 chest.copy(r.hip.quaternion).multiply(r.body.quaternion);
 origin.copy(r.body.position).applyQuaternion(r.hip.quaternion).add(r.hip.position);
 deploy(kit.main,raise,a,main,dt,0,kick);
 for(const gun of kit.guns){
    const side=gun.s<0?0:1;
    const single=shots?recoil(shots[side]):gravity?recoil(side?.479:.29):0;
    deploy(gun,set,a,main||sword||combo,dt,join,kick+single);
 }
 const links=r.studio.links;
 links.chamber.position.y=kit.nodes.get('chamber').position.y+.16*raise-.43*kick*raise;
 for(const s of sides){
    const name='baffle'+suffix(s);
    links[name].quaternion.copy(kit.nodes.get(name).quaternion);
    links[name].rotateZ(-s*raise*(.16+.14*kick))
 }
 const energy=main?smoothstep(h.t,.72,1.135)*(1-smoothstep(h.t,1.19,1.48)):0;
 kit.flare.material.opacity=energy;
 kit.flare.scale.setScalar(.1+energy*(4.9+.41*Math.sin(t*105)));
 for(const s of sides){
    const end=suffix(s);
    r.studio.links['vanes'+end].rotateZ(-s*(.088*set+.037*Math.sin(3*t)+.076*(a.dash?1:0)));
    r.studio.links['petalHigh'+end].rotateZ(s*(.137*set-.079*r.studio.drive));
    r.studio.links['petalOuter'+end].rotateZ(s*(.157*set+.042*Math.sin(2.2*t)));
    r.studio.links['petalLow'+end].rotateZ(-s*.273*set)
 }
 for(const limb of r.arms){
   const {s,gunRoot,blade}=limb;
   if(main){
      const reach=smoothstep(raise,.28,.77)*(1-smoothstep(raise,.84,.99));
      limb.arm.rotateX(-.93*reach);limb.arm.rotateZ(s*.41*reach);
      limb.elbow.rotateX(-.52*reach);
      if(raise>.74)grip(kit.main,limb,smoothstep(raise,.74,.98))
   }
   if(h?.kind==='gravity'&&set>.74)grip(kit.guns[s<0?0:1],limb,smoothstep(set,.74,.98));
   if(s===1||kit.guns[0].travel>.01||kit.main.travel>.01||combo||sword)gunRoot.visible=false;
   if(combo&&h.step<2)blade.visible=true;
   if(combo&&h.step<2&&((h.step===0&&s<0)||(h.step===1&&s>0)))blade.rotation.set(-.69,0,-s*1.37);
   const grow=combo&&h.heavy&&s<0?smoothstep(h.t,0,.148)*(1-smoothstep(h.t,.276,.48)):0;
   blade.scale.set(1+2*grow,1+1.33*grow,1+2*grow)
 }
}
// Borrow the actual six wing plates for the wheel. Fly independent instances
// so distant plates never affect the body's bounds or its recovery pivot.
function plate(rig,parent,i){
 const name='petal'+petals[i%3]+(i<3?'R':'L');
 const source=rig.studio.links[name];
 const geo=rig.pt.nodes.get(name).geometry;
 const mesh=new T.Mesh(geo,rig.studio.material);
 parent.add(mesh);
 const dir=geo.boundingBox.getCenter(V()).normalize();
 const reach=geo.boundingBox.getSize(V()).length();
 const angle=(i%3)*TAU/3;
 const seat=V(Math.cos(angle),Math.sin(angle),0).multiplyScalar(.92);
 const along=V(Math.cos(angle+.87),Math.sin(angle+.87),0);
 return {source,mesh,seat,bind:new T.Quaternion().setFromUnitVectors(dir,along),scale:1.39/reach}
}
export function drawWheel(fx,d,m,t){
 const rig=fx.rigs.get(d.a.key)?.rig,hub=m.children[0];
 const home=point.set(d.wing*2.75,7,-1).applyAxisAngle(T.Object3D.DEFAULT_UP,d.a.yaw).add(d.a.p);
 const v=d.back?smoothstep(d.p.distanceTo(home),.5,14):1;
 if(!d.back&&m.assembled&&d.age<.20)m.retargeted=true;
 const u=m.retargeted?1:smoothstep(d.age,0,.2);
 if(u===1)m.assembled=true;
 const weight=u*v;
 hub.position.copy(d.p);hub.rotation.set(-1.1+.55*Math.cos(d.n*2.1+d.age*9),d.wing*.54*Math.sin(t*6),d.wing*d.age*28);
 hub.scale.setScalar(weight);
 if(rig?.pt){
    const parts=m.plates??=Array.from({length:3},(_,i)=>plate(rig,m,i+(d.wing>0?3:0)));
    (rig.pt.away??=[]).push(...(m.sockets??=parts.map(p=>p.source)));
    for(const {source,mesh,seat,bind,scale} of parts){
       source.visible=false;
       mesh.position.copy(seat).applyQuaternion(hub.quaternion).add(d.p);
       mesh.quaternion.copy(hub.quaternion).multiply(bind);
       mesh.scale.setScalar(T.MathUtils.lerp(1,scale,weight));
       if(weight<1){
          source.getWorldPosition(origin);
          source.getWorldQuaternion(q);
          mesh.position.lerp(origin,1-weight);
          mesh.quaternion.slerp(q,1-weight);
          mesh.position.y+=Math.sin(PI*weight)*1.71;
          const next=point.copy(mesh.position).lerp(d.p,.18);
          fx.beam(mesh.position,next,.092,0x29fafa);
          fx.glow(mesh.position,1.47,0x42ceff)
       }
    }
 }
 fx.wheel.add(d.p,1.78*weight,1.78*weight,1,0x19cfff,hub.quaternion,1.9);
 if(d.prev&&d.prev.distanceTo(d.p)<12)fx.rays.push({from:d.prev,to:d.p.clone(),t:0,d:.23,w:.195,c:0x29d9ff});
 d.prev=d.p.clone()
}
