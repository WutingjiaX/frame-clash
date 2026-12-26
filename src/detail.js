import {MeshoptSimplifier as reducer} from 'meshoptimizer/simplifier';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {supportsLevels} from './render/levels.js';
import {T,V} from './common.js';

// Share the LOD across all instances. Never modify the library mesh used by
// the hangar, hit volumes, animation sockets or the other quality tiers.
const variants=new WeakMap();
const hardware=new Set(['cockpit','fleet','armada','port','terrain','dock','chronicle','odessa','reentry']);
const skip=/Far|Meteor|Markings|Fjord|Mesa|IceRange|Bank|Suit|Sleeve|Glass|Window|Display|Screen|Sea|Ground|Rock|Cloud/;
export const detailReady=reducer.supported?reducer.ready.catch(()=>null):Promise.resolve();

function reduced(base){
 const {index,attributes:{position}}=base;
 if(!reducer.supported||index.count<1200||position.isInterleavedBufferAttribute||!(position.array instanceof Float32Array))return base;
 const [indices]=reducer.simplify(index.array,position.array,3,3*Math.floor(index.count*.105),.012);
 if(indices.length<60||indices.length>=index.count*.94)return base;
 const g=new T.BufferGeometry();
 for(const [name,a] of Object.entries(base.attributes))g.setAttribute(name,a);
 g.setIndex(new T.BufferAttribute(indices,1));
 return g
}

// Seat fittings in the plane of the largest hard surfaces. A triangle's
// incircle bounds the footprint even on narrow, tapered armour panels.
function fittings(base,kit){
 const {index,attributes:{position:p,normal:n,finish:f}}=base;
 const limit=kit==='cockpit'?112:kit==='armada'?52:kit==='fleet'?36:24;
 const R=base.boundingSphere.radius;
 const a=V(),b=V(),c=V(),axis=V(),up=V(),normal=V(),origin=V(),temp=V();
 const sites=[];
 for(let i=0;i<index.count;i+=3){
   const x=index.getX(i),y=index.getX(i+1),z=index.getX(i+2);
   if(f.getZ(x)>.01||f.getW(x)<.28)continue;
   a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);c.fromBufferAttribute(p,z);
   const A=b.distanceTo(c),B=c.distanceTo(a),C=a.distanceTo(b),perimeter=A+B+C;
   if(perimeter<R*.076)continue;
   axis.subVectors(b,a);up.subVectors(c,a);normal.crossVectors(axis,up);
   const r=normal.length()/perimeter;
   if(r<R*.009||normal.normalize().dot(temp.fromBufferAttribute(n,x))<.985||
      normal.dot(temp.fromBufferAttribute(n,y))<.985||normal.dot(temp.fromBufferAttribute(n,z))<.985)continue;
   axis.copy(A>=B&&A>=C?c:B>=C?a:b).sub(A>=B&&A>=C?b:B>=C?c:a).normalize();
   origin.copy(a).multiplyScalar(A).addScaledVector(b,B).addScaledVector(c,C).multiplyScalar(1/perimeter);
   sites.push({r,center:origin.clone(),tangent:axis.clone(),face:normal.clone()})
 }
 if(!sites.length)return base;
 sites.sort((a,b)=>b.r-a.r);
 const data={position:[],normal:[],finish:[],color:[],uv:[]},idx=[];
 const dark=[.012,.022,.038],steel=[.21,.27,.33],rim=[.088,.125,.164];
 function quad(x,y,z,w,h,color,nx=0,ny=0,nz=1){
   const j=data.position.length/3;
   for(const [s,t] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     temp.copy(origin).addScaledVector(axis,x+w*s).addScaledVector(up,y+h*t).addScaledVector(normal,z);
     temp.toArray(data.position,data.position.length);
     temp.copy(normal).multiplyScalar(nz).addScaledVector(axis,nx).addScaledVector(up,ny).normalize().toArray(data.normal,data.normal.length);
     data.color.push(...color);data.finish.push(.34,.78,0,.89);data.uv.push((s+1)/2,(t+1)/2)
   }
   idx.push(j,j+1,j+2,j,j+2,j+3)
 }
 for(const {r,center,tangent,face} of sites.slice(0,limit)){
   origin.copy(center);axis.copy(tangent);normal.copy(face);up.crossVectors(normal,axis);
   const unit=Math.min(r,R*.045);
   if(r>R*.027&&kit!=='cockpit'){
     // Recessed radiator with five sloping vanes and opposing bright lips.
     quad(0,0,.018*unit,.81*unit,.5*unit,rim);
     quad(0,0,.027*unit,.74*unit,.43*unit,dark);
     for(let i=-2;i<=2;i++){
       const y=i*.164*unit;
       quad(0,y,.053*unit,.69*unit,.049*unit,steel,0,-.74);
       quad(0,y+.055*unit,.056*unit,.69*unit,.012*unit,rim,0,.6)
     }
   }else{
     // Recessed hex socket with a chamfer, washer and screwdriver slot.
     const size=unit*.37,j=data.position.length/3;
     for(const [radius,height,slope,paint] of [[1,.01,1,dark],[.83,.21,.7,rim],[.66,.21,0,steel],[.49,.09,-1,dark],[0,.09,0,dark]]){
       for(let i=0;i<6;i++){
         const u=Math.cos(i*Math.PI/3),v=Math.sin(i*Math.PI/3);
         temp.copy(origin).addScaledVector(axis,u*size*radius).addScaledVector(up,v*size*radius).addScaledVector(normal,size*height).toArray(data.position,data.position.length);
         temp.copy(normal).addScaledVector(axis,u*slope).addScaledVector(up,v*slope).normalize().toArray(data.normal,data.normal.length);
         data.color.push(...paint);data.finish.push(.28,.81,0,.93);data.uv.push(.5+u*.5,.5+v*.5)
       }
     }
     for(let k=0;k<4;k++)for(let i=0;i<6;i++){
       const u=j+k*6+i,v=j+k*6+(i+1)%6;
       idx.push(u,v,u+6);if(k<3)idx.push(u+6,v,v+6)
     }
     quad(0,0,.12*size,.34*size,.065*size,steel)
   }
 }
 const g=new T.BufferGeometry();g.setIndex(idx);
 for(const [name,attr] of Object.entries(base.attributes)){
    if(!data[name]||attr.array.constructor!==Float32Array)return base;
    g.setAttribute(name,new T.Float32BufferAttribute(data[name],attr.itemSize))
 }
 return mergeGeometries([base,g])||base
}

export function sceneDetail(root,quality){
 if(!root)return;
 root.traverse(o=>{
   if(!o.isMesh||supportsLevels(o.geometry)||!o.geometry?.userData.shared||!o.geometry.attributes.finish)return;
   const g=o.geometry;
   let entry=variants.get(g);
   if(!entry){
      entry={1:g};variants.set(g,entry)
   }
   if(!entry[quality]){
      const base=entry[1],kit=base.userData.foundry;
      let next=base;
      if(quality===0)next=reduced(base);
      else if(hardware.has(kit)&&!skip.test(base.name))next=fittings(base,kit);
      if(next!==base){
         next.name=base.name;next.userData={...base.userData};
         next.computeBoundingBox();next.computeBoundingSphere();variants.set(next,entry)
      }
      entry[quality]=next
   }
   o.geometry=entry[quality]
 })
}
