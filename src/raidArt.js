import {T,V,UP,group,PI,clamp} from './common.js';
import {drawingScale,discPose,discPivot,chargeTime,shoulderBend,elbowBend} from './raidData.js';
import {psycho} from './raidModels/psycho.js';
import {destroyGundam} from './raidModels/destroyGundam.js';

// Solve in the hip parent's frame. Preserve the
// reference knee's sideways cant, bringing the knee forward on the lift.
function legSolver({hip,knee,ankle}){
 const thigh=knee.position.clone(),shin=ankle.position.clone();
 const a=thigh.length(),b=shin.length(),axis=thigh.clone().add(shin);
 axis.normalize();
 const rest=thigh.clone().addScaledVector(axis,-thigh.dot(axis));
 const upperAxis=thigh.normalize(),lowerAxis=shin.clone().normalize();
 const upper=V(),lower=V(),target=V(),pole=V(),rot=new T.Quaternion();
 const height=hip.parent.userData.at[1]-ankle.userData.at[1];
 return (foot,heading,scale,dip)=>{
    target.copy(foot.p);target.y+=height*scale;
    hip.parent.worldToLocal(target).sub(hip.position);
    // Ease into the ankle piston's extension before the knee locks.
    const load=foot.p.y+dip;
    const band=clamp(load*20,0,7),length=target.length(),excess=length-a-b;
    const extension=excess>=band?excess:excess<=-band?0:(excess+band)**2/(4*band);
    const reach=b+extension,d=Math.max(length,Math.abs(reach-a)+.01);
    axis.copy(target).divideScalar(length||1);
    const along=(a*a+d*d-reach*reach)/(2*d);
    pole.copy(rest);pole.z+=load*42;
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    upper.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    lower.subVectors(target,upper);
    hip.quaternion.setFromUnitVectors(upperAxis,upper.normalize());
    rot.setFromUnitVectors(lowerAxis,lower.normalize());
    knee.quaternion.copy(hip.quaternion).invert().multiply(rot);
    ankle.quaternion.copy(rot).invert();ankle.rotateY(foot.yaw-heading);
    ankle.position.copy(shin).multiplyScalar(reach/b)
 }
}

