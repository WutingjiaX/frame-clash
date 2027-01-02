import {units} from './content/roster.js';
import {T,UP,group,PI,clamp} from './common.js';
import {chargeTime} from './raidData.js';
import {flushInstances} from './render/instances.js';
import {raidRig,raidSection} from './raidRig.js';
import {raidKits} from './raidKits.js';
import { HullFinish, hullMaterial } from './render/armor.js';
import { describePlate } from './render/partLayout.js';
import {asset} from './resources/library.js';

export class RaidArt {
 constructor(scene,sim,coat){
    this.root=group(scene);this.body=group(this.root);
    this.rig=raidRig(this.body,sim);
    this.parts=this.rig.parts;
    const plating=hullMaterial(1);
    const light=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
    this.surfaces=[plating,light];
    this.finish=new HullFinish(units.length+sim.cfg.boss,coat);
    this.finish.attach(plating);
    for(const {name,node} of this.rig.plates){
       const lit=name.endsWith('_lights');
       const mesh=new T.Mesh(asset(raidKits[sim.cfg.boss],name),lit?light:plating);
       mesh.name=name;mesh.castShadow=mesh.receiveShadow=!lit;
       if(!lit){
          mesh.userData.raidSection=raidSection(this.rig,node);
          describePlate(mesh.geometry,this.finish.impacts.links.length);
          this.finish.impacts.links.push(mesh)
       }
       node.add(mesh)
    }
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
          blending:T.AdditiveBlending,opacity,side:T.DoubleSide,forceSinglePass:true,toneMapped:false}),n);
       m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);this.root.add(m);return m
    };
    this.rings=batch(new T.RingGeometry(.94,1,56).rotateX(-PI/2),96,.92);
    this.flare=batch(new T.OctahedronGeometry(),192,.94);
    this.batches=[this.rings,this.flare];
    this.update(sim)
 }
 draw(batch,p,d,r,h,c){
    if(batch.count>=batch.instanceMatrix.count)return;
    const m=this.tmp;
    m.position.copy(p);m.scale.set(r,h,r);
    if(d)m.quaternion.setFromUnitVectors(UP,d);else m.quaternion.identity();
    m.updateMatrix();batch.setMatrixAt(batch.count,m.matrix);batch.setColorAt(batch.count++,this.color.set(c))
 }
 update(sim,paths){
    const {t,pattern}=sim,siege=!!sim.cfg.boss;
    this.rig.pose(sim);
    this.finish.raid(sim);
    this.rig.legs.forEach(({ankle},i)=>{
       const foot=sim.feet[i];
       const shadow=this.feet[i];
       shadow.visible=this.body.visible;shadow.rotation.y=foot.yaw;
       shadow.material.opacity=clamp(1-foot.p.y*.3,0,1);
       shadow.position.copy(ankle.localToWorld(this.tmp.position.set(0,0,55)));shadow.position.y=.06
    });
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
             paths?.guide(point(Math.max(0,u-.14)),p,.21,0xff732b);this.draw(this.flare,p,null,.6,.73,0xfff6af)
          }else this.draw(this.rings,q.to,null,q.width*u,1,0xff602a);
          continue
       }
       if(q.part===3&&!sim.cfg.boss){
          this.draw(this.flare,q.from,null,1.35,2.5,0x60bfff);
          paths?.guide(centerOfRack,q.from,.085,0x755ffc)
       }
       if(ultimate&&!live){
          const glow=.4+u*u*1.25;
          this.draw(this.flare,q.from,null,glow,glow*1.6,color);
          this.draw(this.flare,q.from,null,glow*.52,glow*1.85,0xfff3b5)
       }
       const r=live?q.width*Math.max(.03,1-age*2.84):.042+.032*u;
       if(live)paths?.salvo(q.from,q.to,r,color,age,ultimate);
       else paths?.guide(q.from,q.to,r,0xfa4027,1.05+.35*u,true);
       const s=live?r*2.6:u*(q.kind==='lance'?1.38:.84);
       this.draw(this.flare,q.from,null,s,s,live?0xffffff:color)
    }
    for(const b of this.batches)flushInstances(b)
 }
 destroy(){
    this.root.removeFromParent();
    this.root.traverse(o=>{
       if(o.isInstancedMesh)o.dispose();
       if(o.geometry?.userData.shared)return;
       o.geometry?.dispose();o.material?.dispose()
    });
    for(const surface of this.surfaces)surface.dispose()
 }
}
