import {MARK42} from './content/roster.js';
import {T,V,clamp,rand} from './common.js';
import {prop} from './foundry.js';
import {SENSOR,SHIELD,WEAPON,LEGS,DRIVE,broken} from './wear.js';

const forward=V(0,0,1);
const surfaces=new WeakMap();
function scarMaterial(source,point,radius){
   // The geometry, texture atlas and base material may be shared by four
   // identical units. Only this particular plate gets a replacement shader.
   const m=source.clone(),severity={value:0},glow={value:0};
   m.userData.shared=false;
   m.customProgramCacheKey=()=>source.customProgramCacheKey()+'-ablation-1';
   m.onBeforeCompile=sh=>{
      source.onBeforeCompile(sh);
      sh.uniforms.ablation={value:new T.Vector4(point.x,point.y,point.z,1/radius)};
      sh.uniforms.erosion=severity;sh.uniforms.heat=glow;
      sh.fragmentShader=`uniform vec4 ablation;
         uniform float erosion,heat;
         ${sh.fragmentShader}`.replace('#include <opaque_fragment>',`
         vec3 scar=(vPanel-ablation.xyz)*ablation.w;
         vec2 sheet=scar.xy+scar.zy*vec2(.731,.353);
         vec4 chips=texture2D(nuCoat,sheet*.374);
         float mottled=.51*chips.a+.53*chips.b;
         float crack=abs(sin(dot(sheet,vec2(7.88,-6.41))+sin(sheet.x*2.7)*2.+mottled*4.));
         float edge=length(scar)+mottled*.37+.054*crack;
         float burnt=1.-smoothstep(.42,1.19+erosion*.61,edge);
         vec3 oxide=mix(vec3(.014,.017,.021),vec3(.224,.133,.093),pow(mottled,3.));
         outgoingLight=mix(outgoingLight,oxide,burnt*min(1.,erosion*1.61));
         outgoingLight*=1.-erosion*.234;
         float line=(1.-smoothstep(.001,.117,crack))*burnt;
         if(erosion>.999){
            if(edge<.745)discard;
            float rim=1.-smoothstep(.0,.121,edge-.745);
            outgoingLight+=vec3(1.,.16,.018)*(.29+heat)*(rim*1.73+line*.67);
         }else outgoingLight+=vec3(.26,.24,.21)*line*erosion;
         #include <opaque_fragment>`)
   };
   return {m,severity,glow}
}

