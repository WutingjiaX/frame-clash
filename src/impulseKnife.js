import {T,group,PI} from './common.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';

// Local Y runs along the knife. The pivot is a real link separate from
// the grip: the back of the blade nests against the outside of the thigh.
let kit;
function machine(){
   const pieces=[],steel=0x63748b,edge=0xe6f7ff,black=0x192535,red=0xc7223c,gold=0xffac39;
   const add=(g,tint,metal=.52,lit=0)=>{
      if(g.index)g=g.toNonIndexed();
      const n=g.attributes.position.count,c=new T.Color(tint);
      const rgb=new T.BufferAttribute(new Float32Array(n*3),3);
      const finish=new T.BufferAttribute(new Float32Array(n*4),4);
      for(let i=0;i<n;i++){
         rgb.setXYZ(i,c.r,c.g,c.b);finish.setXYZW(i,.28,metal,lit,1)
      }
      g.setAttribute('color',rgb);g.setAttribute('finish',finish);pieces.push(g)
   };
   function join(){
      const g=mergeVertices(mergeGeometries(pieces));g.userData.shared=true;pieces.length=0;return g
   }
   const block=(x,y,z,w,h,d,c,m,l)=>add(new T.BoxGeometry(w,h,d).translate(x,y,z),c,m,l);
   const pin=(x,y,z,r,w,c)=>add(new T.CylinderGeometry(r,r,w,20).rotateX(PI/2).translate(x,y,z),c);
   const plate=(points,z,d,c,m,l)=>{
      const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
      add(new T.ExtrudeGeometry(shape,{depth:d,bevelSize:.008,bevelThickness:.007,bevelSegments:1}).translate(0,0,z-d/2),c,m,l)
   };
   // Waist latch and two sprung jaws stay behind after the draw.
   block(.06,-.05,0,.32,.73,.23,black);
   for(const y of [-.32,.25]){
      block(.06,y,0,.46,.116,.32,steel);
      block(.09,y,.17,.22,.062,.036,red)
   }
   const latch=join();
   add(new T.CylinderGeometry(.129,.135,.96,12),black);
   for(let i=0;i<7;i++)add(new T.CylinderGeometry(.147,.138,.049,12).translate(0,-.31+.098*i,0),steel);
   add(new T.CylinderGeometry(.148,.188,.153,8).translate(0,-.455,0),red);
   block(0,.38,0,.78,.116,.256,black);
   plate([[-.44,.47],[-.36,.28],[.235,.29],[.386,.18],[.429,.25],[.292,.455]],0,.201,red,.33);
   for(const s of [-1,1]){
      pin(-.106,.455,s*.127,.171,.077,black);
      pin(-.106,.455,s*.177,.12,.051,steel);
      pin(-.106,.455,s*.211,.072,.029,gold);
      block(.21,.394,s*.135,.218,.047,.02,edge,.22,.35)
   }
   const handle=join();
   // Chisel point, a ground silver edge, stepped fuller and hot witness marks.
   plate([[-.086,-.015],[.117,-.02],[.233,.26],[.22,1.994],[.026,2.501],[-.185,1.84],[-.199,.32]],0,.118,steel,.68);
   plate([[-.183,.26],[-.12,.37],[-.106,1.745],[.026,2.501],[-.241,1.817],[-.247,.42]],0,.141,edge,.34,.46);
   plate([[.134,.24],[.225,.23],[.22,1.994],[.025,2.502],[.13,1.874]],0,.121,edge,.44,.23);
   for(const s of [-1,1]){
      plate([[-.1,.33],[.06,.15],[.118,.266],[.094,1.81],[.018,2.133],[-.089,1.642]],s*.063,.023,black);
      block(.012,1.06,s*.083,.036,1.31,.009,red,.37,.58);
      for(let j=0;j<3;j++)block(.012,.35+j*.105,s*.092,.103,.048,.014,gold,.28,.73);
      pin(.002,.169,s*.084,.046,.024,steel)
   }
   return {handle,latch,edge:join()}
}
export function fitKnife(r){
   const k=kit??=machine(),{links,material}=r.studio;
   const part=(parent,geo,name)=>{
      const m=new T.Mesh(geo,material);
      m.castShadow=m.receiveShadow=true;m.name=name;parent.add(m);return m
   };
   const rack=group(r.hip,-1.245,-.05,.384);
   rack.rotation.y=-PI/2;
   // Keep the socket on the skirt, the hand grip just outside its jaws.
   const port=group(rack,0,0,.18),handle=links.knifeR;
   part(rack,k.latch,'M71-AAK catch');
   handle.children.find(o=>o.isMesh).geometry=k.handle;
   port.add(handle);
   const hinge=group(handle,-.106,.455,0);
   part(hinge,k.edge,'M71-AAK cutter');
   const point=group(hinge,.026,2.501,0);
   r.dagger={port,handle,hinge,point}
}
