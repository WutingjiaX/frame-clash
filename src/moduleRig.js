import {CLERK,PT30,MARK42} from './content/roster.js';
import {T,group,V,UP,clamp,sat,damp} from './common.js';
import {mountBranch,prop,library} from './foundry.js';
import {curves} from './studioRig.js';
import {modules,inventory,stock} from './modules.js';
import {trajectory} from './modulePath.js';

const tracks=inventory.flatMap(d=>['Deploy'+d.id,'Kick'+d.id]);
const tmp=V(),tip=V(),look=V(),rootSpace=new T.Matrix4(),local=new T.Matrix4(),instance=new T.Matrix4();
const ext=new T.Box3(),delta=V(),normal=V(),front=V(0,0,1);
const skins=new Map();
function light(id){
 if(!skins.has(id)){
   const m=new T.MeshBasicMaterial({color:modules[id].color,transparent:true,opacity:.65,
     blending:T.AdditiveBlending,toneMapped:false,depthWrite:false});
   m.userData.shared=true;skins.set(id,m)
 }
 return skins.get(id)
}
export class Pod{
 constructor(parent,id){
   this.id=id;
   const k='MX'+id,lib=library('modules');
   this.name=k;this.link=mountBranch(parent,'modules',k);
   this.link.position.set(0,0,0);
   this.muzzle=this.link.getObjectByName(k+'Muzzle');
   this.slide=this.link.getObjectByName(k+'Slide');
   this.solids=[];this.nodes={};
   this.link.traverse(o=>{if(o.isMesh){this.nodes[o.name]=o;this.solids.push(o)}});
   const actions=curves(lib,tracks);
   this.deploy=actions['Deploy'+id];this.recoil=actions['Kick'+id];
   this.out=0;this.pop=0;this.box=new T.Box3();this.relative=new T.Box3();
   this.direction=V(0,0,1)
 }
 pose(out,kick=1){
   this.slide.position.set(0,0,0);
   for(const ts of [this.deploy,this.recoil])for(const {id,field,fn,len} of ts){
     const value=fn.evaluate(sat(ts===this.deploy?out:kick)*len);
     if(field==='position')this.nodes[id].position.add(tmp.fromArray(value));
     else this.nodes[id].quaternion.fromArray(value)
   }
 }
 destroy(){this.link.removeFromParent()}
}

// x,y,z of the shoulder rails and the height and setback of the dorsal rail.
// The frames have different silhouettes, even before adding an imported skin.
const rails=[
 [2.92,6.74,.63,5.31,-2.25], [3.38,6.95,.85,5.4,-2.87], [3.31,6.64,1.1,5.1,-1.57],
 [2.82,6.77,1.08,5.42,-3.16], [2.01,6.41,.29,5.2,-1.69], [2.77,5.52,.15,4.5,-1.76],
 [3.12,6.83,1.35,5.27,-2.84]
];
const brackets=[['pauldronL','pauldronR','chest'],['pauldronL','pauldronR','backpack'],['Hoodie','Hoodie','Head']];
const plate=(rig,i)=>brackets[rig.nu?1:rig.id===CLERK?2:0][i];
const shell=o=>o.isMesh&&o.geometry?.attributes?.position&&!o.isSprite&&
 (Array.isArray(o.material)?o.material.some(m=>m.visible&&(!m.transparent||m.opacity>.74)):o.material?.visible&&(!o.material.transparent||o.material.opacity>.74)&&o.material.blending!==T.AdditiveBlending);
