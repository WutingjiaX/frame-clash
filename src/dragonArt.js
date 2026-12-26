import {V,PI,TAU,sat,rand,smoothstep as ease} from './common.js';
import {colors,impactAt} from './dragon.js';

const sky=[0xfe3658,0xff813d,0xffdc56,0x4affa3,0x46edff,0x217cff,0xce5aff];
const at=(a,y=4.27)=>a.p.clone().add(V(0,y,0));
const white=0xfffcda,gold=0xffa725;
function curtain(fx,a,f,r,c){
   const p=at(a);
   fx.ring(p,7,c,.32,f);fx.ring(p,6,c,.33);
   for(let j=0;j<18;j++){
      const theta=j*TAU/18;
      const out=f.clone().multiplyScalar(Math.sin(theta)).addScaledVector(r,Math.cos(theta));
      const start=at(a,1+Math.random()*5).addScaledVector(out,3.38);
      fx.chunk(start,out.multiplyScalar(7).add(V(0,17,0)),j%2?c:white,.069,.36,'spark',13)
   }
}
function arc(fx,p,f,r,rad,start,end,dy,color,alpha=1){
   let prev;
   for(let j=0;j<=16;j++){
      const ang=start+(end-start)*j/16;
      const q=p.clone().addScaledVector(f,rad*Math.cos(ang)).addScaledVector(r,rad*Math.sin(ang));
      q.y+=dy*(j/8-1);
      if(prev)fx.beam(prev,q,.18,color,alpha*Math.sin(PI*(j-.5)/16));
      prev=q
   }
}
export function dragonArt(fx,rec,a,t,dt,inside){
   const rig=rec.rig,form=rig.form;
   if(!form)return;
   const p=at(a),c=colors[form],f=V(Math.sin(a.yaw),0,Math.cos(a.yaw)),r=V(f.z,0,-f.x);
   const h=a.act,i=h?.dragon,u=h?h.t/h.len:0;
   if(rec.dragonForm!==form){
      if(rec.dragonForm){
         if(form==='base')fx.ring(p,4.5,colors[rec.dragonForm],.22,f);
         else curtain(fx,a,f,r,c)
      }
      if(form==='super'){
         rec.rainbow=t;
         for(let j=0;j<7;j++)fx.ring(p,9+j*.84,sky[j],.72+j*.038,f)
      }
      rec.dragonForm=form
   }
   if(inside)return;
   if(rig.summon){
      const left=rig.summon,hand=rig.arms[0].wrist.getWorldPosition(V());
      if(left>.67){
         const orb=hand.clone().add(V(0,19*ease(1-left,0,.33),0));
         fx.glow(orb,4.49,white,1);
         fx.beam(hand,orb,.28,gold,.87)
      }else if(left>.24){
         const edge=rig.blades[0].base.getWorldPosition(V());
         fx.glow(edge,4.5,white,.94);
         fx.beam(edge,rig.blades[0].tip.getWorldPosition(V()),.51,gold)
      }else fx.glow(hand,7.4,gold,left*4)
   }
   if(a.awake&&dt>0){
      if(t-rec.rainbow<1.1){
         const k=sat((t-rec.rainbow)/1.1);
         for(let j=0;j<7;j++){
            const q=at(a,4.1+3.4*Math.sin(PI*k)).addScaledVector(f,5-10*k);
            arc(fx,q,V(0,1,0),r,5.82+.23*j,0,TAU,0,sky[j],.6*(1-k*k))
         }
      }
      if(Math.random()<dt*61){
         const q=rig.arms[Math.random()<.5?0:1].wing.localToWorld(V(rand(-5,5),rand(-2,2),0));
         fx.chunk(q,V(rand(-2,2),rand(3,10),-3),gold,.071,.53,'spark',8)
      }
   }
   if(!h||i==null)return;
   const tip=rig.blades[0].tip.getWorldPosition(V());
   const base=rig.blades[0].base.getWorldPosition(V());
   if(i===4){
      const v=h.t,build=ease(v,0,1.39),glow=build*(1-ease(v,impactAt+.14,2.36));
      const up=tip.clone().sub(base).normalize();
      fx.beam(base,tip,.28+.46*build,c,glow);
      fx.glow(tip,3+4*build,white,.87*glow);
      if(!h.tick){
         if(dt>0&&Math.random()<dt*38){
            const theta=rand(0,TAU);
            const q=V(4*Math.cos(theta),0,4*Math.sin(theta)).add(base);
            fx.chunk(q,tip.clone().sub(q).multiplyScalar(2.7),gold,.09,.37,'spark')
         }
         for(let j=0;j<3;j++){
            const x=(v*1.31+j/3)%1;
            const center=base.clone().lerp(tip,x);
            const across=up.clone().cross(r).normalize();
            arc(fx,center,r,across,(.55+1.85*(1-x))*build,t*7+j,t*7+j+5.42,0,c)
         }
         const d=at(a,.24);
         arc(fx,d,f,r,4+build*3.8,t,t+TAU,0,gold);
         arc(fx,h.lock,f,r,3.42+Math.cos(t*9)*.27,-t,-t+TAU,0,c)
      }else{
         const k=sat((v-impactAt)/.59),q=h.lock.clone(),spread=1-k;
         const peak=q.clone().add(V(0,23*spread,0)),floor=q.clone().add(V(0,-4,0));
         fx.beam(peak,floor,1.78,c,spread);
         fx.beam(base.clone().addScaledVector(up,2),q,.67,c,spread);
         for(const s of [-1,1]){
            const end=floor.clone().addScaledVector(r,s*(2+12*k));
            fx.beam(floor,end,.49,gold,spread)
         }
         fx.glow(q,15*spread,gold,1.1*spread)
      }
   }else if(i===5){
      if(a.awake)fx.beam(base,tip,.29,c);
      else{
         const q=rig.halo.getWorldPosition(V());
         fx.glow(q,5,c,.47);
         for(let j=0;j<4;j++){
            const theta=t*5+PI*.5*j;
            const ray=q.clone().addScaledVector(f,Math.cos(theta)*2.85).addScaledVector(r,Math.sin(theta)*2.85);
            fx.beam(ray,p,.078,c)
         }
      }
   }else if(i===2&&!a.awake){
      fx.glow(p.clone().addScaledVector(f,1.91),3+Math.sin(t*56),0xff6126,1);
      for(const {wing,s} of rig.arms){
         const q=wing.localToWorld(V(s*5,1.21,-.3));
         if(dt>0)fx.chunk(q,f.clone().multiplyScalar(-14),0xff4c10,1.34,.27,'flame')
      }
   }else if(i===6&&!a.awake){
      if(h.t>.28&&h.t<.73){
         let from=tip;
         for(let j=1;j<=14;j++){
            const q=tip.clone().lerp(h.lock,j/14);
            if(j<14)q.add(V().randomDirection().multiplyScalar(1.38));
            fx.beam(from,q,.16,j%2?0x97efff:0xc698ff);from=q
         }
      }
   }else if(i===3&&!a.awake){
      if(h.t>.22){
         const distance=3+35*ease(u,.3,.99);
         arc(fx,p,f,r,distance,-1.11,1.11,1,0x7ce5ff);
         for(let j=0;j<6&&dt>0;j++){
            const q=p.clone().addScaledVector(f,distance*.81).addScaledVector(r,rand(-.61,.61)*distance);
            fx.chunk(q,V(rand(-6,6),rand(-9,13),0).addScaledVector(f,16),0xb4ebff,.12,.33,'spark')
         }
      }
   }else{
      fx.beam(base,tip,.22,gold);
      if(i===6)arc(fx,p,f,r,4+16*u,-TAU*u,TAU*(1-u),.12,gold);
      if(i===2)arc(fx,p,f,r,7+19*((h.t*6)%1),-1.39,1.39,(h.tick%2?1:-1)*2.9,white)
   }
}
