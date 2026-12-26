import {fitPole,posePole} from './impulsePole.js';
import {fitKnife} from './impulseKnife.js';
import {impulseArms,hold,raiseShield,markSword} from './impulseArms.js';
import {fitImpulseShell} from './impulseShell.js';
import {T,V,UP,PI,sat,smoothstep} from './common.js';

// A single mesh for each sword, in chest space on the rack and driven
// by the animated grip when drawn. Leave blade locators for ribbons and IK.
export function fitImpulse(r){
   // Resize the rigid shells and their local detail together. Leave the
   // joint scales alone so flexing the knee cannot shear the shin or foot.
   const links=r.studio.links;
   const armour=(part,x,y,z)=>{
      for(const child of part.children){
         if(child.isMesh||child.name.startsWith('micro'))child.scale.set(x,y,z)
      }
   };
   r.baseH=5.47;
   r.hip.position.y=r.baseH;
   r.body.position.y=.555;
   r.head.position.y=1.795;
   r.head.scale.setScalar(.748);
   armour(r.body,.789,.91,.892);
   armour(r.hip,.882,.93,.93);
   for(const {s,leg,knee,ankle} of r.legs){
      const side=s<0?'R':'L';
      leg.position.x=s*.621;
      links['upperArm'+side].position.x=s*1.122;
      links['pauldron'+side].position.x=s*1.122;
      knee.position.y=-2.15;
      ankle.position.y=-2.61;
      armour(leg,.95,-knee.position.y/1.834,.967);
      armour(knee,.946,-ankle.position.y/2.104,.95);
      links['greave'+side].scale.set(.946,-ankle.position.y/2.104,.95);
      fitImpulseShell(links,side,s);
      ankle.scale.set(1.02,1,1.154)
   }
   for(const b of r.blades){
      for(const child of b.node.children)if(child!==b.base)child.visible=false;
      for(const child of b.base.children)if(child!==b.tip)child.visible=false
   }
   fitKnife(r);fitPole(r);
   r.drawn=0;r.shieldFold=0;
   // Small link-local parts are shared across actors, visibility is per instance.
   const detail=Object.values(r.studio.links).filter(link=>link?.name?.startsWith('micro'));
   // Recesses have baked AO. Keep only the load-bearing shapes in shadow maps.
   for(const part of detail)part.traverse(o=>{if(o.isMesh)o.castShadow=false});
   let near=true;
   r.setDetailDistance=distanceSq=>{
      const next=distanceSq<(near?46*46:39*39);
      if(near===next)return;
      near=next;
      for(const part of detail)part.visible=near
   };
}
const world=new T.Quaternion(),aim=new T.Quaternion(),axis=V(),tmp=V();
function relative(root,node,weight){
   const parent=root.parent;
   parent.getWorldQuaternion(world).invert();
   root.position.lerp(parent.worldToLocal(node.getWorldPosition(tmp)),weight);
   root.quaternion.slerp(node.getWorldQuaternion(aim).premultiply(world),weight)
}
export function poseImpulse(r,a,dt){
   const links=r.studio.links,h=a.act;
   const cut=h?.kind==='slash'||h?.kind==='thrust';
   const knife=!!h?.knife;
   // Slide the apron behind the centre rib to clear the left sword.
   const fold=!a.guard&&!knife&&(cut||a.awake||a.comboWait>0&&r.drawn>0);
   r.shieldFold+=((fold?1:0)-r.shieldFold)*(1-Math.exp(-dt*22));
   links.shieldSlide.position.y=.49*r.shieldFold;
   if(knife&&r.blades[0].base.parent!==r.blades[0].node)r.blades[0].node.add(r.blades[0].base);
   if(r.pole.draw||a.awake||h?.form){
      if(!h?.knife)impulseArms(r,a,null);
      if(posePole(r,a,h,dt,hold,relative)){
         if(knife)impulseArms(r,a,h);
         return
      }
   }
   const out=!knife&&(cut||a.comboWait>0&&r.drawn>0&&!a.aim&&!a.guard);
   r.drawn=knife?0:sat(r.drawn+(out?dt*12:-dt*8));
   if(cut&&!knife&&h.t/h.len>.18)r.drawn=1;
   const w=smoothstep(r.drawn,0,1);
   for(const [i,b] of r.blades.entries()){
      const l=i?'L':'R',blade=links['sword'+l];
      const grip=b.node;
      markSword(b);
      r.arms[i].gunRoot.visible=!i&&!knife&&w<.05;
      grip.visible=knife?!i:w>.05;
      if(h?.spin){
         // Join the two pommels end to end, turning around the right palm.
         const angle=(h.t/h.len-h.contact)*PI*2.8;
         axis.set(Math.sin(angle),.115*Math.sin(2*angle),Math.cos(angle)).normalize();
         if(i)axis.negate();
         grip.parent.getWorldQuaternion(world).invert();
         grip.quaternion.copy(world.multiply(r.root.getWorldQuaternion(aim))).multiply(aim.setFromUnitVectors(UP,axis))
      }else if(i&&h?.over&&h.heavy){
         const dir=axis.set(-.15,-.12,1).normalize();
         grip.parent.getWorldQuaternion(world).invert();
         grip.quaternion.copy(world.multiply(r.root.getWorldQuaternion(aim))).multiply(aim.setFromUnitVectors(UP,dir))
      }
      // The cockpit repositions the arms after this pass. A deployed
      // weapon has to stay a descendant of the actual palm for both passes.
      const linked=h?.spin&&i;
      const parent=w===1?(linked?r.blades[0].node:grip):r.body;
      if(blade.parent!==parent)parent.add(blade);
      if(w===1){
         blade.position.set(0,linked?-1.74:0,0);
         blade.rotation.set(0,0,linked?PI:0)
      }else{
         // StudioMotion restores the authored rack pose before each frame.
         // Fan the full-length swords past the calves, guards facing outward.
         const side=i?1:-1;
         blade.rotateZ(-side*.061);
         if(i)blade.rotateY(PI);
         if(w){
            relative(blade,grip,w);
            const clearance=Math.sin(PI*w);
            blade.position.x+=side*1.64*clearance;
            blade.position.y+=1.09*clearance
         }
      }
      links['plasma'+l].visible=w>.62
   }
   impulseArms(r,a,h);
   if(r.guard>.001&&!h&&!a.down&&!a.dead)raiseShield(r)
}
