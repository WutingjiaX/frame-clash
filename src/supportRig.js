import {T,V,PI,UP,group,smoothstep} from './common.js';
import {gunPose,gunScale,release,landAt,mountAt,fireAt,releaseAt} from './support.js';
import {printer,scan} from './photonPrint.js';
import {mountBranch} from './foundry.js';

export function installSupport(rig){
 const pivot=rig.launcher=group(rig.root);
 pivot.visible=false;
 const cannon=mountBranch(pivot,'arsenal','MegaCannon');
 cannon.position.set(0,0,0);
 rig.print=printer(pivot,cannon);
 rig.ionDrive={capstan:cannon.getObjectByName('Capstan'),petals:['R','L'].map(l=>cannon.getObjectByName('Capacitor'+l))};
 rig.grip=group(pivot,0,-55*gunScale,0)
}
const down=V(0,-1,0);
// Two-link solve in shoulder space. Bend away from the torso as the wrist finds the grip.
export function poseSupport(rig,a){
 const pivot=rig.launcher;
 pivot.visible=!!a.act?.support;
 if(!pivot.visible)return;
 const {origin,axis}=gunPose(a);
 pivot.position.copy(origin).sub(a.p).applyAxisAngle(UP,-a.yaw);
 axis.applyAxisAngle(UP,-a.yaw);
 pivot.rotation.set(-Math.asin(Math.max(-1,Math.min(1,axis.y))),Math.atan2(axis.x,axis.z),0,'YXZ');
 const {arm,elbow,wrist}=rig.arms[0],t=a.act.t;
 rig.print(Math.min(1,t/landAt)*(1-release(t)));
 const unfold=smoothstep(t,landAt,fireAt-.17)*(1-release(t));
 const discharge=smoothstep(t,fireAt,fireAt+.087)*(1-smoothstep(t,fireAt+.087,releaseAt));
 const {capstan,petals}=rig.ionDrive;
 capstan.rotation.z=unfold*unfold*11+t*discharge*8;
 capstan.position.z=10.164+unfold*1.012-.599*discharge;
 for(let i=0;i<2;i++){
    const s=i?1:-1;
    petals[i].rotation.z=s*(unfold*.559+discharge*.147);
    petals[i].position.x=s*(.676+unfold*.319);
    petals[i].position.z=.271-.304*unfold-.431*discharge
 }
 const use=smoothstep(t,landAt-.045,landAt+.38)*(1-release(t));
 if(!use)return;
 const delta=arm.parent.worldToLocal(rig.grip.getWorldPosition(V())).sub(arm.position);
 const l1=elbow.position.length(),l2=wrist.position.length();
 const d=Math.max(.5,Math.min(l1+l2-.002,delta.length()));
 const u=delta.normalize(),x=(l1*l1+d*d-l2*l2)/(2*d);
 const pole=V(-.5,-1,-.6);pole.addScaledVector(u,-pole.dot(u)).normalize();
 const mid=u.clone().multiplyScalar(x).addScaledVector(pole,Math.sqrt(Math.max(0,l1*l1-x*x)));
 const upper=new T.Quaternion().setFromUnitVectors(down,mid.clone().normalize());
 const lower=new T.Quaternion().setFromUnitVectors(down,u.multiplyScalar(d).sub(mid).normalize());
 arm.quaternion.slerp(upper,use);
 elbow.quaternion.slerp(upper.invert().multiply(lower),use)
}
export function supportFX(fx,a,c){
 const t=a.act.t,{origin,axis,muzzle}=gunPose(a);
 const side=axis.clone().cross(UP).normalize(),rise=side.clone().cross(axis);
 const exit=release(t);
 if(t<landAt||exit>0){
    scan(fx,origin,axis,t<landAt?t/landAt:1-exit,a);
    return
 }
 const power=smoothstep(t,mountAt-.16,fireAt),fade=1-smoothstep(t,releaseAt,releaseAt+.2);
 if(!fade)return;
 if(!power){fx.glow(muzzle,1.48,c,.54);return}
 const flying=t>=fireAt;
 if(!flying){
    fx.lightPaths.charge(muzzle,axis,c,power,5.74,true,a.key);
    fx.lightPaths.guide(muzzle,a.act.lock,.032+power*.044,c,.62,true)
 }
 for(const s of [-1,1]){
   const prev=origin.clone(),point=V();
   for(let j=1;j<=42;j++){
      const u=j/42,theta=u*PI*3-t*11,r=s*(.9+.65*power)*Math.sin(PI*u)**.45;
      point.copy(origin).lerp(muzzle,u).addScaledVector(side,r*Math.cos(theta)).addScaledVector(rise,r*Math.sin(theta));
      const pulse=Math.max(0,Math.cos(13*u-t*22+s))**6;
      fx.lightPaths.coil(prev,point,.032+pulse*.031,c,power*fade*(.37+.91*pulse));
      prev.copy(point)
   }
 }
}