function visible(o,root){
 for(;o!==root;o=o.parent)if(!o?.visible)return false;
 return true
}
// Reuse the per-link local boxes. Instanced fins use the live drawn matrices,
// including leaf deployment. Particle planes, trails and the floor are omitted.
const parts=new WeakMap();
// Long fins, rifles and shields have a large amount of empty space in a
// single bounding box. Each triangle belongs to exactly one rigid sub-box.
function partitions(g){
 if(parts.has(g))return parts.get(g);
 const {position}=g.attributes,index=g.index?.array;
 const result=[],span=g.boundingBox.getSize(V()),length=Math.max(span.x,span.y,span.z);
 if(length<1.32||position.count<110||position.count>130000){
   result.push(g.boundingBox)
 }else{
   const slices=length>4?4:2;
   const min=g.boundingBox.min,grid=[],a=V(),b=V(),c=V();
   const bins=['x','y','z'].map(k=>span[k]>.925?Math.max(2,Math.round(slices*span[k]/length)):1);
   const cell=(k,j)=>Math.min(bins[j]-1,Math.floor((a[k]+b[k]+c[k]-3*min[k])*bins[j]/Math.max(1e-6,span[k]*3)));
   for(let i=0;i+2<(index?.length??position.count);i+=3){
     a.fromBufferAttribute(position,index?index[i]:i);
     b.fromBufferAttribute(position,index?index[i+1]:i+1);
     c.fromBufferAttribute(position,index?index[i+2]:i+2);
     const key=cell('x',0)+5*cell('y',1)+25*cell('z',2);
     const box=grid[key]??=new T.Box3();box.expandByPoint(a);box.expandByPoint(b);box.expandByPoint(c)
   }
   for(const box of grid)if(box)result.push(box)
 }
 parts.set(g,result);return result
}
function collect(rig){
 const records=[];
 rig.root.traverse(o=>{
   if(!shell(o))return;
   const g=o.geometry;
   if(!g.boundingBox)g.computeBoundingBox();
   for(let j=0;j<(o.isInstancedMesh?o.count:1);j++){
     records.push({o,idx:j,bounds:new T.Box3(),matrix:new T.Matrix4(),local:g.boundingBox,
       pieces:partitions(g).map(base=>({base,box:new T.Box3()}))})
   }
 });
 return records
}
function snapAnchor(record,target){
 const {o,matrix}=record,pts=o.geometry.attributes.position;
 // Cache an actual vertex on the forward/outboard skin, not a corner of its box.
 let best=Infinity,attach=V();
 for(let j=0;j<pts.count;j++){
   const d=tmp.fromBufferAttribute(pts,j).applyMatrix4(matrix).distanceToSquared(target);
   if(d<best){best=d;attach.fromBufferAttribute(pts,j)}
 }
 return attach
}
// Keep a small spatial index per shared rigid mesh. The surface contact
// moves with the animation, but the triangles inside each link do not.
const surfaces=new WeakMap(),a0=V(),a1=V(),a2=V(),sample=V(),beam=new T.Ray(),probeRay=new T.Ray(),occluder=V(),invLink=new T.Matrix4();
function surface(g){
 if(surfaces.has(g))return surfaces.get(g);
 const attr=g.attributes.position,index=g.index?.array;
 const result=[],min=g.boundingBox.min,span=g.boundingBox.getSize(V());
 const cells=attr.count>20000?10:attr.count>4000?6:attr.count>550?3:1;
 const tile=(k)=>Math.max(0,Math.min(cells-1,Math.floor(((a0[k]+a1[k]+a2[k])/3-min[k])*cells/Math.max(.0001,span[k]))));
 for(let i=0;i+2<(index?.length??attr.count);i+=3){
   const u=index?index[i]:i,v=index?index[i+1]:i+1,w=index?index[i+2]:i+2;
   a0.fromBufferAttribute(attr,u);a1.fromBufferAttribute(attr,v);a2.fromBufferAttribute(attr,w);
   const key=tile('x')+cells*(tile('y')+cells*tile('z'));
   const cell=result[key]??={box:new T.Box3(),indices:[]};
   cell.box.expandByPoint(a0);cell.box.expandByPoint(a1);cell.box.expandByPoint(a2);
   cell.indices.push(u,v,w)
 }
 const tiles=result.filter(Boolean);surfaces.set(g,tiles);return tiles
}
// Seat on the first surface between the moving clevis and the anchor. A
// stowed bazooka, wing or shield can temporarily cover the shoulder socket.
function seat(p,tip,bounds){
 let best=p.localPort.distanceToSquared(tip);
 if(best<.032)return;
 beam.set(tip,normal.subVectors(p.localPort,tip).normalize());
 for(const r of bounds){
   if(r.bounds.isEmpty()||!beam.intersectsBox(r.bounds)||r.bounds.distanceToPoint(tip)**2>=best)continue;
   const g=r.o.geometry,attr=g.attributes.position;
   if(r.o.isSkinnedMesh||attr.count>130000)continue;
   probeRay.copy(beam).applyMatrix4(invLink.copy(r.matrix).invert());
   for(const {box,indices} of surface(g)){
     if(!probeRay.intersectsBox(box))continue;
     for(let j=0;j<indices.length;j+=3){
       a0.fromBufferAttribute(attr,indices[j]);a1.fromBufferAttribute(attr,indices[j+1]);a2.fromBufferAttribute(attr,indices[j+2]);
       if(!probeRay.intersectTriangle(a0,a1,a2,false,sample))continue;
       occluder.copy(sample).applyMatrix4(r.matrix);
       const d=occluder.distanceToSquared(tip);
       if(d<best){p.localPort.copy(occluder);best=d}
     }
   }
 }
}
function link(shaft,start,end,width){
 normal.subVectors(end,start);
 shaft.position.copy(start);shaft.scale.set(width,normal.length(),width);
 shaft.quaternion.setFromUnitVectors(UP,normal.normalize())
}
const stepPoint=V(),closest=V(),localTarget=V(),gunRay=new T.Ray(),crossing=V();
function obstructed(body,start,target){
 const length=start.distanceTo(target);
 gunRay.set(start,normal.subVectors(target,start).normalize());
 for(const box of body){
   if(gunRay.intersectBox(box,crossing)&&crossing.distanceTo(start)<Math.min(13,length))return true
 }
 return false
}
const contactPoints=[];
for(let layer=0;layer<10;layer++){
 const r=[.24,.51,.89,1.28,1.72,2.21,2.76,3.23,3.64,4.05][layer];
 const n=[16,30,46,62,78,90,102,146,186,191][layer];
 for(let j=0;j<n;j++){
   const angle=j*2.399963,y=(j+.5)*2/n-1,flat=Math.sqrt(1-y*y);
   contactPoints.push(V(flat*Math.cos(angle),y,flat*Math.sin(angle)).multiplyScalar(r))
 }
}
function openAt(p,body,point,a,sim,root){
 probe.copy(p.relative).translate(point);
 if(obstacle(a,sim,ext.copy(probe).applyMatrix4(root.matrixWorld)))return false;
 for(const b of body)if(b.intersectsBox(probe))return false;
 return true
}
// Consider the last accepted position too. A wall must not cause a hard
// jump just because a perpendicular escape was cheaper for one frame.
function approach(p,body,dt,drive,a,sim,root){
 const pos=p.link.position;
 if(!p.primed||dt<=0)return;
 const rate=p.i===2&&drive>.04?59:26;
 stepPoint.copy(pos).sub(p.previous).clampLength(0,rate*dt).add(p.previous);
 if(stepPoint.distanceToSquared(pos)<.00001)return;
 let min=Infinity;
 if(openAt(p,body,pos,a,sim,root)){
   closest.copy(pos);min=pos.distanceToSquared(stepPoint)
 }
 const candidate=(k,s,base)=>{
   option.copy(base);sweep(p,body,option,k,s);
   if(sim){
      const height=obstacle(a,sim,ext.copy(probe).applyMatrix4(root.matrixWorld));
      if(height){
         if(k!=='y'||s===-1)return;
         option.y+=height;sweep(p,body,option,'y',1);
         if(obstacle(a,sim,ext.copy(probe).applyMatrix4(root.matrixWorld)))return
      }
   }
   const cost=option.distanceToSquared(stepPoint)+option.distanceTo(pos)*.029;
   if(cost<min){min=cost;closest.copy(option)}
 };
 for(const base of [stepPoint,p.previous]){
    candidate('y',1,base);
    if(min<.015)break;
    candidate('x',1,base);candidate('x',-1,base);candidate('y',-1,base);
    candidate('z',1,base);candidate('z',-1,base)
 }
 if(min>.155){
    // Only at tight corners, also try a diagonal slide between two planes.
    for(const offset of contactPoints){
       if(offset.lengthSq()>=min)break;
       option.addVectors(stepPoint,offset);
       if(!openAt(p,body,option,a,sim,root))continue;
       const cost=offset.lengthSq()+option.distanceTo(pos)*.029;
       if(cost<min){min=cost;closest.copy(option)}
    }
 }
 if(min<Infinity)pos.copy(closest)
}
const probe=new T.Box3(),center=V(),option=V(),choice=V(),predicted=V(),fold=V();
function sweep(p,body,pos,k,s){
 const box=probe.copy(p.relative).translate(pos);
 for(let j=0;j<=body.length;j++){
   let bump=-1;
   for(const b of body)if(b.intersectsBox(box))bump=Math.max(bump,s>0?b.max[k]-box.min[k]:box.max[k]-b.min[k]);
   if(bump<0)break;
   const off=s*(bump+.032);
   pos[k]+=off;box.min[k]+=off;box.max[k]+=off
 }
}
// Prefer a short shoulder riser over a lateral extension in front of the
// lock reticle. Candidate positions are scored against the previous pose as
// well as the hardpoint so a wing passing a corner does not flip the rail.
function resolve(p,body,dt,drive,a,sim,root){
 const pos=p.link.position,s=p.i===1?-1:1;
 const dorsal=p.i===2;
 const active=dorsal&&drive>.74;
 center.copy(pos);
 if(!p.primed)p.last.copy(pos);
 predicted.copy(p.last).lerp(center,1-Math.exp(-dt*(active?35:14)));
 let best=Infinity;
 const consider=(k,dir,base,cost=0)=>{
    option.copy(base);
    sweep(p,body,option,k,dir);
    if(sim&&obstacle(a,sim,ext.copy(probe).applyMatrix4(root.matrixWorld)))return;
    const tall=dorsal?0:Math.max(0,option.y-7.72);
    const score=option.distanceToSquared(center)+.77*option.distanceToSquared(predicted)+cost+3*tall*tall;
    if(score<best){best=score;choice.copy(option)}
 };
 for(const base of [center,predicted]){
   if(dorsal&&!active)consider('z',-1,base);
   else{
     consider('y',1,base);
     if(!dorsal){
       consider('x',s,base);
       // Clear extended louvres forward, without leaping ahead of a live gun.
       if(base.z<2)consider('z',1,base,1.19)
     }
   }
 }
 if(sim&&(best===Infinity||best>6)){
   // Next to a tall wall, fold toward the free space in front or behind
   // the shoulder before attempting a vertical lift over the wall.
   const pivot=V();
   for(const dy of [0,1.28,-1.18]){
      for(let n=0;n<12;n++){
         const angle=n*1.963495,reach=1.06+Math.floor(n/4)*1.29;
         pivot.set(Math.cos(angle)*reach,dy,Math.sin(angle)*reach).add(center);
         if(dorsal&&pivot.z>0&&!active)continue;
         consider('y',1,pivot,.23)
      }
   }
 }
 // Beside a tower the outer shoulder can sit completely behind the wall
 // plane. Fold inboard along the fore/aft rail, never through the tower.
 if(sim&&best>6){
   for(const x of [s*1.27,s*.56,0,-s*.62]){
     for(const z of [center.z,.16,2.52,-2.11,3.64,-3.2]){
       fold.set(x,center.y,z);
       consider('y',1,fold,.15);
       consider('z',z<0?-1:1,fold,.25)
     }
   }
 }
 if(best<Infinity){
   center.copy(choice);
   if(p.primed){
      const follow=1-Math.exp(-dt*(drive>.1?33:13));
      predicted.copy(p.last).lerp(center,follow);
      best=Infinity;
      if(dorsal&&!active)consider('z',-1,predicted);
      else{
        consider('y',1,predicted);
        if(!dorsal){consider('x',s,predicted);consider('z',1,predicted)}
      }
      if(best===Infinity)choice.copy(center)
   }
   pos.copy(choice)
 }else{
   // Last resort at a double corner. Lift from the centreline to the
   // clearance height of the actual roof, accounting for flight altitude.
   pos.set(0,8.1,0);
   sweep(p,body,pos,'y',1);
   for(let n=0;sim&&n<=sim.cover.length+sim.actors.length;n++){
      const lift=obstacle(a,sim,ext.copy(probe).applyMatrix4(root.matrixWorld));
      if(!lift)break;
      pos.y+=lift;sweep(p,body,pos,'y',1)
   }
 }
 approach(p,body,dt,drive,a,sim,root);
 p.box.copy(p.relative).translate(pos);
 p.link.visible=!obstacle(a,sim,ext.copy(p.box).applyMatrix4(root.matrixWorld));
 if(p.link.visible){p.last.copy(pos);p.primed=true}
}
function bound(p){
 p.link.updateWorldMatrix(false,true);p.relative.makeEmpty();
 for(const o of p.solids){
   local.multiplyMatrices(rootSpace,o.matrixWorld);
   p.relative.union(ext.copy(o.geometry.boundingBox).applyMatrix4(local))
 }
 p.relative.translate(delta.copy(p.link.position).negate()).expandByScalar(.084)
}
function obstacle(a,sim,world){
 if(!sim)return false;
 if(world.min.y<.07)return .09-world.min.y;
 for(const c of sim.cover)if(c.alive&&world.min.y<c.h+.06&&world.min.x<c.right&&world.max.x>c.left&&world.min.z<c.far&&world.max.z>c.near)return c.h+.089-world.min.y;
 for(const q of sim.actors)if(q!==a&&!q.dead){
   const v=q.p;
   if(world.min.y<v.y+7.5&&world.max.y>v.y&&world.min.x<v.x+1.94&&world.max.x>v.x-1.94&&world.min.z<v.z+1.94&&world.max.z>v.z-1.94)return v.y+7.57-world.min.y
 }
 return false
}

