import {T,V,PI,sat} from './common.js';
import {asset,metal} from './foundry.js';
import {GENERATOR,BATTERY,ENGINE,anchor,at} from './warfleet.js';

function membrane(){
   return new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        varying vec3 shell,eye,N,power;
        void main(){
          shell=position;
          vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
          N=normalize(normalMatrix*mat3(instanceMatrix)*(normal/vec3(31.*31.,23.*23.,58.*58.)));
          eye=-p.xyz;power=instanceColor;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 shell,eye,N,power;
        float honey(vec2 p){
           vec2 s=vec2(1.73205,1.),h=s*.5;
           vec2 a=mod(p,s)-h,b=mod(p+h,s)-h;
           vec2 q=abs(dot(a,a)<dot(b,b)?a:b);
           return max(q.y,dot(q,vec2(.866025,.5)));
        }
        void main(){
           float rim=pow(1.-abs(dot(normalize(eye),normalize(N))),2.8);
           vec2 grid=vec2(atan(shell.x,shell.z)*7.716,shell.y*7.);
           float lattice=smoothstep(.45,.493,honey(grid))*(1.-smoothstep(.12,.52,length(fwidth(grid))));
           float arc=1.-smoothstep(.05,.2,abs(shell.y-power.z*2.+1.));
           vec3 tint=mix(vec3(.078,.63,.98),vec3(1.,.19,.116),power.r);
           float k=.042+rim*.51+lattice*.21+arc*.39;
           gl_FragColor=vec4(tint,k*power.g);
        }`
   })
}
export function shipRig(mesh,n){
   const mount=new T.Object3D(),matrix=new T.Matrix4(),color=new T.Color();
   const kit={};
   for(const key of ['FlightDeck','Reactor','Containment','BlastDoor','FluxTower','FluxRotor'])kit[key]=mesh(asset('armada',key),n,metal('instances'));
   for(const faction of ['Azure','Crimson'])for(const part of ['Island','Hangar']){
      const key=faction+part;kit[key]=mesh(asset('armada',key),1,metal('instances'))
   }
   const shield=mesh(new T.SphereGeometry(1,38,24),n,membrane());
   for(const m of [...Object.values(kit),shield])m.count=0;
   shield.renderOrder=1;
   const stamp=(obj,x,y,z,main,roll=0,tilt=0,yaw=0,sx=1,sy=sx,sz=sx)=>{
      mount.position.set(x,y,z);mount.rotation.set(tilt,yaw,roll);mount.scale.set(sx,sy,sz);mount.updateMatrix();
      obj.setMatrixAt(obj.count++,matrix.multiplyMatrices(main,mount.matrix))
   };
   return (u,main,sim,fx,t,dist)=>{
      const shielded=u.ports[GENERATOR].hp>0&&!u.dead;
      const dead=u.dead||!u.ports[BATTERY].hp,drive=u.ports[ENGINE].hp&&!u.dead;
      const selected=sim.player.target?.shipId===u.index;
      if(u.flag){
         const name=u.team?'Crimson':'Azure';
         stamp(kit[name+'Island'],0,0,0,main);
         stamp(kit[name+'Hangar'],0,0,0,main)
      }
      stamp(kit.FlightDeck,18.9,6.5,3,main);
      if(!u.open)stamp(kit.BlastDoor,18.9,10.1,-8,main);
      else{
         stamp(kit.Reactor,18.9,10.1,-8,main);
         stamp(kit.Containment,18.9,10.1+Math.sin(t*3.1)*.84,-8,main,.16*Math.sin(t*2.8),0,t*2.74);
         const point=at(u,18.9,10.1,-8);
         fx.glow(point,(11+Math.sin(t*6)*2)*u.size,0xff5215,1.61);
         if(dist<120)fx.glow(point,4.7*u.size,0xffd572,1.41)
      }
      if(shielded){
         stamp(kit.FluxTower,0,7.38,44,main);
         if(dist<170||selected||u.flag)stamp(kit.FluxRotor,0,7.38,44,main,.3*Math.sin(t*2.44),.37*Math.cos(t*2),t*1.22);
         const pin=anchor(u,GENERATOR);
         fx.glow(pin,(u.flag||u.relay?13:8)*u.size,u.team?0xff5938:0x45cfff,1.25);
         if(u.shock>0||u.flag&&dist>73){
            const index=shield.count;
            stamp(shield,0,1.25,0,main,0,0,0,31,23,58);
            shield.setColorAt(index,color.setRGB(u.team,sat(u.shock*2.76+.107),u.shock>0?u.shock/.34:(t*.31)%1));
            shield.instanceColor.needsUpdate=true
         }
      }
      if(u.flag&&shielded&&dist<395&&(selected||sim.player.target?.section===GENERATOR)){
         const pin=anchor(u,GENERATOR);
         for(const q of sim.fleet.links(u.team)){
            const from=anchor(q,GENERATOR),to=pin.clone();
            const segment=f=>from.clone().lerp(to,f).add(V(0,9*Math.sin(f*PI),0));
            const k=(q.index*.39+t*.49)%1,beam=u.team?0xff974b:0x38e8ff;
            for(let i=1;i<=8;i++)fx.flares.segment(segment((i-1)/8),segment(i/8),.114,beam,.52);
            fx.flares.segment(segment(Math.max(0,k-.061)),segment(k),.372,beam,1.4);
            fx.glow(segment(k),2.87,beam,1.31)
         }
      }
      if(u.wreck>0){
         for(const [i,z] of [-28,-16,21,4].entries()){
            const k=(u.wreck-i*.48)/1.27;
            if(k<=0||k>=1)continue;
            const p=V(i%2?5:-5,4,z).applyMatrix4(main);
            const radius=(13+38*Math.sqrt(k))*u.size;
            fx.fireballs.add(p,radius,radius,1,new T.Color(k,0,0),fx.cameraQ);
            fx.glow(p,radius*1.44,0xff8034,1.89*(1-k))
         }
      }
      if(!shielded||!drive||dead||u.hp<u.max*.5){
         const fire=(pos,size)=>{
            fx.glow(pos,(size+.6*Math.sin(t*31))*u.size,0xff3915,1.31);
            fx.glow(pos,size*.56*u.size,0xffc878,1.6)
         };
         if(!shielded)fire(at(u,0,4,44),6);
         if(!drive)for(const side of [-1,1])fire(at(u,side*4.42,0,-45),10);
         if(dead)fire(at(u,0,7.3,6),10);
         if(u.hp<u.max*.5)fire(at(u,2,11,-18),15)
      }
   }
}
