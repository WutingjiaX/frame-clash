import {T,V,sat,UP,TAU} from './common.js';
import {centerOf} from './simulation/rules.js';
import {modules} from './modules.js';
import {feedPoint} from './auxiliary.js';
import {Mounted} from './moduleRig.js';

const white=0xfffbef,red=0xff5949;
const ringQ=new T.Quaternion().setFromUnitVectors(V(0,0,1),UP),q=new T.Quaternion();
const polar=(p,r,angle,y=0)=>p.clone().add(V(r*Math.cos(angle),y,r*Math.sin(angle)));
const arc=(fx,p,r,c,k=1,dir=ringQ)=>fx.wheel.add(p,r,r,r,c,dir,k);
const ray=(fx,from,to,w,c,d=.165)=>fx.rays.push({from:from.clone(),to:to.clone(),t:0,d,w,c});
const zoneWidths={E:11,F:11,G:10,H:18};
function sparkLine(fx,from,to,color,source=false){
 const length=from.distanceTo(to),count=Math.min(22,Math.max(4,Math.ceil(length/3.2)));
 for(let j=0;j<2;j++){
   let prev=from;
   for(let n=1;n<=count;n++){
     const spread=source&&n/count*length<8?.08:j?1.05:.73;
     const end=n===count?to:from.clone().lerp(to,n/count).addScaledVector(V().randomDirection(),spread);
     ray(fx,prev,end,j?.052:.11,color,j?.153:.112);prev=end
   }
 }
}
function flash(fx,e,port,pods,sim,m){
 const {id,stage,to}=e,from=e.pos||port,c=modules[id].color;
 if(stage==='prime'){
   fx.ring(port,1.26,c,.20,V(0,0,1).applyAxisAngle(UP,e.a.yaw));
   return
 }
 if(stage==='scrap'){
   fx.hit(to,c,.51);fx.ring(to,1.26,c,.17);fx.glow(to,1.82,c,1.28);return
 }
 if(stage==='burst'){
    const r=zoneWidths[id];
    if(id==='G'){
       const top=from.clone().addScaledVector(UP,162);
       fx.lightPaths.cast({a:e.a,from:top,to:from,kind:'module',width:2.1,duration:.29,contact:true},c);
       for(let j=0;j<6;j++)ray(fx,polar(top,5,j*TAU/6),polar(from,5,j*TAU/6),.23,c,.19)
    }
    if(id==='E'||id==='G')fx.boom(from,id==='G'?1.31:.88);
    if(id==='H')for(let j=0;j<28;j++)ray(fx,polar(from,2,j*TAU/28),polar(from,r*.81,j*TAU/28),.107,c,.192);
    if(id==='F')for(let j=0;j<26;j++)fx.chunk(polar(from,8,j),V(-Math.cos(j)*36,0,-Math.sin(j)*36),c,.14,.215);
    fx.ring(from,r,c,.46);fx.ring(from,r*.74,white,.268);
    fx.shine(from,c,560,8);return
 }
 if(stage==='heal'){
   fx.ring(to.clone().addScaledVector(UP,-1),3.8,c,.43);
   fx.glow(to,4.6,c,.94);
   for(let j=0;j<12;j++)fx.chunk(polar(to,2,j*.52,-2),V(0,12,0),c,.081,.31);
   return
 }
 if(stage==='jump'){
   const dir=to.clone().sub(from).normalize();
   for(let n=0;n<5;n++){
      const mid=from.clone().lerp(to,n*.25);
      fx.ring(mid,4.8,c,.24+n*.051,dir)
   }
   for(let j=0;j<7;j++)ray(fx,polar(from,1.81,j),polar(to,1.81,j),.064,c,.184);
   fx.shine(to,c,426,14);return
 }
 if(stage==='drop'){
   if(id==='E'||id==='J'){
     // The field is projected underfoot. No straight beam through the pilot.
     fx.ring(port,1.24,c,.22);
     const floor=to.clone().addScaledVector(UP,-.92);
     for(let i=0;i<3;i++)fx.ring(floor,1.18+i*.83,c,.23+i*.1)
   }else{
     const sky=id==='G';
     const path=pods.path(m.i,port,sky?port.clone().addScaledVector(UP,58):to);
     for(let j=1;j<path.length;j++)ray(fx,path[j-1],path[j],sky?.16:.12,c,sky?.23:.189);
     fx.ring(to,3.8,c,.4)
   }
 }else if(id==='M'){
   // The cell energises the blade. Sparks spread out of the contact scar,
   // including on a back-mounted capacitor or a lunging pile driver.
   const radial=from.clone().sub(to);radial.y=0;
   if(radial.lengthSq()<.01)radial.set(0,0,1);
   radial.normalize();
   const tangent=V(-radial.z,0,radial.x);
   for(const s of [-1,1]){
      const edge=to.clone().addScaledVector(tangent,s*1.47).addScaledVector(UP,s*.92);
      sparkLine(fx,from,edge,c);fx.glow(edge,.85,c,.85)
   }
   fx.ring(from,1.77,c,.17,radial);fx.shine(port,c,102,18)
 }else if(id==='D'||id==='X'){
   const path=e.pos?[from,to]:pods.path(m.i,from,to,sim.cover[e.wall],e.sight);
   for(let j=1;j<path.length;j++)sparkLine(fx,path[j-1],path[j],c,!e.pos);
   if(path.length===1)fx.hit(to,c,.64)
 }else if(to&&id!=='B'){
   const heavy=id==='C',tow=id==='A'&&m.phase==='tow'&&m.target;
   // The live cable already follows both endpoints in field().
   if(tow){fx.shine(port,c,183,15);fx.ring(port,1.5,c,.21,centerOf(tow).sub(port).normalize());return}
   const path=e.pos?[from,to]:pods.path(m.i,from,to,sim.cover[e.wall],e.sight);
   const contact=path.length>1?path.at(-1):to;
   const dir=(path[1]||to).clone().sub(from).normalize();
   // Respect an offset mount's actual route around the hull.
   if(path.length===2&&id!=='A'){
      fx.lightPaths.cast({a:e.a,from:path[0],to:contact,kind:'module',width:heavy?.84:.39,duration:heavy?.25:.152},c)
   }else for(let j=1;j<path.length;j++)ray(fx,path[j-1],path[j],heavy?.84:id==='A'?.16:.39,c,heavy?.25:.152);
   if(heavy){
      if(path.length>1)for(let i=0;i<7;i++)fx.ring(from.clone().lerp(contact,i/8),2.88,c,.177+i*.025,dir);
      fx.hit(contact,c,1.43,dir)
   }else if(path.length===1)fx.hit(to,c,.64);
   fx.ring(from,heavy?3.2:1.5,c,.21,dir)
 }else if(id!=='B'){
   fx.ring(centerOf(e.a),5,c,.43);
   if(id==='O')for(let i=0;i<15;i++)fx.chunk(centerOf(e.a),V().randomDirection().multiplyScalar(15),c,.24,.47,'metal',16)
 }
 fx.shine(from,c,id==='C'?618:183,15);fx.chunk(from,V(),c,id==='C'?5.3:2.1,.114,'flash')
}
// The pad stays readable under the pilot. Its physical core rises only as
// the feet clear it, and retracts continuously when another pilot steps in.
const markerLocal=V(),invMarker=new T.Matrix4();
function marker(fx,sim,at,t,beacon,c){
 const pool=beacon?fx.beacons:fx.mines,geometry=pool.mesh.geometry;
 if(!geometry.boundingBox)geometry.computeBoundingBox();
 const height=beacon?2.94:.97,size=beacon?.78:.96;
 // Reserve all of the rotating core's bounds while it rises. Long rear
 // racks can sweep over the pad even when both feet are well clear.
 const box=geometry.boundingBox;
 const span=height+size*Math.sqrt(3)*Math.max(box.max.length(),box.min.length());
 const core=at.clone().addScaledVector(UP,.09);
 let lift=1;
 for(const a of sim.actors)if(!a.dead){
   const dy=Math.max(0,a.p.y-at.y-3,at.y-a.p.y-8);
   const distance=Math.hypot(a.p.x-at.x,dy,a.p.z-at.z);
   lift=Math.min(lift,T.MathUtils.smoothstep(distance,4.8,7.9));
   if(!lift)break;
   const pods=fx.rigs.get(a.key)?.pods;
   if(!pods)continue; // A detached fin can be tens of metres from its owner.
   markerLocal.copy(core).applyMatrix4(invMarker.copy(pods.rig.root.matrixWorld).invert());
   for(const b of pods.body){
      if(b.max.y<markerLocal.y-span||b.min.y>markerLocal.y+span)continue;
      lift=Math.min(lift,sat((b.distanceToPoint(markerLocal)-.07)/span))
   }
 }
 core.y+=height*lift;
 const scale=lift*size;
 if(scale>.001)pool.add(core,scale,scale,scale,white,q.setFromAxisAngle(UP,t*(beacon?2.74:1.83)));
 const base=at.clone().addScaledVector(UP,.105);
 arc(fx,base,.84,c,1.27);arc(fx,base,1.19,c,.69);
 for(let i=0;i<4;i++){
    const heading=i*TAU/4+t*(beacon?1.2:-.86);
    fx.flares.segment(polar(base,.64,heading),polar(base,1.61,heading),.065,c,1.5)
 }
 return core
}
// All chassis must finish posing before a deployable checks their reach.
export function drawMarkers(fx,sim,t){
 for(const {at,beacon,c,glow} of fx.mxMarkers){
   const core=marker(fx,sim,at,t,beacon,c);
   if(beacon&&core.y>at.y+.34)fx.beam(at.clone().addScaledVector(UP,.31),core,.106,c);
   fx.glow(core,glow,c,beacon?1:1.2)
 }
 fx.mxMarkers.length=0
}
function field(fx,sim,a,m,t,port,pods){
 const p=m.point,d=modules[m.id],c=d.color,core=centerOf(a);
 const danger=sim.player.team===a.team?c:red;
 const u=m.left;
 if(m.flare)fx.glow(port,3.4*sat(m.flare*6),c,1.14);
 switch(m.phase){
 case 'assist':fx.glow(port,1.8,c,1);break;
 case 'wind':{
   const heat=sat(1-u/d.wind);
   fx.glow(port,.98+heat*3.41,c,1.2);
   if(m.id==='C'){
     let to=m.aim.clone().sub(port).normalize().multiplyScalar(d.range).add(port);
     const {cover,t:k}=sim.coverHit(port,to);if(cover&&!cover.breakable)to.lerpVectors(port,to,k);
     const pre=pods.path(m.i,port,to);
     if(pre.length>1)fx.flares.segment(port,pre[1],u>.36?.052:.113,u>.36?c:white,1.43);
     // Preserve the warning during a dorsal cannon's swing past the helmet.
     const mark=m.aim.distanceTo(port)<to.distanceTo(port)?m.aim:to;
     arc(fx,mark,2.83-heat*1.54,danger,1.26,fx.cameraQ);
     arc(fx,mark,.48,white,.77,fx.cameraQ);
     arc(fx,port,1.64-.9*heat,c,1,fx.cameraQ)
   }
   break
 }
 case 'tow':
   if(m.target&&!m.target.dead){
     const path=pods.path(m.i,port,centerOf(m.target));
     let length=0;
     for(let i=1;i<path.length;i++){
       fx.beam(path[i-1],path[i],.126,c);length+=path[i].distanceTo(path[i-1])
     }
     for(let j=0;j<4;j++){
        let d=((j/4+3*t)%1)*length;
        for(let i=path.length-1;i>0;i--){
           const end=path[i],start=path[i-1],span=end.distanceTo(start);
           if(d>span){d-=span;continue}
           const axis=end.clone().sub(start).normalize();
           arc(fx,end.clone().lerp(start,d/Math.max(.001,span)),.47,c,1,q.setFromUnitVectors(V(0,0,1),axis));break
        }
     }
   }break;
 case 'mine':{
   const armed=u<7,blink=(Math.sin(t*16)+1)*.5;
   fx.mxMarkers.push({at:p.clone().addScaledVector(UP,-1.06),beacon:false,c:danger,glow:1.71+blink});
   arc(fx,p,armed?8:8*sat((7.35-u)/.35),danger,.41+blink*.37);break
 }
 case 'well':{
   const rad=17*sat((1.8-u)*9)*(.76+.24*sat(u*6));arc(fx,p,rad,danger,.86);
   for(let k=0;k<3;k++){
     const r=rad*(1-((k/3+t*1.36)%1)*.91);
     arc(fx,p,r,c,.68+.255*k,q.setFromUnitVectors(V(0,0,1),V(.26*Math.sin(t+k),1,.17*Math.cos(t-k)).normalize()))
   }
   for(let k=0;k<28;k++){
     const r=rad*(1-(t*.7+k*.216)%1),angle=t*3.65+k*2.41;
     fx.flares.segment(polar(p,r,angle,Math.sin(k)*2),polar(p,r*.84,angle+.229,Math.sin(k)*1.94),.073,c,1.6)
   }
   fx.glow(p,5.1,c);arc(fx,p,1.65,c,1.35,fx.cameraQ);break
 }
 case 'sky':{
   const hot=u<1.32,pre=sat((u-.67)/.65);
   arc(fx,p,10,danger,1.4);arc(fx,p,hot?.4+9.45*pre:12.3,hot?white:danger,1.34);
   for(let j=0;j<8;j++){
     const ang=j*Math.PI/4+(hot?0:t),at=polar(p,10,ang);
     fx.flares.segment(at,polar(p,hot?7:11.3,ang),.113,danger,1.71);
     if(hot)fx.flares.segment(at,polar(p,10,ang,6*(1-pre)),.069,danger,1.6)
   }
   fx.flares.segment(p,p.clone().addScaledVector(UP,98),hot?.145:.063,danger,1.76);
   if(pre>0&&hot)fx.glow(p.clone().addScaledVector(UP,pre*85),6.7,c,1.6);
   break
 }
 case 'mark':{
   const at=p.clone().addScaledVector(UP,.31);
   arc(fx,at,2.5,danger);arc(fx,at,1.6,c);
   fx.mxMarkers.push({at:p,beacon:true,c,glow:2.1});
   if(a===sim.player)for(let j=0;j<3;j++)arc(fx,at.clone().addScaledVector(UP,3*((j/3+t)%1)),1.7,c,.69);break
 }
 case 'mirror':case 'shell':{
   const n=m.id==='I'?6:9;
   for(let j=0;j<n;j++){
     const theta=j*TAU/n+t*1.74,pt=polar(core,3.94,theta);
     const norm=V(Math.cos(theta),.1,Math.sin(theta));
     arc(fx,pt,m.id==='I'?2.27:1.54,c,.82,q.setFromUnitVectors(V(0,0,1),norm))
   }
   for(const h of [-2.23,2.23])arc(fx,core.clone().addScaledVector(UP,h),3.74,c,.83);break
 }
 case 'chaff':
   for(let j=0;j<39;j++){
     const r=4+8*((t*1.7+j*.173)%1),theta=t*2+j*2.399,h=4*Math.cos(j*1.72);
     fx.flares.segment(polar(core,r,theta,h),polar(core,r+.36,theta+.031,h+.12),.083,j%3?c:white,1.72)
   }
   arc(fx,core,12,c,.57);break;
 case 'repair':{
   // Bend the feed above the two chassis and let the pulses follow the
   // live recipient between repair ticks, including a mid-cycle swap.
   const b=m.target;
   const linked=b&&!b.dead&&a.p.distanceTo(b.p)<=36&&!sim.coverHit(core,centerOf(b),.12).cover;
   const nodes=[core];
   if(linked){
     const end=centerOf(b,5.7),d=end.distanceTo(port);
     let prev=port;
     for(let i=1;i<=13;i++){
       const v=i/13;
       const pt=port.clone().lerp(end,v).addScaledVector(UP,4*v*(1-v)*(2.48+Math.min(5,d*.184)));
       const wave=1-((v+u*2)%1);
       fx.flares.segment(prev,pt,.095+.069*wave,c,1.65);
       if(wave>.83)fx.beam(prev,pt,.129,c,.83);
       prev=pt
     }
     nodes.push(centerOf(b))
   }
   for(const v of nodes){
     const h=-3.4+6.5*(1-(u*2%1));
     arc(fx,v.clone().addScaledVector(UP,h),3.51,c,1.21);
     arc(fx,v.clone().addScaledVector(UP,h-.31),3.46,c,.49);
     for(let i=0;i<5;i++){
        const theta=t*1.03+i*TAU/5,pt=polar(v,3.58,theta,h*.51);
        const r=V(-Math.sin(theta),0,Math.cos(theta));
        fx.flares.segment(pt.clone().addScaledVector(UP,-.41),pt.clone().addScaledVector(UP,.41),.103,c,2.1);
        fx.flares.segment(pt.clone().addScaledVector(r,-.39),pt.clone().addScaledVector(r,.39),.103,c,2.1)
     }
   }
   break
 }
 }
}
// Resolve launch points only after this frame's chassis, weapon and pole IK.
// On a remote client a complete firing event can arrive between two poses.
export function drawModules(fx,rec,sim,a,t,dt){
 const rack=a.rack;
 if(!rack)return;
 const pods=rec.pods??=new Mounted(rec.rig);
 pods.set(rack.code);
 const events=fx.mxEvents.filter(e=>e.a===a);
 for(const e of events){
   const p=pods.items[e.slot];
   if(p&&e.to&&!e.pos&&['fire','drop'].includes(e.stage)&&'ACDFUXZ'.includes(e.id)){
     p.focus.copy(e.sight||e.to);p.heat=.142
   }
 }
 pods.update(t,a.hitStop?0:dt,a,sim);
 for(const m of rack.cells)if(m){
   const pt=pods.port(m.i)||feedPoint(sim,a,m.i);
   if(m.phase||m.flare)field(fx,sim,a,m,t,pt,pods);
   for(const e of events)if(e.slot===m.i)flash(fx,e,pt,pods,sim,m)
 }
}