// A hive rocket first clears its moving launch tube, then blends into the
// simulation trajectory. Check the rotated missile, including wings and tail,
// against the shooter's final armour and the other loaded pods.
const payload={relative:new T.Box3()},launch=V(),exit=V(),optimum=V(),boostScale=V(.706,.714,.706);
function exitLane(pods,world,orientation,geometry,sim,a){
 const matrix=pods.rig.root.matrixWorld;
 rootSpace.copy(matrix).invert();
 local.compose(world,orientation,boostScale).premultiply(rootSpace);
 launch.setFromMatrixPosition(local);
 if(!geometry.boundingBox)geometry.computeBoundingBox();
 payload.relative.copy(geometry.boundingBox).applyMatrix4(local).expandByScalar(.022);
 if(!pods.body.some(b=>b.intersectsBox(payload.relative)))return world;
 payload.relative.translate(delta.copy(launch).negate());
 let best=Infinity;
 for(const [axis,sign] of [['y',1],['z',1],['x',1],['x',-1],['z',-1],['y',-1]]){
   exit.copy(launch);sweep(payload,pods.body,exit,axis,sign);
   const cost=exit.distanceToSquared(launch);
   if(cost>=best||obstacle(a,sim,ext.copy(probe).applyMatrix4(matrix)))continue;
   best=cost;optimum.copy(exit)
 }
 if(best>.09)for(const offset of contactPoints){
    if(offset.lengthSq()>=best)break;
    exit.copy(launch).add(offset);
    if(!openAt(payload,pods.body,exit,a,sim,pods.rig.root))continue;
    best=offset.lengthSq();optimum.copy(exit)
 }
 if(best<Infinity)return world.copy(optimum).applyMatrix4(matrix);
 exit.copy(launch);sweep(payload,pods.body,exit,'y',1);
 return world.copy(exit).applyMatrix4(matrix)
}
export class Mounted{
 constructor(rig){
   this.rig=rig;this.bounds=collect(rig);
   this.frame=group(rig.root);this.frame.name='MX • magnetic rails';
   this.code=stock;this.items=[null,null,null];this.body=[];
   this.profile=rig.custom?[3.19,6.05,.32,5.37,-1.7]:rails[rig.id]||rails[0]
 }
 set(code){
   if(code===this.code)return;
   this.code=code;
   for(let i=0;i<3;i++){
     const id=code[i],old=this.items[i];
     if(old?.id===id)continue;
     if(old){old.destroy();old.hardware.removeFromParent()}
     if(!modules[id]){this.items[i]=null;continue}
     const p=this.items[i]=new Pod(this.frame,id);
     p.i=i;p.hardware=group(this.frame);p.drive=0;
     p.socket=prop(p.hardware,'modules','Coupler');
     p.damper=prop(p.hardware,'modules','Damper');
     p.joint=prop(p.hardware,'modules','Clevis');
     p.line=prop(p.hardware,'modules','Flux',0,0,0,light(id),false);
     p.rail=this.bounds.find(({o})=>o.name.startsWith(plate(this.rig,i)))||null;
     p.last=V();p.previous=V();p.localPort=V();p.primed=false;p.focus=V();p.heat=0
   }
 }
 update(t,dt,a=null,sim=null,preview=-1){
   if(this.code===stock)return;
   const root=this.rig.root,body=this.body;
   root.updateWorldMatrix(true,true);rootSpace.copy(root.matrixWorld).invert();
   body.length=0;
   for(const r of this.bounds){
      const {o,idx,bounds,matrix}=r;
      if(!visible(o,root)||o.isInstancedMesh&&o.count<=idx){bounds.makeEmpty();continue}
      matrix.multiplyMatrices(rootSpace,o.matrixWorld);
      if(o.isInstancedMesh){o.getMatrixAt(idx,instance);matrix.multiply(instance)}
      if(this.rig.form&&r.local!==o.geometry.boundingBox){
         r.local=o.geometry.boundingBox;
         r.pieces=partitions(o.geometry).map(base=>({base,box:new T.Box3()}))
      }
      bounds.copy(r.local).applyMatrix4(matrix);
      if(bounds.isEmpty())continue;
      for(const part of r.pieces)body.push(part.box.copy(part.base).applyMatrix4(matrix))
   }
   this.solidCount=body.length;
   const yawDelta=sim&&this.yaw!=null?this.yaw-a.yaw:0;
   this.yaw=sim?a.yaw:null;
   for(const p of this.items)if(p){
      const i=p.i,s=i===2?0:i===0?1:-1,m=a?.rack?.cells[i];
      const [x,y,z,low,back]=this.profile;
      const hover=t*2.36+i*1.94;
      const inspecting=i===preview,show=inspecting?(.5-.5*Math.cos(t*2.8)):0;
      const burn=m?.flare>0,live=m?.phase==='assist'||m?.phase==='wind'||m?.phase==='swarm'||m?.phase==='tow';
      if(m?.aim&&!p.heat)p.focus.copy(m.aim);
      if(m?.phase==='tow'&&m.target)p.focus.copy(m.target.p).y+=4;
      if(p.heat>0)p.heat=Math.max(0,p.heat-dt);
      const fire=live||burn||p.heat>0;
      const charge=m?.phase==='wind'?sat(1-m.left/modules[p.id].wind):0;
      const open=inspecting?.34+.66*show:live?Math.min(1,.18+charge*1.55):fire?1:m?.phase?.length?.68:.02;
      p.out=damp(p.out,open,fire?32:12,dt);
      // The deployment track and the targeting pivot need separate clocks.
      // Preload during windup, then drive the doors open under recoil.
      if(live&&m.phase!=='wind'||burn)p.out=damp(p.out,1,35,dt);
      p.pose(p.out,burn?1-m.flare/.24:1);
      // A correction from the host may rotate the hull by a quarter turn
      // in a single frame. Preserve world bearing at a wall during recovery.
      if(p.primed&&sim&&Math.cos(yawDelta)<.89&&!openAt(p,body,p.last,a,sim,root)){
         option.copy(p.last).applyAxisAngle(UP,yawDelta);
         if(!obstacle(a,sim,ext.copy(p.relative).translate(option).applyMatrix4(root.matrixWorld)))p.last.copy(option)
      }
      p.previous.copy(p.last);
      const aim=fire&&'ABCDFUXZ'.includes(p.id)&&(p.heat>0||m?.aim||m?.phase==='tow');
      const pos=p.link.position;
      const driveTarget=aim?(burn||p.heat>0||m.phase!=='wind'?1:sat(charge*1.8)):inspecting?show*.74:0;
      p.drive=damp(p.drive,driveTarget,aim?42:9,dt);
      if(aim&&(burn||p.heat>0))p.drive=damp(p.drive,1,26,dt);
      const rise=p.drive;
      if(s){
        const kick=a?.sprinting||a?.dash||a?.act?.kind==='orbit';
        pos.set(s*(x+rise*.24),y+.16*p.out+(kick?.16:0),z+.6*rise);
        if(p.rail&&!p.rail.bounds.isEmpty()){
           const home=p.rail.bounds.getCenter(tmp);
           pos.x+=clamp(home.x-s*1.85,-.31,.31);
           pos.y+=clamp(home.y-(this.rig.id===CLERK?3.6:5.88),-.71,.41);
           pos.z+=clamp(home.z-.15,-.66,.61)
        }
      }else{
        const top=this.rig.id===PT30?12.43:this.rig.id===CLERK?10.62:9.76;
        const up=sat(rise/.7),swing=sat((rise-.51)/.49);
        pos.set(0,top*up+low*(1-up),back+(2.17-back)*swing)
      }
      if(aim)look.copy(p.focus).applyMatrix4(rootSpace).sub(pos).normalize();
      else if(!s)look.set(0,.985-.56*rise,.277+.55*rise).normalize();
      else{
         const tilt=('ACM'.includes(p.id)?.57:.263)*(1-.87*rise);
         look.set(s*(.25+.03*Math.sin(hover)),Math.sin(tilt),Math.cos(tilt)).normalize()
      }
      p.direction.lerp(look,!p.primed||burn||p.heat>0?1:1-Math.exp(-dt*(fire?24:10))).normalize();
      if(p.direction.lengthSq()<.5)p.direction.copy(front);
      const scale=(this.rig.id===MARK42?.73:this.rig.id===CLERK?.77:.823)*(i===2?.97:1);
      p.link.scale.setScalar(scale);
      const bank=s*(.18+.09*p.out);
      p.link.quaternion.setFromUnitVectors(front,p.direction);p.link.rotateZ(bank);
      bound(p);
      // On Hi-ν the left shoulder (screen right from the front) sits
      // behind the shield's swept edge. Place the whole rotated pod clear
      // of both faces before resolving walls and the other mounts. Starting
      // inside this corner made the solver alternate between X and Z.
      if(this.rig.nu && i===0 && p.rail?.o.name.startsWith(plate(this.rig,i)) && !p.rail.bounds.isEmpty()){
         const edge=p.rail.bounds.max;
         pos.x=Math.max(pos.x,edge.x-p.relative.min.x+.032+rise*.24);
         pos.z=Math.max(pos.z,edge.z-p.relative.min.z+.14+rise*.6)
      }
      resolve(p,body,dt,rise,a,sim,root);
      // Re-aim from the solved pivot, then confirm the fully extended sleeve.
      if(aim&&p.link.visible){
        localTarget.copy(p.focus).applyMatrix4(rootSpace);
        const needLane=burn||charge>.58||m?.phase==='swarm'||p.heat>0;
        if(needLane&&obstructed(body,pos,localTarget)){
           const d=V().subVectors(localTarget,pos).normalize(),lane=pos.clone();
           // A straight penetrator cannot bend around the far shoulder.
           // Use the remaining mounting travel only when a short offset fails.
           const straight=p.id==='C';
           let nearest=straight?6.41**2:4.9;
           for(const offset of contactPoints){
              if(offset.lengthSq()>=nearest)break;
              option.addVectors(lane,offset);
              if(!openAt(p,body,option,a,sim,root)||obstructed(body,option,localTarget))continue;
              nearest=offset.lengthSq();pos.copy(option)
           }
           for(const axis of [UP,front,V(s||1,0,0),V(-(s||1),0,0),d]){
              for(let j=1;j<=(straight?20:7);j++){
                 option.copy(lane).addScaledVector(axis,.32*j);
                 if(option.distanceToSquared(lane)>=nearest)break;
                 probe.copy(p.relative).translate(option);
                 if(body.some(b=>b.intersectsBox(probe))||obstacle(a,sim,ext.copy(probe).applyMatrix4(root.matrixWorld)))continue;
                 if(obstructed(body,option,localTarget))continue;
                 nearest=option.distanceToSquared(lane);pos.copy(option);break
              }
           }
           p.box.copy(p.relative).translate(pos)
        }
        for(let tries=0;tries<3;tries++){
           look.copy(p.focus).applyMatrix4(rootSpace).sub(pos).normalize();
           if(look.lengthSq()<.99||look.dot(p.direction)>.999995)break;
           p.direction.copy(look);
           p.link.quaternion.setFromUnitVectors(front,p.direction);p.link.rotateZ(bank);
           bound(p);
           p.box.copy(p.relative).translate(pos);
           if(body.some(b=>b.intersectsBox(p.box))||obstacle(a,sim,ext.copy(p.box).applyMatrix4(root.matrixWorld))){
              resolve(p,body,dt,rise,a,sim,root)
           }else break
        }
        // The animated muzzle can be off-axis from the gimbal. Check it
        // after the last aim correction, including the tail of the windup.
        if(needLane){
           localTarget.copy(p.focus).applyMatrix4(rootSpace);
           const exit=p.muzzle.getWorldPosition(tmp).applyMatrix4(rootSpace);
           if(obstructed(body,exit,localTarget)){
              const muzzle=exit.clone(),candidate=V();
              for(const offset of contactPoints){
                 option.addVectors(pos,offset);
                 if(!openAt(p,body,option,a,sim,root))continue;
                 if(obstructed(body,candidate.addVectors(muzzle,offset),localTarget))continue;
                 pos.copy(option);
                 p.box.copy(p.relative).translate(pos);
                 break
              }
           }
        }
        p.last.copy(pos)
      }
      if(p.link.visible)body.push(p.box);
      p.link.updateWorldMatrix(false,true);
      if(!p.rail||p.rail.bounds.isEmpty()){
         const valid=this.bounds.filter(b=>!b.bounds.isEmpty());
         p.rail=valid.sort((u,v)=>u.bounds.distanceToPoint(pos)-v.bounds.distanceToPoint(pos))[0];p.anchor=null
      }
      p.hardware.visible=!!(p.rail&&p.link.visible);
      if(p.hardware.visible){
        p.anchor??=snapAnchor(p.rail,pos);
        p.localPort.copy(p.anchor).applyMatrix4(p.rail.matrix);
        tip.set(0,-.442,-.307).applyMatrix4(p.link.matrix);
        seat(p,tip,this.bounds);
        p.socket.position.copy(p.localPort);
        p.socket.quaternion.setFromUnitVectors(UP,normal.subVectors(tip,p.localPort).normalize());
        const span=p.localPort.distanceTo(tip);
        p.joint.position.copy(tip);p.joint.quaternion.copy(p.link.quaternion);
        const tether=span>2.61||p.drive>.48;
        p.coupling=damp(p.coupling??1,tether?0:1,tether?28:15,dt);
        const attach=Math.min(span,.58+Math.min(2.03,span)*p.coupling);
        p.damper.visible=span>.19;
        tmp.copy(p.localPort).lerp(tip,attach/Math.max(.001,span));
        link(p.damper,p.localPort,tmp,1);
        p.line.visible=span>attach;
        if(p.line.visible)link(p.line,tmp,tip,.033+.016*p.out)
      }
   }
 }
 missile(s,dir,rotation,geometry,sim){
   const p=this.items[s.port],age=s.age;
   if(!p?.link.visible||s.a.dead||s.p.distanceToSquared(s.a.p)>441)return s.p;
   const world=s.p.clone(),mount=this.rig.root.matrixWorld;
   if(age<.18){
     const exit=p.muzzle.getWorldPosition(V());
     const launch=p.direction.clone().transformDirection(mount);
     const t=T.MathUtils.smoothstep(age,.022,.18);
     // Start at the actual tip and retain the yaw of the tube on ejection.
     world.copy(exit).addScaledVector(launch,age*52+.33).lerp(s.p,t);
     dir.lerp(launch,1-t).normalize();rotation.setFromUnitVectors(UP,dir)
   }
   return exitLane(this,world,rotation,geometry,sim,s.a)
 }
 path(i,port,to,wall,sight){return trajectory(this,i,port,to,wall,sight)}
 port(i){const p=this.items[i];return p?.link.visible?p.muzzle.getWorldPosition(V()):null}
 destroy(){this.frame.removeFromParent();this.items.length=this.bounds.length=this.body.length=0}
}
export function fitModules(owner,code,t,dt,actor=null,sim=null,preview=-1){
 if(!code||code===stock){
   if(owner.pods){owner.pods.destroy();owner.pods=null}
   return
 }
 const pods=owner.pods??=new Mounted(owner.rig);
 pods.set(code);pods.update(t,dt,actor,sim,preview)
}
