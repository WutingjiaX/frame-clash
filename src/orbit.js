import {T,V,sides,rng,sat} from './common.js';
import {shipRig} from './shipRig.js';
import {squadron} from './squadron.js';
import {warship,turrets,battery,shipyard,hullPaint} from './capital.js';
import {metal} from './foundry.js';
import {cruisers,escorts} from './fleet.js';

export const orbitSky=`
 uniform bool uLean;
 uniform bool uEarthOrbit;
 vec3 earthOrbit(vec3 rd,vec3 c){
   vec3 earth=normalize(vec3(.26,-1.,.505));
   float dotP=dot(rd,earth);
   float h=dotP-.625;
   float day=clamp(.55-.78*rd.x+.18*rd.z,0.,1.);
   c+=vec3(.065,.34,1.)*exp(-abs(h)*25.)*(.35+day);
   c+=vec3(.54,.8,1.)*exp(-abs(h)*178.)*(.2+day)*1.6;
   if(h>0.){
     vec3 normal=normalize(rd*(dotP-sqrt(max(0.,dotP*dotP-.390625)))-earth);
     vec2 uv=vec2(dot(normal,vec3(.968,.252,0.)),dot(normal,vec3(-.11,.43,.897)));
     float land=fb(uv*8.+fb(uv*3.)*3.);
     float storm=fb(uv*vec2(11.,28.)+1.9*fb(uv*6.));
     float fine=uLean?storm:fb(uv*vec2(43.,98.)+storm*4.);
     vec3 sea=mix(vec3(.007,.044,.18),vec3(.037,.19,.29),smoothstep(.47,.55,land));
     vec3 continent=mix(sea,vec3(.07,.15,.145),smoothstep(.52,.58,land));
     float clouds=smoothstep(.4,.7,storm*.7+fine*.3);
     vec3 lit=mix(continent,vec3(.62,.81,1.)*(.61+.58*fine),clouds);
     float city=smoothstep(.69,.84,n(uv*525.))*smoothstep(.55,.74,fine)*(1.-smoothstep(.025,.10,abs(land-.56)));
     vec3 night=vec3(.005,.011,.044)+city*vec3(1.,.46,.08)*1.55+clouds*vec3(.016,.021,.06);
     vec3 surface=mix(night,lit,smoothstep(.13,.85,day))*.69;
     c=mix(c,surface+vec3(.01,.06,.23)*exp(-h*9.),smoothstep(0.,.029,h));
   }
   float r=length(rd-sunDir);
   return c+vec3(1.,.66,.36)*(.012/(.013+r*r)+3.*exp(-r*45.)+6.*(1.-smoothstep(.024,.026,r)));
 }
 vec3 space(vec3 rd){
   vec2 st=vec2(rd.x+.38*rd.z,rd.y-.13*rd.z);
   float band=rd.y+.32*rd.x-.16*rd.z;
   float dust=fb(st*vec2(3.,7.)+1.3);
   float cloud=uLean?dust:fb(st*vec2(5.,13.)+dust*2.8);
   float veil=exp(-abs(band+dust*.32-.18)*5.2);
   vec3 c=vec3(.0015,.003,.007)+mix(vec3(.018,.046,.064),vec3(.078,.055,.073),dust)*veil*pow(cloud*1.16,3.);
   if(uEarthOrbit){
      c=vec3(.0008,.0022,.009)+mix(vec3(.026,.075,.19),vec3(.155,.054,.18),dust)*veil*pow(cloud*1.28,3.);
      c+=vec3(.022,.08,.18)*pow(cloud,3.);
   }
   for(int j=0;j<3;j++){
      vec3 proj=j==0?rd.xyz:j==1?rd.zyx:rd.xzy;
      vec2 p=proj.xy*(j==0?236.:j==1?158.:190.);
      float visibility=smoothstep(.38,.78,abs(proj.z));
      float b=texture2D(uNoise,(floor(p)+.5)/256.).r;
      float d=length(fract(p)-.5);
      c+=visibility*vec3(.76,.87,1.)*smoothstep(.977,1.,b)*exp(-d*(j==0?13.:14.))*(j==0?2.1:3.4);
   }
   if(uEarthOrbit)return earthOrbit(rd,c);
   vec3 planet=normalize(vec3(.94,-.15,.27))*1.36;
   vec3 axis=normalize(vec3(.63,.74,-.24)),sun=sunDir;
   float radius=.43,along=dot(planet,rd),disc=radius*radius-dot(planet,planet)+along*along;
   float nearHit=along-sqrt(max(0.,disc));
   bool globe=along>0.&&disc>0.;
   if(along>0.)c+=vec3(.57,.29,.119)*exp(-abs(disc)*188.)*.58;
   if(globe){
     vec3 normal=normalize(rd*nearHit-planet);
     float lat=dot(normal,axis),lon=dot(normal,vec3(.26,.34,.89));
     vec2 uv=vec2(lon*3.,lat*10.);
     float warp=uLean?n(uv*.67):fb(uv*.67);
     float eddy=fb(uv+warp*1.7),wisps=uLean?eddy:fb(uv*vec2(1.8,3.8)+eddy*3.);
     float belt=sin(lat*24.+eddy*3.+.48*sin(lat*45.));
     vec3 gas=mix(vec3(.206,.097,.052),vec3(.79,.61,.39),smoothstep(-.76,.78,belt));
     gas=mix(gas,vec3(.29,.35,.36),smoothstep(.52,.87,cos(lat*14.+.65+eddy))*.67);
     gas*=.73+.38*wisps+.075*sin(114.*lat+eddy*6.);
     float lit=smoothstep(-.16,.94,dot(normal,sun));
     vec3 surface=gas*(.045+.64*lit)+vec3(.017,.023,.031)*(1.-lit);
     c=mix(c,surface+vec3(.46,.32,.20)*exp(-disc*76.),smoothstep(0.,.0012,disc));
   }
   float angle=dot(rd,axis);
   if(abs(angle)>.005){
     float reach=dot(planet,axis)/angle;
     if(reach>0.&&(!globe||reach<nearHit)){
       vec3 offset=rd*reach-planet;float span=length(offset)/radius;
       float annulus=smoothstep(1.18,1.24,span)*(1.-smoothstep(1.88,1.94,span));
       if(annulus>.001){
         float grain=n(vec2(span*74.,6.));float gap=smoothstep(.014,.031,abs(span-1.64));
         float ridges=.5+.5*cos(span*143.);float stripes=.55+.27*grain+.16*ridges;
         float shade=dot(offset,sun)<0.?smoothstep(.88,1.04,length(cross(offset,sun))/radius):1.;
         vec3 ring=mix(vec3(.23,.21,.18),vec3(.88,.73,.51),grain)*(.22+.62*shade);
         c=mix(c,ring,annulus*stripes*gap);
       }
     }
   }
   float r=length(rd-sun);
   c+=vec3(1.,.75,.47)*(.003/(.018+r*r)+1.3*exp(-r*52.)+2.2*(1.-smoothstep(.018,.021,r)));
   return c;
 }`;

export function orbitScene(parent,custom=false){
 const sets=[],mat=metal(),mesh=(g,n,m=mat)=>{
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
         const k=u.ship&&fleet.armada?1:sat((dist-8)/11);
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
         }else for(const s of sides)jet(s*.81,-2.16,.18*k,3.2*k);
         if(u.fire>0)fx.glow(V(0,u.ship?5:0,u.ship?16:2).applyMatrix4(dummy.matrix),u.fire*(u.ship?56:12),u.color,1.55);
         if(u.flash>0)fx.glow(u.p,u.flash*(u.ship?157:42),0xffb15a,1.42)
      }
      for(const m of sets)m.instanceMatrix.needsUpdate=true;
      for(const r of fleet.rounds){
         const {from,to,age,travel,source,side}=r,ship=source.ship,f=age/travel;
         const a=from.clone().lerp(to,Math.max(0,f-(ship?.4:.24))),b=from.clone().lerp(to,f);
         const width=ship?(fleet.armada?.62:1.16):.206;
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
