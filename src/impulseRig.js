import {fitPole,posePole} from './impulsePole.js';
import {fitKnife} from './impulseKnife.js';
import {impulseArms,hold,raiseShield,markSword} from './impulseArms.js';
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
      links['skirt'+side].scale.set(1.055,1.026,1.022);
      links['pauldron'+side].scale.set(.762,.862,.924);
      ankle.scale.set(1.02,1,1.154)
   }
   for(const {arm,elbow,wrist} of r.arms){
      // Keep the elbow pivot and the palm-mounted weapons with the shortened links.
      armour(arm,1,.927,1);
      armour(elbow,1,.926,1);
      elbow.position.y=-1.262;
      wrist.position.y=-1.377;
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
// Hangar stance. Apply in link space after the idle clip has reset the
// skeleton. Keep the rack clear of the shoulders and let the rifle arm hang.
export function parkImpulse(r){
   const l=r.studio.links;
   l.chest.rotateX(.034).rotateY(-.082).rotateZ(-.08447).rotateX(.05126).rotateY(-.02285);
   l.head.rotateX(-.01238).rotateY(.15777);
   l.boomerangL.rotation.z=-.16;
   l.boomerangR.rotation.z=.16;
   l.boomerangL.rotateX(-.00458).rotateZ(.04372);
   l.boomerangR.rotateX(.0887).rotateZ(.12767);
   l.swordL.rotateZ(-.168).rotateX(-.12225);
   l.swordR.rotateZ(.09516).rotateX(.05614);
   l.upperArmL.rotateX(.01868).rotateZ(.1904);
   l.upperArmR.rotateX(.10476).rotateZ(-.07942);
   l.forearmL.rotateX(-.252);
   l.forearmR.rotateX(.00101);
   l.thighL.rotateY(.06251).rotateZ(.04599).rotateX(.00672);
   l.thighR.rotateY(.10708).rotateZ(-.04238).rotateX(.08376);
   l.footL.rotateY(.00297);
   l.footR.rotateY(.322);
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
   // Clip the folded knife to the aft bevel of the right hip, clear of the cuff.
   links.knifeCatch.position.set(-.881,.018,.052);
   links.knifeCatch.rotation.y=-1.69;
   const cut=h?.kind==='slash'||h?.kind==='thrust';
   const knife=!!h?.knife;
   // Slide the apron behind the centre rib to clear the left sword.
   const fold=!a.guard&&!knife&&(cut||a.awake||a.comboWait>0&&r.drawn>0);
   r.shieldFold+=((fold?1:0)-r.shieldFold)*(1-Math.exp(-dt*22));
   links.shieldSlide.position.y=.49*r.shieldFold;
   if(knife&&r.blades[0].base.parent!==r.blades[0].node)r.blades[0].node.add(r.blades[0].base);
   if(r.pole.draw||a.awake||h?.form||h?.spin){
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
      if(i&&h?.over&&h.heavy){
         const dir=axis.set(-.15,-.12,1).normalize();
         grip.parent.getWorldQuaternion(world).invert();
         grip.quaternion.copy(world.multiply(r.root.getWorldQuaternion(aim))).multiply(aim.setFromUnitVectors(UP,dir))
      }
      // The cockpit repositions the arms after this pass. A deployed
      // weapon has to stay a descendant of the actual palm for both passes.
      const parent=w===1?grip:r.body;
      if(blade.parent!==parent)parent.add(blade);
      if(w===1){
         blade.position.set(0,0,0);
         blade.rotation.set(0,0,0)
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