// Work in the mesh's own coordinates, not the rest pose. The bearing stays
// seated as the forearm twists and during a knockdown or roll.
function fit(mesh,direction){
   const g=mesh.geometry;
   let map=surfaces.get(g);if(!map)surfaces.set(g,map=new Map());
   const key=direction.toArray().join(',');
   if(map.has(key))return map.get(key);
   if(!g.boundingBox)g.computeBoundingBox();
   const box=g.boundingBox,size=box.getSize(V()),point=box.getCenter(V()),normal=direction.normalize();
   const origin=point.clone().addScaledVector(normal,size.length()+.24);
   const ray=new T.Ray(origin,normal.clone().negate());
   const attr=g.attributes.position,indices=g.index,v=V(),w=V(),z=V(),hit=V();
   const read=(p,i)=>p.fromBufferAttribute(attr,indices?indices.getX(i):i);
   let dist=Infinity;
   for(let i=0;i<(indices?.count??attr.count);i+=3){
      if(!ray.intersectTriangle(read(v,i),read(w,i+1),read(z,i+2),false,hit))continue;
      const d=origin.distanceToSquared(hit);
      if(d<dist){dist=d;point.copy(hit)}
   }
   if(!isFinite(dist))point.addScaledVector(normal,Math.min(size.x,size.y,size.z)*.4);
   const median=size.toArray().sort((a,b)=>a-b)[1],radius=clamp(median*.52,.19,.89);
   const data={point,normal,radius};
   map.set(key,data);return data
}
function anchorList(rig,a,i){
   const n=rig.motion?.nodes||rig.studio?.links||rig.parts||{};
   if(a.desk){
      const p=rig.links||{};
      return [[p[['Seat','Coffee','Keyboard','Casters','Seat'][i]]||rig.root,V(0,0,1)]]
   }
   const left=i===SHIELD,side=left?'L':'R',s=left?1:-1;
   if(i===SENSOR)return [[n.head,V(.54,.08,.81)]];
   if(i===SHIELD||i===WEAPON)return [[n['pauldron'+side]||n['upperArm'+side],V(s,.22,-.33)],[n['forearm'+side],V(.79*s,0,.53)]];
   if(i===LEGS)return [[n[a.partSide<0?'shinR':'shinL'],V(a.partSide*.71,0,.72)]];
   if(i===DRIVE)return [[n.backpack||(a.id===MARK42?n.chest:n.jetR)||n.chest,V(.18,0,-1)]];
   return [[n.binderR||n.rackR,V(-.76,.13,-.86)],[n.binderL||n.rackL,V(.76,.13,-.86)]]
}
function scar(rig,a,i){
   const plates=[];
   let source;
   for(const [frame,dir] of anchorList(rig,a,i)){
      if(!frame)continue;
      source??=frame;
      if(a.desk||rig.custom)continue;
      const mesh=frame.children.find(o=>o.isMesh&&o.name.endsWith('-plating'));
      if(!mesh||!mesh.geometry.attributes.finish)continue;
      const {point,normal,radius}=fit(mesh,dir);
      const original=mesh.material,skin=scarMaterial(original,point,radius);
      mesh.material=skin.m;
      const insert=prop(mesh,'armada','Actuator');
      insert.position.copy(point).addScaledVector(normal,-radius*.168);
      insert.scale.setScalar(radius);insert.quaternion.setFromUnitVectors(forward,normal);
      insert.visible=false;
      plates.push({mesh,original,insert,...skin})
   }
   let marker;
   if(a.desk&&source&&!rig.custom){
      marker=new T.Object3D();source.add(marker);
      marker.position.set(...[[.45,1.89,-.92],[0,.25,0],[0,.05,.03],[.52,.44,.58],[0,.87,-1]][i])
   }
   return {plates,marker,source:plates[0]?.insert||marker||source||rig.root,burn:0,next:0,live:false}
}
function clean(state){
   state.marker?.removeFromParent();
   for(const {mesh,original,insert,m} of state.plates){
      mesh.material=original;insert.removeFromParent();m.dispose()
   }
}
export function releaseWear(rec){
   if(rec.scars){for(const s of rec.scars.values())clean(s);rec.scars.clear()}
}

