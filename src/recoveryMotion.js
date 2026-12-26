import {SIEGE} from './content/roster.js';
import {T,V,PI,TAU,group,smoothstep,sat,SI,SF} from './common.js';
import {rise,skid,recovery} from './knockdown.js';

// The outer node stays in simulation space. Articulated armour and stowed
// weapons roll together around the centre of mass. Flying payloads stay free.
export function installCradle(rig,chair=null){
   const pivot=rig.cradle=group(rig.root);
   pivot.name='Recovery pivot';
   pivot.add(chair||rig.hip);
   if(rig.pack)pivot.add(rig.pack);
   if(rig.rocketMount)pivot.add(rig.rocketMount.pivot);
   if(rig.pt)pivot.add(rig.pt.cannon,...rig.pt.guns.map(g=>g.barrelRoot))
}
const q=new T.Quaternion(),angles=new T.Euler(),identity=new T.Quaternion();
const blend=(node,w,x,y,z)=>node.quaternion.slerp(q.setFromEuler(angles.set(x,y,z,'YXZ')),w);
// Resting pitch and camber in radians. Keep both angles together so a
// new frame without a calibrated pose still gets a complete transform.
const neutralRest=[1.57,.13];
const restAngles={
   0:[1.57,.09],1:[1.626,.15],2:[1.599,.12],3:[1.571,.16],
   4:[1.60,.094],5:[-1.59,.04],6:[1.609,.184],7:[1.55,.1],
   [SF]:[1.59,.158],[SI]:[1.58,.10]
};
// The extended forearm shield needs more bank when it lands underneath.
const swordShieldRest=[1.53,.24];