export class RaidArt {
 constructor(scene,sim){
    this.root=group(scene);this.body=group(this.root);this.body.scale.setScalar(sim.spec.scale*drawingScale);
    this.rig=(sim.cfg.boss?destroyGundam:psycho)(this.body);
    this.parts=this.rig.parts;
    this.solveLeg=this.rig.legs.map(legSolver);
    // Soft contact under the two soles even on the low shadow preset.
    const patch=new T.RingGeometry(.01,1,32,6).rotateX(-PI/2);
    const positions=patch.attributes.position,rgba=[];
    for(let i=0;i<positions.count;i++){
       const radius=Math.hypot(positions.getX(i),positions.getZ(i));
       rgba.push(0,0,0,Math.max(0,1-radius)**1.35*.78)
    }
    patch.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
    this.feet=this.rig.legs.map(()=>{
       const shade=new T.Mesh(patch,new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false}));
       shade.scale.set(6,1,9.4);
       this.root.add(shade);
       return shade
    });
    this.tmp=new T.Object3D();this.color=new T.Color();
    const batch=(geo,n,opacity)=>{
       const m=new T.InstancedMesh(geo,new T.MeshBasicMaterial({transparent:true,depthWrite:false,
          blending:T.AdditiveBlending,opacity,side:T.DoubleSide,toneMapped:false}),n);
       m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);this.root.add(m);return m
    };
    this.rays=batch(new T.CylinderGeometry(1,1,1,7),192,.93);
    this.halos=batch(new T.CylinderGeometry(1,1,1,8),192,.2);
    this.rings=batch(new T.RingGeometry(.94,1,56).rotateX(-PI/2),96,.92);
    this.flare=batch(new T.OctahedronGeometry(),192,.94);
    this.batches=[this.rays,this.halos,this.rings,this.flare];
    this.update(sim)
 }
 draw(batch,p,d,r,h,c){
    if(batch.count>=batch.instanceMatrix.count)return;
    const m=this.tmp;
    m.position.copy(p);m.scale.set(r,h,r);
    if(d)m.quaternion.setFromUnitVectors(UP,d);else m.quaternion.identity();
    m.updateMatrix();batch.setMatrixAt(batch.count,m.matrix);batch.setColorAt(batch.count++,this.color.set(c))
 }
 line(from,to,width,c){
    const dir=to.clone().sub(from),len=dir.length(),mid=from.clone().lerp(to,.5);
    if(len<.01)return;
    dir.normalize();
    this.draw(this.rays,mid,dir,width,len,c);
    this.draw(this.halos,mid,dir,width*2.3,len,c)
 }
 update(sim){
    const {t,origin,heading,pattern,parts,stagger}=sim;
    this.body.position.copy(origin);this.body.rotation.y=heading;
    this.body.visible=!sim.boss.dead;
    const u=sim.deployed,disc=this.parts[3],siege=!!sim.cfg.boss;
    this.parts.forEach((p,i)=>{
       p.visible=!parts[i].dead;
       if(i===1||i===2){
          const pitch=sim.pitch(i);
          p.rotation.x=shoulderBend*pitch;
          this.rig.elbows[i-1].rotation.x=elbowBend*pitch
       }
    });
    this.rig.legs.forEach(({ankle},i)=>{
       const foot=sim.feet[i];
       if(t>0)this.solveLeg[i](foot,heading,this.body.scale.y,-origin.y);
       const shadow=this.feet[i];
       shadow.visible=this.body.visible;shadow.rotation.y=foot.yaw;
       shadow.material.opacity=1-foot.p.y*.3;
       shadow.position.copy(ankle.localToWorld(this.tmp.position.set(0,0,55)));shadow.position.y=.06
    });
    this.rig.mask.rotation.x=(t<stagger?.23:.055)+.07*u;
    this.rig.mask.rotation.y=.086*Math.sin(t*1.3)*(1-u);
    if(siege){
       const [angle,lift,travel]=discPose(u);
       disc.rotation.x=angle;
       disc.position.y=sim.spec.floor-discPivot[1]+lift;
       disc.position.z=discPivot[2]+travel;
       this.rig.hoist.visible=disc.visible&&lift>2;
       this.rig.hoist.scale.y=Math.max(.01,lift*.01)
    }
    for(const batch of this.batches)batch.count=0;
    const centerOfRack=sim.socket(sim.spec.sockets[3],3);
    for(const q of pattern){
       const age=t-q.fire,u=clamp((t-q.start)/(q.fire-q.start),0,1),live=age>=0;
       const color=siege?0xff392c:0xff4ba9;
       const ultimate=q.kind==='lance'&&q.fire-q.start>chargeTime-.05;
       if(siege&&q.part===3&&ultimate&&sim.deployed<.995)continue;
       if(q.kind==='rocket'||q.kind==='pulse'){
          const at=q.to.clone();at.y=.22;
          this.draw(this.rings,at,null,q.width,1,0xff3833);
          this.draw(this.rings,at,null,q.width*u,1,live?0xffed90:0xff8433);
          if(live){
             this.draw(this.flare,q.to,null,q.width*(1-age*2),5*(1-age*2),color)
          }else if(q.kind==='rocket'){
             const point=s=>q.from.clone().lerp(q.to,s).addScaledVector(UP,72*s*(1-s));
             const p=point(u);
             this.line(point(Math.max(0,u-.14)),p,.21,0xff732b);this.draw(this.flare,p,null,.6,.73,0xfff6af)
          }else this.draw(this.rings,q.to,null,q.width*u,1,0xff602a);
          continue
       }
       if(q.part===3&&!sim.cfg.boss){
          this.draw(this.flare,q.from,null,1.35,2.5,0x60bfff);
          this.line(centerOfRack,q.from,.085,0x755ffc)
       }
       if(ultimate&&!live){
          const glow=.4+u*u*1.25;
          this.draw(this.flare,q.from,null,glow,glow*1.6,color);
          this.draw(this.flare,q.from,null,glow*.52,glow*1.85,0xfff3b5)
       }
       const r=live?q.width*Math.max(.03,1-age*2.84):.042+.032*u;
       this.line(q.from,q.to,r,live?color:0xfa4027);
       if(live)this.line(q.from,q.to,r*.38,0xfff5d8);
       const s=live?r*2.6:u*(q.kind==='lance'?1.38:.84);
       this.draw(this.flare,q.from,null,s,s,live?0xffffff:color)
    }
    for(const b of this.batches){b.instanceMatrix.needsUpdate=true;if(b.instanceColor)b.instanceColor.needsUpdate=true}
 }
 destroy(){
    this.root.removeFromParent();
    this.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.dispose()})
 }
}
