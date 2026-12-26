import {T,V,UP,group,PI,TAU,clamp} from './common.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Bake the rigid shells once per destructible assembly. Colour and metal
// trims share a draw, with a second draw for luminous parts.
function assembly(parent,build){
 const g=group(parent),layers=[[],[]];
 function add(geo,c,x,y,z,rx=0,ry=0,rz=0){
    const light=typeof c==='string';
    if(geo.index){const flat=geo.toNonIndexed();geo.dispose();geo=flat}
    geo.deleteAttribute('uv');
    geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz))).translate(x,y,z);
    const colors=new Float32Array(geo.attributes.position.count*3),tint=new T.Color(c);
    for(let i=0;i<colors.length;i+=3)tint.toArray(colors,i);
    geo.setAttribute('color',new T.BufferAttribute(colors,3));layers[+light].push(geo)
 }
 const box=(c,w,h,d,...pose)=>add(new RoundedBoxGeometry(w,h,d,1,Math.min(.48,w*.17,h*.17,d*.17)),c,...pose);
 const drum=(c,r,R,h,...pose)=>add(new T.CylinderGeometry(r,R,h,12),c,...pose);
 const ring=(c,r,w,...pose)=>add(new T.TorusGeometry(r,w,6,40),c,...pose);
 build(box,drum,ring);
 layers.forEach((geo,i)=>{
    if(!geo.length)return;
    const mesh=new T.Mesh(mergeGeometries(geo),i?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):
       new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.48}));
    mesh.castShadow=!i;mesh.receiveShadow=!i;g.add(mesh);geo.forEach(p=>p.dispose())
 });
 return g
}
const iron=0x212535,edge=0x657489,black=0x090f1f,gold=0xd78c32;
function shell(body,siege){
 const panel=siege?0xa44a28:0x49318b,plate=siege?0x545e65:0x344267;
 const hot=siege?'#ff862d':'#ec55ff',ice=siege?'#ffef95':'#69edff';
 const signs=[-1,1],parts=[];
 parts.push(assembly(body,(box,drum,ring)=>{
    drum(iron,6,4.8,11,0,16,0);
    drum(edge,5.8,6,1,0,12.5,0);
    box(black,14,4,6,0,19,-1);
    for(const s of signs){
       box(plate,5,9,7,4.8*s,16,0,.14,0,.21*s);
       box(panel,4.6,4.8,7,5.6*s,19,1,0,-s*.11,-.31*s);
       box(edge,1,6.5,2,4.4*s,16,4,.23,0,.23*s);
       for(let j=0;j<4;j++)box(j===1?hot:black,2,.35,.36,s*(5.8+j*.12),18.5+j*.64,4.65,0,0,.3*s);
       drum(black,2,2,6,s*8.6,17,0,0,0,PI/2);
       drum(gold,2.12,2.12,.6,s*8.3,17,0,0,0,PI/2);
       box(iron,3,8,3,s*4.3,18,-4,-.38,0,-.19*s);
       for(let j=0;j<3;j++)box(ice,.3,1.2,.2,s*(3.5+.68*j),18,-5.84);
    }
    // Socketed reactor with concentric whorls and floating iris blades.
    for(const [r,z,c] of [[4,4,black],[3.55,4.9,edge],[3.08,5.3,iron],[2.54,5.53,black],[1.9,5.68,hot],[1.22,5.83,ice]])
       drum(c,r,r,.85,0,16.8,z,PI/2);
    ring(hot,3.21,.13,0,16.8,5.87);
    for(let i=0;i<12;i++){
       const t=TAU*i/12;
       box(i%3?iron:gold,.85,1.5,.6,Math.sin(t)*3.68,16.8+Math.cos(t)*3.68,5.57,0,0,-t+.32)
    }
    drum(iron,3.1,3.6,3.5,0,21.9,1.8);
    box(black,6,1.7,1.5,0,22,4.3);box(hot,5.5,.36,1,0,22,4.8);
    box(ice,1.48,.68,1,0,22,5);
    if(siege)for(const s of signs){
       drum(iron,1.62,1.9,4,s*3.7,14,4,PI/2);
       ring(hot,1.37,.2,s*3.7,14,6.05)
    }
 }));
 for(const s of signs){
    const arm=assembly(body,(box,drum,ring)=>{
       drum(edge,3.9,3.5,6,0,1,0,0,0,s*.1);
       box(plate,7.8,7,7.4,0,2.2,0,0,0,-s*.23);
       box(panel,7.3,2.5,8.2,s*.5,5.3,0,0,0,-s*.29);
       box(gold,1.6,.36,7.9,2.5*s,6,0,0,0,-s*.29);
       for(let j=0;j<4;j++)box(j===1?ice:iron,.28,.47,4,4*s,1.2+.8*j,0);
       if(siege){
          box(iron,8,10,6,0,.3,3.2);
          for(let k=-1;k<=1;k++)for(let j=-1;j<=1;j++){
             drum(edge,1.18,1.18,.7,2.48*k,j*2.6+.3,6.36,PI/2);
             drum(black,.95,.95,.8,2.48*k,j*2.6+.3,6.53,PI/2);
             drum(k===0?hot:gold,.36,.73,.93,2.48*k,j*2.6+.3,6.8,PI/2)
          }
       }else{
          box(black,4.9,5,6,0,-2,1,.32);
          drum(iron,3.3,2.8,8,0,-1.8,3.3,PI/2);
          for(let j=0;j<3;j++)ring(j===1?hot:edge,3,.27,0,-1.8,3+j*1.62);
          for(let k=0;k<6;k++){
             const t=k*TAU/6;
             box(k%2?plate:panel,1.9,1.45,7,Math.sin(t)*3.2,-1.8+Math.cos(t)*3.2,6.3,0,0,-t);
             drum(ice,.5,.54,1.2,Math.sin(t)*2,-1.8+Math.cos(t)*2,7.2,PI/2)
          }
          ring(hot,1.4,.25,0,-1.8,7.55);drum(ice,.85,.85,.45,0,-1.8,7.45,PI/2)
       }
    });
    arm.position.set(s*11,15,0);parts.push(arm)
 }
 const crown=assembly(body,(box,drum,ring)=>{
    drum(black,4.25,3.4,6,0,-1,0);
    drum(panel,2.25,4.55,3,0,2,0);
    ring(ice,4.24,.25,0,.4,0,PI/2);
    if(siege){
       for(const [r,w,c] of [[14,1.4,iron],[15.1,.29,hot],[12.7,.28,gold]])ring(c,r,w,0,0,0,PI/2);
       for(let j=0;j<20;j++){
          const t=j*TAU/20,x=Math.sin(t),z=Math.cos(t);
          if(j%4===0)box(edge,2.2,1.25,12,x*8,-.38,z*8,0,t);
          box(panel,3.6,2.65,5,x*15,0,z*15,0,t);
          drum(black,1,1.3,4.6,x*17,-.72,z*17,PI/2+.2,t,0);
          box(ice,2,.38,.46,x*17.6,.76,z*17.6,0,t)
       }
    }else{
       for(const s of signs)for(let k=0;k<3;k++){
          const x=s*(4+k*3.2);
          box(iron,2.5,11,3,x,-.8-k*1.23,-2.6,-.33,0,-s*.51);
          box(panel,2.4,9,2.9,x+1.3*s,2-k*1.23,-3.6,-.33,0,-s*.51);
          box(hot,.54,7,.54,x+1.45*s,2-k*1.23,-2.04,-.33,0,-s*.51)
       }
       ring(ice,3.1,.2,0,-.1,3.9);ring(hot,2.2,.22,0,-.1,3.95)
    }
 });
 crown.position.y=26;parts.push(crown);
 parts.push(assembly(body,(box,drum,ring)=>{
    drum(black,4.5,3.5,7,0,8,0);
    ring(hot,4.3,.26,0,7,0,PI/2);
    for(const s of signs)for(const h of signs){
       const x=s*5.5,z=h*3.65;
       box(plate,4.7,7.9,4.6,x,7,z,-h*.32,0,s*.32);
       drum(iron,2.1,2.8,3,x*1.26,2.15,z*1.39);
       drum(ice,2.65,2.28,.56,x*1.26,.61,z*1.39);
       for(let k=0;k<3;k++)box(k===1?hot:edge,3,.41,.38,x,5.5+k*.93,z+h*2.44,-h*.32,0,s*.32)
    }
 }));
 return parts
}
export class RaidArt {
 constructor(scene,sim){
    this.root=group(scene);this.body=group(this.root);this.body.scale.setScalar(sim.spec.scale);
    this.parts=shell(this.body,sim.cfg.boss);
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
    this.parts.forEach((p,i)=>{
       p.visible=!parts[i].dead;
       if(i===1||i===2)p.rotation.x=.18+.09*Math.sin(t*2+i)+(t<stagger?.55:0);
       if(i===3&&sim.cfg.boss)p.rotation.y=t*.23;
       if(p.children[1])p.children[1].material.color.setScalar(.78+.19*Math.sin(t*5+i))
    });
    for(const batch of this.batches)batch.count=0;
    for(const q of pattern){
       const age=t-q.fire,u=clamp((t-q.start)/(q.fire-q.start),0,1),live=age>=0;
       const color=sim.cfg.boss?0xff9033:0xea4dff;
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
          this.line(sim.local(0,26,0),q.from,.085,0x755ffc)
       }
       const r=live?q.width*Math.max(.03,1-age*2.84):.052+.035*u;
       this.line(q.from,q.to,r,live?color:0xfa4027);
       if(live)this.line(q.from,q.to,r*.38,0xfff5d8);
       const s=live?r*2.6:u*(q.kind==='lance'?2.75:1.05);
       this.draw(this.flare,q.from,null,s,s,live?0xffffff:color)
    }
    for(const b of this.batches){b.instanceMatrix.needsUpdate=true;if(b.instanceColor)b.instanceColor.needsUpdate=true}
 }
 destroy(){
    this.root.removeFromParent();
    this.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.dispose()})
 }
}