export function poseRecovery(rig,a){
   const pivot=rig.cradle,d=a.down||a.tech&&a.techDown;
   pivot.position.setScalar(0);pivot.quaternion.identity();
   rig.floorWeight=rig.bounce=rig.jetPulse=0;
   if(!d)return;
   const left=a.down?(a.poseFall??a.fall):a.techFromFall,elapsed=d.duration-left;
   const swivel=a.tech?smoothstep(a.tech/a.techDuration,.05,1):1;
   const up=sat(1-left/rise),slide=d.groundAt?Math.max(0,d.groundAt-left):0;
   const close=smoothstep(elapsed,.016,.24)*swivel;
   const brace=smoothstep(up,0,.38)*(1-smoothstep(up,.48,.96));
   const wing=d.move==='left'?-1:d.move==='right'?1:0;
   const load=d.move==='lift'?smoothstep(up,.08,.31):smoothstep(up,.18,.88);
   const release=smoothstep(up,.07,.96);
   const roll=wing*TAU*smoothstep(up,.035,.955);
   const tuck=wing?Math.sin(PI*up)**2:0;
   const contact=slide>0?sat(slide/skid):0;
   const shock=Math.sin(PI*contact)*Math.exp(-2.2*contact);
   const bounce=sat(slide/.174);
   const prone=close*(1-release);
   const height=rig.baseH||3.7;
   let pitch,yaw,bank;
   if(d.space){
      // One continuous tumble. Retro jets oppose the spin before the stick
      // choice kicks in. Finish at a whole turn so the last frame is neutral.
      const u=sat(elapsed/(d.duration-rise));
      pitch=-TAU*(1-(1-u)**1.72);
      bank=d.side*.95*Math.sin(PI*u)*Math.sin(PI*u*1.32)+roll;
      yaw=d.side*.64*Math.sin(PI*u);
      rig.jetPulse=swivel*(smoothstep(u,.5,.71)*(1-smoothstep(u,.83,1)))
   }else{
      // The impact recoils through the shoulders, then the pilot catches
      // the fall on a forearm and knee, keeping the backpack off the deck.
      const lean=smoothstep(elapsed,.07,Math.max(.21,d.duration-recovery-.025));
      const crash=1-smoothstep(contact,0,.9);
      const id=rig.custom?0:rig.id;
      const [restPitch,camber]=id===SI&&d.side<0?swordShieldRest:restAngles[id]??neutralRest;
      pitch=-.31*Math.sin(PI*sat(elapsed/.212))+restPitch*lean*(1-release)+
          (rig.hip?1:-1)*(.10*shock-.11*brace);
      yaw=(id===SIEGE?-1:d.side)*.16*lean*(1-release);
      bank=((id===SIEGE?-1:-d.side)*camber*lean+d.side*(.082*crash*lean-.109*shock))*(1-release)+roll;
      rig.floorWeight=swivel*smoothstep(elapsed,.08,d.duration-recovery)*(1-smoothstep(up,.76,1));
      rig.bounce=swivel*(.34*4*bounce*(1-bounce)+.72*tuck);
      if(!d.groundAt&&left<=rise||a.alt>.04&&d.move==='lift')rig.floorWeight*=1-load;
   }
   pivot.rotation.set(pitch,yaw,bank,'ZXY');
   if(swivel<1)pivot.quaternion.slerp(identity,1-swivel);
   pivot.position.set(0,-height,0).applyQuaternion(pivot.quaternion).y+=height;
   const active=!!wing||d.move==='back'||d.move==='lift';
   rig.jetPulse+=active?Math.sin(PI*up)**2*(d.move==='lift'?1.45:1.05):.43*brace;

   if(!rig.hip){
      rig.seat.rotateY(-.19*d.side*prone);
      rig.head.rotateX(.22*prone-.37*brace);
      rig.arms[0].rotateZ(-.42*prone);rig.arms[1].rotateZ(.56*prone);
      rig.coffee.rotateX(-.46*prone);return
   }
   const w=Math.min(1,prone+brace*.66+tuck);
   rig.hip.position.lerp(qOrigin.set(0,height,0),w);
   blend(rig.hip,w,0,0,0);
   blend(rig.body,w,.06-.38*brace,d.side*.098,-d.side*.06);
   blend(rig.head,w,-.29-.31*brace,d.side*.28,.07*d.side);
   for(const {leg,knee,ankle,s} of rig.legs){
      const lead=s===d.side?1:0;
      const fold=lead*(.31+.65*brace)+.52*tuck;
      blend(leg,w,-.08-fold-.36*brace,s*.14,s*(.15+.21*lead));
      blend(knee,w,.19+1.4*fold+.81*brace+.19*shock,0,0);
      blend(ankle,w,-.25-.21*fold,s*.15,0)
   }
   for(const {arm,elbow,s,gunRoot,pauldron} of rig.arms){
      blend(arm,w,.33-.42*brace,s*.25,s*(.62-.34*tuck-.12*brace));
      blend(elbow,w,-.93-.42*brace+.25*shock,0,0);
      if(pauldron)blend(pauldron,w,.04,0,.13*s);
      if(gunRoot){
          // The muzzle lies parallel to the floor instead of burying itself
          // under the arm when normal aiming IK relinquishes the wrist.
          q.copy(rig.hip.quaternion).multiply(rig.body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
          q.multiply(muzzle.setFromEuler(angles.set(-1.53,s*.21,0,'YXZ')));
          gunRoot.quaternion.slerp(q,w)
      }
   }
}
const qOrigin=V(),muzzle=new T.Quaternion();

// Compute the lowest visible armour vertex, rejecting whole meshes first.
// Only evaluated while landing. This follows a moving rifle, shoulder,
// chair or wing instead of assuming a single chassis radius.
let bottom;
const instance=new T.Matrix4();
function support(o,matrix=o.matrixWorld){
   if(!o.isMesh||o.isSprite||o.material?.transparent||!o.geometry?.attributes?.position)return;
   const g=o.geometry,p=g.attributes.position,m=matrix.elements;
   if(!g.boundingBox)g.computeBoundingBox();
   const {min,max}=g.boundingBox;
   const x=m[1],y=m[5],z=m[9],h=m[13];
   if(h+x*(x<0?max:min).x+y*(y<0?max:min).y+z*(z<0?max:min).z>=bottom)return;
   for(let i=0;i<p.count;i++)bottom=Math.min(bottom,h+x*p.getX(i)+y*p.getY(i)+z*p.getZ(i))
}
export function settleRecovery(rig,a){
   if(!rig.floorWeight&&(!a.down||a.down.space||rig.custom))return;
   const pivot=rig.cradle;
   pivot.updateWorldMatrix(true,true);
   bottom=Infinity;
   pivot.traverseVisible(support);
   // The fin blades share GPU instances. Only docked leaves follow the hull.
   if(rig.motion)for(const {mesh,links} of rig.motion.batches){
      for(let i=0;i<links.length;i++){
         const ix=Number(links[i].name.at(-1));
         if(dockWeight(a.nodes?.[ix])<1)continue;
         mesh.getMatrixAt(i,instance);
         support(mesh,instance.premultiply(rig.root.matrixWorld))
      }
   }
   const base=rig.root.matrixWorld.elements[13];
   // The module coupler cap protrudes just beyond the shoulder surface.
   const gap=a.rack?.069:.028;
   const clearance=rig.custom?-(rig.baseH-1.59):Number.isFinite(bottom)?base-bottom+gap:0;
   const offset=Math.max(clearance*rig.floorWeight,clearance-(a.alt||0))+rig.bounce;
   pivot.position.y+=offset;
   if(rig.satellites){
      for(const [i,{g}] of rig.satellites.entries())g.position.y+=offset*dockWeight(a.nodes?.[i]);
      rig.motion?.syncArray()
   }
}
function dockWeight(n){
   return !n||n.state==='dock'||n.time<0?1:n.state==='back'?sat(n.time/n.len*3-2):sat(1-n.time/.09)
}
