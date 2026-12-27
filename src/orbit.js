import {T,V,sides,rng,sat} from './common.js';
import {flushInstances} from './render/instances.js';
import {shipRig} from './shipRig.js';
import {squadron} from './squadron.js';
import {warship,turrets,battery,shipyard,hullPaint} from './capital.js';
import {metal} from './foundry.js';
import {cruisers,escorts} from './fleet.js';

export function orbitScene(parent,custom=false){
 const sets=[],mat=metal('instances'),mesh=(g,n,m=mat)=>{
    const obj=new T.InstancedMesh(g,m,n);obj.frustumCulled=false;obj.instanceMatrix.setUsage(T.DynamicDrawUsage);parent.add(obj);sets.push(obj);return obj
 };
 const naval=hullPaint();let rig=null;
 const ships=[mesh(warship(0),cruisers/2,naval),mesh(warship(1),cruisers/2,naval)];
 const guns=mesh(battery(),cruisers*turrets.length,naval),pivot=new T.Object3D(),barrel=new T.Matrix4();
 const escort=squadron(mesh,escorts/2,mat);
 const rand=rng(128),dummy=new T.Object3D();
 const rockMat=new T.MeshStandardMaterial({color:0x535465,roughness:.93});
 rockMat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 surface;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurface=position;');
    shader.fragmentShader='varying vec3 surface;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
       vec3 r=surface*13.;
       float ridges=abs(dot(sin(r.xzy*.74+r.z),cos(r*1.33)));
       float chips=dot(sin(r*5.84),cos(r.zxy*3.9));
       diffuseColor.rgb*=clamp(.36+.32*ridges+.21*chips,.18,1.1);`);
 };
 // Custom orbital stages own the set. Preserve the station lifecycle,
 // including renderers with an in-flight quality switch.
 const station=custom?{setDetail(){},update(){},dispose(){}}:shipyard(parent,rockMat);
 const stars=new T.BufferGeometry(),p=[];
 for(let i=0;i<1250;i++)p.push((rand()-.5)*350,(rand()-.5)*235+25,(rand()-.5)*350);
 stars.setAttribute('position',new T.Float32BufferAttribute(p,3));
 const flecks=new T.Points(stars,new T.PointsMaterial({size:.092,opacity:.58,transparent:true,depthWrite:false,color:0xb8d9ff}));
 parent.add(flecks);
 const up=V(),frustum=new T.Frustum(),vp=new T.Matrix4(),bound=new T.Sphere();
 let lean=false;
 return {
   setDetail(quality){lean=quality===0;station.setDetail(lean);flecks.visible=!lean},
   draw(fx,sim,cam){
      const fleet=sim.fleet;if(!fleet)return;
      const t=fleet.time;station.update(t);
      cam.updateMatrixWorld();frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
      flecks.rotation.z=.007*t;
      for(const m of sets)m.count=0;
      for(const u of fleet.units){
         if(u.dead&&(!fleet.armada||!u.ship||u.flag||u.wreck>=2.72))continue;
         const dist=u.p.distanceTo(cam.position);
         const k=u.ship&&fleet.armada?1:u.run?sat((dist-3)/5):sat((dist-8)/11);
         if(!u.ship&&k<=0)continue;
         bound.center.copy(u.p);bound.radius=u.ship?63*u.size:9;
         if(!frustum.intersectsSphere(bound))continue;
         dummy.position.copy(u.p);dummy.lookAt(up.copy(u.heading||u.v).add(u.p));dummy.rotateZ(u.roll);
         if(u.wreck){dummy.position.y-=u.wreck*u.wreck*1.6;dummy.rotateZ(u.wreck*.36);dummy.rotateX(u.wreck*.18)}

         dummy.scale.setScalar(u.size*k);dummy.updateMatrix();
         if(u.ship){
            const m=ships[u.team];m.setMatrixAt(m.count++,dummy.matrix);
            if(fleet.armada){
               if(!rig)rig=shipRig(mesh,cruisers);
               rig(u,dummy.matrix,sim,fx,t,dist)
            }
            const target=u.aim?.p||u.lastAim;
            const local=target&&k>0?target.clone().sub(u.p).applyQuaternion(dummy.quaternion.clone().invert()).divideScalar(u.size*k):null;
            if(!fleet.armada||u.ports[1].hp&&!u.dead)for(const [z,y] of turrets){
               pivot.position.set(0,y,z);
               const bearing=local?Math.atan2(local.x,local.z-z):u.team?-1:1;
               const elevation=local?Math.atan2(local.y-y,Math.hypot(local.x,local.z-z)):0;
               const age=.21-(u.fire||0),delay=(z+7)*.0026;
               const blast=age>delay?Math.max(0,1-(age-delay)/.095):0;
               pivot.rotation.set(-Math.max(-.02,Math.min(.584,elevation)),bearing,0,'YXZ');
               pivot.updateMatrix();barrel.multiplyMatrices(dummy.matrix,pivot.matrix);
               guns.setMatrixAt(guns.count++,barrel);
               if(blast>0)for(const side of sides){
                  const nose=V(side*1.148,1.621,9.26).applyMatrix4(barrel);
                  fx.glow(nose,11.61*blast,u.color,1.27);
                  fx.plumes.segment(nose,V(side*1.148,1.621,10+blast*4.6).applyMatrix4(barrel),.81*blast,0xd8fbff,1.37)
               }
            }
         }else escort(u,dummy,lean?dist+34:dist,t);
         const dir=up.copy(u.heading||u.v).normalize();
         const jet=(x,z,s,l)=>{
            if(u.ship&&fleet.armada){s*=u.size;l*=u.size}
            const pt=V(x,0,z).applyMatrix4(dummy.matrix),tail=pt.clone().addScaledVector(dir,-l*(.89+.11*Math.cos(t*19+x)));
            fx.plumes.segment(pt,tail,s*1.26,u.color,1.8);
            fx.plumes.segment(pt,pt.clone().lerp(tail,.6),s*.66,0xd9faff,2.1);
            fx.glow(pt,s*9,u.color,1.18);fx.glow(pt.clone().lerp(tail,.3),s*6,u.color,.59)
         };
         if(u.ship){
            if(!fleet.armada||u.ports[2].hp&&!u.dead)for(const s of sides){jet(s*4.42,-45.3,2.34,18);jet(s*15,-41.7,1.86,13)}
            if(u.hp<4){
               const fire=V(4,5,-16).applyMatrix4(dummy.matrix);
               fx.glow(fire,12+Math.sin(t*36)*2,0xff5614,1.8);fx.glow(fire,6,0xffc755,1.82)
            }
         }else for(const s of sides)jet(s*.81,-2.16,(u.run?.25:.18)*k,(u.run?6.4:3.2)*k);
         if(u.fire>0)fx.glow(V(0,u.ship?5:0,u.ship?16:2).applyMatrix4(dummy.matrix),u.fire*(u.ship?56:12),u.color,1.55);
         if(u.flash>0)fx.glow(u.p,u.flash*(u.ship?157:42),0xffb15a,1.42)
      }
      for(const m of sets)flushInstances(m);
      for(const r of fleet.rounds){
         const {from,to,age,travel,source,side}=r,ship=source.ship,f=age/travel;
         const a=from.clone().lerp(to,Math.max(0,f-(ship?.4:.24))),b=from.clone().lerp(to,f);
         const width=ship?(fleet.armada?.62:1.16):r.threat?.38:.206;
         fx.lightPaths.naval(a,b,width,source,age,travel);
         if(ship){
            a.addScaledVector(side,2.9);b.addScaledVector(side,2.9);fx.lightPaths.naval(a,b,fleet.armada?.27:.54,source,age,travel,false);
            a.addScaledVector(side,-5.8);b.addScaledVector(side,-5.8);fx.lightPaths.naval(a,b,fleet.armada?.27:.54,source,age,travel,false)
         }
      }
   },
   dispose(){station.dispose();for(const m of sets)m.dispose()}
 }
}
