import {markSword} from './impulseArms.js';
import {T,V,PI,group,sat,lerp,smoothstep} from './common.js';
import {swingProgress} from './swingMotion.js';
import {rearEdge,spinWindow} from './impulseForm.js';

// The two existing Excaliburs share an axle, not two independently animated
// wrist rotations. The far edge and its trail use that same rigid transform.
const half=.87,mid=V(),dir=V(),point=V(),other=V(),local=V(),temp=V();
const rot=new T.Quaternion(),inv=new T.Quaternion(),flip=new T.Quaternion().setFromAxisAngle(V(0,0,1),PI);
const roll=new T.Quaternion(),normal=V(),tangent=V(),basis=new T.Matrix4();
const ease=smoothstep;
export function fitPole(r){
   const collar=group(r.blades[0].node,0,-half,0);
   collar.name='MMI-710 / bayonet lock';
   for(const [y,radius,h,c] of [[0,.19,.34,0x202937],[-.15,.215,.063,0xbec6da],[.15,.215,.063,0xbec6da],[0,.207,.075,0xff294a]]){
      const m=new T.Mesh(new T.CylinderGeometry(radius,radius,h,12),
         c===0xff294a?new T.MeshBasicMaterial({color:c}):new T.MeshStandardMaterial({color:c,metalness:.68,roughness:.34}));
      m.position.y=y;collar.add(m)
   }
   collar.visible=false;
   r.pole={collar,locked:false,draw:0,last:V(),from:V(),lastDir:V(),fromDir:V(),number:-1}
}
function restore(r){
   const p=r.pole;p.locked=p.collar.visible=false;
   for(const [i,b] of r.blades.entries()){
      if(b.base.parent!==b.node)b.node.add(b.base);
      markSword(b)
   }
}
// Local angles measured from the forward axis. The second, fourth and
// rising cuts strike with the opposite end of the weapon.
function motion(r,a,h,u){
   const phase=u-h.contact;
   const s=ease(phase,-.255,.238),arc=2*s-1,drive=Math.sin(PI*s);
   let yaw=arc*1.52,pitch=-.34*arc,twist=.57*arc,lean=.18*drive;
   mid.set(-1.38*drive,5.58,1.62+.32*drive);
   switch(h.spin?'wheel':h.form){
      case 'reap':
         pitch=.33*arc-.12;mid.y=5.06+.52*s;
         if(h.style==='stab'||h.style==='counter'){yaw=arc*.69;mid.z=1.1+drive*1.18}
         if(h.style==='lift'||h.style==='dive')pitch=arc*(h.style==='lift'?1.02:-1.02);
         break;
      case 'reverse':
         yaw=arc*1.56;pitch=-.42*arc;twist=-.59*arc;mid.y=5.85-.82*s;break;
      case 'vault':
         yaw=arc*1.31;pitch=.83*arc;mid.y=4.26+s*2.05;lean=-.26*arc;break;
      case 'return':
         yaw=arc*1.61;pitch=.09;mid.y=5.81-.47*s;twist=-.77*arc;break;
      case 'breaker':
         yaw=arc*1.15;pitch=-1.16*arc;mid.y=7.6-3.59*s;lean=.37*arc;break;
      case 'wheel':{
         // Wind up into the first live angle and brake after the last.
         // Do not show another full-speed cut while the blades are stowing.
         const edge=Math.max(spinWindow.start,Math.min(phase,spinWindow.end));
         const sweep=edge+.036*Math.tanh((phase-edge)/.036);
         yaw=PI*(sweep*3.65+Math.tanh(sweep*11)*.49);
         pitch=.10*Math.sin(yaw);
         mid.set(-1.32*Math.cos(yaw),4.98+.29*Math.sin(2*yaw),.86);
         twist=.77*Math.sin(yaw);break;
      }
      case 'lance':
         yaw=-.77+.77*ease(u,.14,.46);pitch=-.19;
         mid.set(-1.74,5.03,lerp(.16,2.25,ease(u,.12,.51))-.53*ease(u,.56,.92));
         twist=-.53+.89*ease(u,.09,.49);lean=.38*ease(u,.16,.46);break;
      case 'lever':
         yaw=.64*arc;pitch=-.94+2.09*s;mid.set(-1.58,4.35+2.18*s,1.51);
         twist=.46*arc;lean=-.36*arc;break;
      case 'cross':
         yaw=1.45*arc;pitch=-.63*arc;mid.y=6.98-2.39*s;twist=.79*arc;break;
      case 'rise':
         yaw=1.31*arc;pitch=.89*arc;mid.y=4.22+2.74*s;twist=-.68*arc;break;
      case 'cleave':{
         // Lift, hold the weight above the head, drive down through the
         // reactor and stay low through the rebound. Contact is at 62.2%.
         const lift=ease(u,.052,.405),drop=ease(u,.49,.749),settle=ease(u,.805,1);
         const high=lift*(1-drop);
         mid.set(-1.46*high-1.35*Math.sin(PI*drop),5.33+3.25*lift-4.74*drop+1.49*settle,1.85-.50*high);
         yaw=-1.55*(1-lift)-.08*high+.15*drop-1.67*settle;
         pitch=.08+1.63*lift-2.245*drop+.61*settle;
         twist=-.45*high+.24*drop;lean=-.27*lift+.75*drop-.48*settle;
         if(h.dock===false&&u<.48){
            // The reverse uppercut leaves the lead edge low. Carry that
            // momentum around the shoulder, rejoining the common strike
            // before the downswing and its baked contact window.
            const roll=ease(u,0,.48),coil=Math.sin(PI*roll);
            yaw=-1.79-2*PI*roll+1.71*ease(u,.26,.48);
            pitch-=.64*(1-roll)+.48*coil;
            mid.x-=.66*coil;mid.y+=.65*coil;
            twist-=1.04*coil;lean-=.16*coil
         }
         break
      }
   }
   if(rearEdge(h))mid.x*=-1;
   r.body.rotation.set(lean,twist,-.14*twist,'YXZ');
   r.head.rotation.y=-twist*.74;
   r.head.rotation.x=-.58*lean;
   dir.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
   if(h.aimVector&&(!h.spin||a.bladeBind)){
      const focus=h.spin?1:1-ease(Math.abs(phase),.028,h.form==='cleave'?.096:.14);
      local.copy(h.aimVector).applyQuaternion(r.root.getWorldQuaternion(inv).invert()).sub(mid).normalize();
      if(h.spin&&dir.dot(local)<0)local.negate();
      dir.lerp(local,focus).normalize()
   }else if(h.form==='cleave'){
      // The neutral bake also aims at the centre of a level opponent.
      dir.lerp(local.set(0,4.28,6.25).sub(mid).normalize(),1-ease(Math.abs(phase),.028,.096)).normalize()
   }
   if(rearEdge(h))dir.negate()
}
// The primary hand stays planted. On long sweeps the off hand slides off
// to counterbalance and catches its own grip as it comes back within reach.
function poseHand(r,i,hand,rotation,hold,weight=1){
   hold(r,i,hand,rotation,weight);
   return r.root.worldToLocal(r.arms[i].wrist.getWorldPosition(temp))
}
export function posePole(r,a,h,dt,hold,relative){
   const p=r.pole,cut=h?.kind==='slash'||h?.kind==='thrust',motionOn=!!(h?.form||h?.spin);
   const waiting=a.awake&&!cut&&!a.dead&&!a.down;
   const sidearm=a.awake&&(h?.knife||!cut&&a.aim>0);
   const active=motionOn||waiting||sidearm;
   const old=p.draw;
   p.draw=sat(p.draw+(active?dt*2.18:-dt*3.72));
   if(motionOn||sidearm)p.draw=1;
   if(!active&&(cut||a.dead||a.down))p.draw=0;
   if(!p.draw){
      if(old)restore(r);
      p.ready=false;return false
   }
   const u=motionOn?swingProgress(h):0;
   const lock=h?.dock?ease(u,0,.178):ease(p.draw,.49,.91);
   const out=ease(p.draw,0,.54);
   const separated=(1-lock)*1.33;
   const {swordR,swordL,plasmaR,plasmaL}=r.studio.links;

   if(motionOn)motion(r,a,h,u);
   else{
      const turn=ease(p.draw,.24,.83);
      mid.set(0,5.21+.36*(1-lock),1.67);
      dir.set(-1,.17*lock+.82*(1-turn),.15*lock-.64*(1-turn)).normalize()
   }
   if(sidearm){
      mid.set(2.89,5.26,1.13);
      dir.set(.16,-.34,-1).normalize()
   }
   // Smooth the hand-off from the exact outgoing blade axis. Never lag
   // the authoritative contact pose, including low frame rate replays.
   if(p.ready&&motionOn&&(a.attackNum!==p.number||!p.moving)){
      p.blend=true;
      p.from.copy(p.last);p.fromDir.copy(p.lastDir)
   }
   if(!motionOn)p.blend=false;
   if(motionOn&&p.blend&&u<.19){
      const w=ease(u,0,Math.min(.19,h.contact-.092));
      mid.lerp(p.from,1-w);
      dir.lerp(p.fromDir,1-w).normalize()
   }
   if(!motionOn&&p.ready&&out===1&&!sidearm){
      const weight=Math.exp(-dt*17);
      mid.lerp(p.last,weight);dir.lerp(p.lastDir,weight).normalize()
   }
   p.moving=motionOn;
   p.last.copy(mid);p.lastDir.copy(dir);p.ready=true;p.number=a.attackNum;
   // Keep a continuous flat of the blade through the overhead vertical.
   normal.set(0,1,0);
   if(h?.form==='cleave')normal.set(1,0,0);
   tangent.crossVectors(dir,normal).normalize();
   normal.crossVectors(tangent,dir);
   rot.setFromRotationMatrix(basis.makeBasis(normal,dir,tangent.negate()));
   const lead=sidearm||motionOn&&rearEdge(h)?1:0;
   const sign=lead?-1:1,primary=r.blades[lead];
   const pivot=primary.node;
   point.copy(mid).addScaledVector(dir,sign*(half+separated));
   if(lead)rot.multiply(flip);
   const palm=poseHand(r,lead,point,rot,hold,out);
   other.copy(palm).addScaledVector(dir,-sign*2*half);
   if(lock<1)other.lerp(local.copy(mid).addScaledVector(dir,-sign*(half+separated)),1-lock);
   if(!sidearm){
      const reach=r.root.worldToLocal(r.arms[1-lead].arm.getWorldPosition(local)).distanceTo(other);
      const release=ease(reach,2.72,3.45)*lock;
      other.lerp(local.set(sign*2.5,5.24,.55),release);
      poseHand(r,1-lead,other,roll.copy(rot).multiply(flip),hold,out)
   }
   p.locked=lock===1;p.collar.visible=p.locked;
   if(p.collar.parent!==pivot)pivot.add(p.collar);
   for(const [i,sword] of [swordR,swordL].entries()){
      const b=r.blades[i],back=i!==lead&&p.locked;
      if(out<1){
         if(sword.parent!==r.body)r.body.add(sword);
         relative(sword,b.node,out);
         sword.position.x+=(i?1:-1)*Math.sin(PI*out)*1.88;
         sword.position.y+=Math.sin(PI*out)*1.42;
         continue
      }
      const parent=back?pivot:b.node;
      if(sword.parent!==parent)parent.add(sword);
      sword.position.set(0,back?-half*2:0,0);
      sword.rotation.set(0,0,back?PI:0);
      if(!sidearm||i)b.node.visible=true;
      if(!h?.knife||i){
         if(b.base.parent!==sword)sword.add(b.base);
         markSword(b)
      }
   }
   plasmaR.visible=plasmaL.visible=out>.65;
   r.arms[0].gunRoot.visible=!!sidearm&&!h?.knife;
   r.drawn=out;
   return true
}