export function rupture(fx,e){
   const p=e.pos;
   fx.shine(p,0xff632a,550,8);
   fx.hit(p,0xffcb68,1.38);
   fx.ring(p,5.74,0xff843a,.246,e.dir);
   for(let i=0;i<14;i++){
      const v=V().randomDirection().multiplyScalar(rand(6,18));v.y+=3;
      fx.chunk(p,v,i%3?0xffb45e:0xeeefff,.056,rand(.2,.58),'spark',20)
   }
   for(let i=0;i<5;i++)fx.chunk(p,V().randomDirection().multiplyScalar(10),0x1f1c1b,rand(.88,1.4),rand(.36,.82),'smoke',-5)
}
function tearFree(fx,a,i,rig,point){
   if(a.desk){
      for(let j=0;j<11;j++)fx.chunk(point,V().randomDirection().multiplyScalar(8),0xffffff,.327,1.23,'paper',8);
      return
   }
   const side=i===SHIELD?1:i===WEAPON?-1:a.partSide;
   const push=V(side*6.6,4,-2).applyAxisAngle(V(0,1,0),a.yaw);
   if(i===SHIELD&&rig.buckler){
      const m=rig.buckler.children.find(o=>o.name==='shield-plating');
      if(m){
         m.updateWorldMatrix(true,false);
         const plate=new T.Mesh(m.geometry,m.material);
         plate.userData.shared=true;m.matrixWorld.decompose(plate.position,plate.quaternion,plate.scale);
         fx.root.add(plate);
         fx.debris.add(plate.position,push.clone().addScaledVector(a.motion?.velocity||a.v,.59),0xffffff,1,2.26,true,plate)
      }
   }
   for(let j=0;j<7;j++){
      const v=V().randomDirection().multiplyScalar(rand(2,8)).add(push).addScaledVector(a.v,.48);
      fx.chunk(point,v,0xffffff,j?.425:.92,rand(.8,1.39),'plate',23)
   }
}
export function drawWear(fx,rec,a,t,dt){
   if(!a.wear)return;
   const rig=rec.rig,states=rec.scars??=new Map();
   if(rig.buckler)rig.buckler.visible=!broken(a,SHIELD);
   if(rig.eye)rig.eye.visible=!broken(a,SENSOR)||Math.sin(t*36)>.85;
   for(let i=0;i<a.wear.length;i++){
      const value=a.wear[i];
      let s=states.get(i);
      if(value<290){
         if(s){clean(s);states.delete(i)}
         continue
      }
      if(!s){s=scar(rig,a,i);states.set(i,s)}
      const open=value===1000;
      for(const p of s.plates){
         p.severity.value=value*.001;p.insert.visible=open;p.glow.value=s.burn
      }
      if(!open){s.live=false;continue}
      const position=s.source.getWorldPosition(V());
      if(!s.live){
         s.live=true;s.burn=1.35;
         tearFree(fx,a,i,rig,position)
      }
      s.burn=Math.max(0,s.burn-dt*.53);s.next-=dt;
      const pulse=Math.sin(t*12.7+i*3)+Math.sin(t*42.9+a.key);
      const hot=!!(s.burn>.45||i===DRIVE&&a.sprinting);
      if(!a.desk)fx.glow(position,.91+s.burn,0xff4604,.6+.41*s.burn);
      if(!a.desk&&pulse>.57){
         // Both electrodes follow the exposed joint, even during a roll.
         const axis=V(.45,.12,.23).applyQuaternion(s.source.getWorldQuaternion(new T.Quaternion()));
         let prev=position.clone().sub(axis);
         for(let j=1;j<=6;j++){
            const dst=position.clone().addScaledVector(axis,j/3-1);
            const seed=Math.floor(t*24)+j*7+i;
            if(j<6)dst.add(V(Math.sin(seed)*.11,Math.sin(seed*2.7)*.14,Math.cos(seed)*.13));
            fx.cores.segment(prev,dst,.019,0xe3faff,2.2);
            fx.flares.segment(prev,dst,.064,0x419fff,1.8);prev=dst
         }
         fx.glow(position,1.68,0x55beff,pulse*.54)
      }
      if(dt>0&&s.next<=0){
         s.next=hot?.043:.133;
         const v=V(rand(-1.1,1.1),rand(1.9,3.94),rand(-1.1,1.1)).addScaledVector(a.v,.29);
         if(!a.desk){
            fx.chunk(position,v,0x302d2d,hot?1.16:.67,hot?.81:.61,'smoke',-1.2);
            if(hot)fx.chunk(position,v.clone().multiplyScalar(.3),0xff7333,.59,.149,'flame');
            if(pulse>.35)fx.chunk(position,V().randomDirection().multiplyScalar(2).addScaledVector(a.v,.5),0x18161a,.095,.76,'oil',18)
         }
         if(pulse>0)fx.chunk(position,V().randomDirection().multiplyScalar(6).addScaledVector(a.v,.6),0xffb942,.046,.28,'spark',13)
      }
      if(pulse>1.32){
         let from=position;
         for(let j=0;j<5;j++){
            const to=position.clone().add(V(Math.cos(j+t*72)*.24,j*.18+.04,Math.sin(t*54+j)*.27));
            fx.flares.segment(from,to,.063,0x3baaff,1.81);fx.cores.segment(from,to,.025,0xcdfaff,1.31);from=to
         }
         fx.glow(position,1.91,0x69b6ff,1.62)
      }
   }
}
