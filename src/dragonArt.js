import {V,PI,TAU,sat,rand,smoothstep as ease} from './common.js';
import {colors,impactAt,volley,healing,flurry,barrage} from './dragon.js';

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
   if(a.moonWard>0){
      const shine=sat(a.moonWard*3);
      for(const side of [-1,1]){
         const angle=t*2.74+side*PI*.5;
         arc(fx,p,f,r,3.27,angle,angle+1.11,.57*side,colors.moon,shine*.37)
      }
      if(dt>0&&Math.random()<dt*14)fx.chunk(at(a,1).addScaledVector(r,rand(-3,3)),V(0,9,0),colors.moon,.068,.64,'spark')
   }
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
   if(form==='lion'||form==='phoenix'){
      const gem=rig.reactor.getWorldPosition(V());
      const fire=form==='phoenix',pulse=fire?.5+.5*Math.cos((h.t-volley.start)*TAU/volley.period):sat(a.fired/.22);
      fx.glow(gem,1.57+1.86*pulse,fire?0xff580e:0xff001a,.77+pulse*.41);
      fx.glow(gem,.95+pulse,white,.87);
      if(!fire){
         for(let j=0;j<3;j++){
            const w=t*24+j*TAU/3;
            arc(fx,gem,r,V(0,1,0),1.1+.46*pulse,w,w+1.8,0,c,pulse)
         }
      }
   }
   if(h?.kind==='slash'){
      const {base,tip}=rig.blades[0],shine=Math.sin(PI*sat(u));
      fx.beam(base.getWorldPosition(V()),tip.getWorldPosition(V()),.18,gold,shine)
   }
   if(!h||i==null)return;
   if(i===7){
      const v=h.t,spread=sat((v-barrage.start)/barrage.period);
      const beat=(v-barrage.start)/barrage.period;
      const charge=ease(v,0,.26)*(1-ease(v,.53,.74));
      const pulse=beat<0||beat>=barrage.count?0:1-(beat%1);
      const orb=rig.arms[0].wrist.getWorldPosition(V()).lerp(rig.arms[1].wrist.getWorldPosition(V()),.5);
      const size=charge*(1.35-.61*spread+.62*pulse);
      fx.glow(orb,size*4.4,0x00caff,.89);
      fx.glow(orb,size*2.5,0xeaffff,1);
      if(charge>0){
         const up=V(0,1,0);
         for(let j=0;j<8;j++){
            const theta=TAU*j/8+t*9;
            const q=orb.clone().addScaledVector(r,Math.cos(theta)*size).addScaledVector(up,Math.sin(theta)*size);
            q.addScaledVector(f,.58*Math.sin(theta*3)*size);
            fx.ice.add(q,size*.17,size*.34,size*.17,0x99f7ff,rig.body.quaternion);
            if(dt>0&&v<.31&&Math.random()<dt*14){
               const out=V().randomDirection().multiplyScalar(3.7);
               fx.chunk(orb.clone().add(out),out.multiplyScalar(-6),0x90eaff,.089,.16,'spark')
            }
         }
         if(pulse>0){
            const dist=1-pulse;
            arc(fx,orb.clone().addScaledVector(f,dist*3),r,up,1.13+dist*2.05,0,TAU,0,0x5bd9ff,pulse*.67)
         }
      }
      return
   }
   const tip=rig.blades[0].tip.getWorldPosition(V());
   const base=rig.blades[0].base.getWorldPosition(V());
   if(i===4){
      if(!rig.blades[0].node.visible)return;
      const v=h.t,build=ease(v,0,1.39),glow=build*(1-ease(v,impactAt+.14,2.36));
      const up=tip.clone().sub(base).normalize();
      fx.beam(base,tip,.28+.46*build,c,glow);
      fx.glow(tip,3+4*build,white,.87*glow);
      if(v>1.56&&v<1.99){
         const hand=rig.arms[0].wrist.getWorldPosition(V());
         const angle=-.49+2.5*ease(v,1.56,1.94);
         arc(fx,hand,V(0,1,0),f,base.distanceTo(tip),-.49,angle,0,white,.97*(1-ease(v,1.82,1.99)))
      }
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
      if(a.awake){
         const w=ease(h.t,0,.14)*(1-ease(h.t,.78,.92));
         fx.beam(base,tip,.36,c,w);
         const guard=base.clone().lerp(tip,.18).addScaledVector(f,1.29);
         for(const side of [-1,1])arc(fx,guard,r,V(0,1,0),4.48,side*.14,side*2.96,0,gold,w*.74)
      }else{
         const q=rig.shield.getWorldPosition(V()),w=ease(h.t,.24,.35)*(1-ease(h.t,.98,1.1));
         const pulse=w*(.56+.44*Math.cos(TAU*(h.t-healing.start)/healing.period));
         fx.glow(q,3+6*pulse,0xfff0a2,.49+.31*pulse);
         if(w>0){
            const floor=at(a,.21);
            for(let j=0;j<9;j++){
               const theta=t*1.93+TAU*j/9;
               const side=f.clone().multiplyScalar(Math.cos(theta)).addScaledVector(r,Math.sin(theta));
               const ray=q.clone().addScaledVector(side,1.44),end=floor.clone().addScaledVector(side,5.3);
               fx.beam(ray,end,.028+.072*pulse,j%3?c:white,w);
               if(dt>0&&Math.random()<dt*5)fx.chunk(ray,end.sub(ray).multiplyScalar(2.1),white,.11,.47,'spark')
            }
            const drop=((h.t-.24)/healing.period)%1;
            arc(fx,q.clone().lerp(floor,drop),f,r,1.44+drop*3.86,0,TAU,0,c,w)
         }
      }
   }else if(i===2&&!a.awake){
      for(const {wing,s} of rig.arms){
         const q=wing.localToWorld(V(s*5,1.21,-.3));
         if(dt>0&&Math.random()<dt*56)fx.chunk(q,f.clone().multiplyScalar(-14),0xff4c10,1.34,.27,'flame')
      }
   }else if(!a.awake&&(i===6||i===3)){
      if(i===6&&h.t<.28){
         const crown=rig.crest.localToWorld(V(0,1.29,.58));
         const gain=1-ease(h.t,.18,.28);
         fx.glow(crown,3.22,0xffcc3c,gain);
         for(const side of [-1,1]){
            const sky=crown.clone().addScaledVector(r,side*3.16).add(V(0,12,0));
            fx.lightPaths.arc(sky,crown,crown.clone().sub(sky).normalize(),sky.distanceTo(crown),t,side*27,gain)
         }
         if(h.t>=.195){
            arc(fx,crown,f,r,1.4+3.82*(1-gain),0,TAU,0,gold,gain);
            fx.glow(crown,7,white,gain)
         }
      }
      const cold=0x6fe3ff,charge=ease(h.t,0,.19)*(1-ease(h.t,.31,.44));
      // Run the icy light up the articulated tail before it reaches the blade.
      if(h.t<.32){
         const wave=h.t*61;
         for(let j=0;j<rig.tail.length;j++){
            const glow=sat(1-Math.abs(rig.tail.length-1-j-wave)/4.2);
            if(glow)fx.glow(rig.tail[j].getWorldPosition(V()),2.25*glow,cold,glow)
         }
         const travel=ease(h.t,.135,.31);
         const orb=base.clone().lerp(tip,travel);
         fx.glow(orb,1.41+4.74*travel,cold,charge);
         if(travel>0)fx.beam(base,orb,.54,cold,charge);
         if(i===6&&h.t>=.195){
            const crown=rig.head.localToWorld(V(0,2.08,.71));
            fx.glow(crown,2.78,white,charge);
            if(h.t>.14)fx.lightPaths.arc(crown,orb,orb.clone().sub(crown).normalize(),crown.distanceTo(orb),t,9,charge,0xfdd233,0xc7faff)
         }
      }else if(i===3){
         const fade=1-ease(h.t,.49,.72);
         for(let j=0;j<3;j++){
            const d=9+29*ease(h.t,.31+.051*j,.48+.07*j);
            arc(fx,p,f,r,d,-1.1,1.1,1.4-j,cold,fade);
            if(dt>0&&Math.random()<dt*51){
               const theta=rand(-1,1),wind=f.clone().multiplyScalar(Math.cos(theta)).addScaledVector(r,Math.sin(theta));
               const q=p.clone().addScaledVector(wind,d*.76);
               fx.chunk(q,wind.multiplyScalar(26).add(V(0,rand(-13,14),0)),0xb4ebff,.17,.28,'spark')
            }
         }
      }else if(h.t<.7)fx.glow(tip,3.13,cold,1-ease(h.t,.5,.7))
   }else{
      fx.beam(base,tip,.22,gold);
      if(i===6&&h.t>.21)arc(fx,p,f,r,7+14*ease(h.t,.21,.43),-TAU*u,TAU*(1-u),.12,gold,1-ease(h.t,.45,.66));
      if(i===3&&h.t>.32)arc(fx,p,f,V(0,1,0),10,-.36,1.58*ease(h.t,.32,.49),0,white,1-ease(h.t,.49,.63));
      if(i===2&&h.tick){
         const age=h.t-(flurry.start+(h.tick-1)*flurry.period);
         arc(fx,p,f,r,8+19*ease(age,0,.16),-1.39,1.39,(h.tick%2?1:-1)*3.37,white,1-ease(age,.08,.16))
      }
   }
}
