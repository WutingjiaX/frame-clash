import {V,UP,sat,smoothstep,lerp} from './common.js';
export const landAt=.94, mountAt=1.41, fireAt=2.00, interval=.071, releaseAt=fireAt+10*interval, supportLen=releaseAt+.47;
export const gunScale=.022, muzzleReach=631*gunScale;
export const supporting=a=>a?.act?.support;
export const charging=a=>supporting(a)&&a.act.t<fireAt;
export const mount=t=>smoothstep(t,landAt+.035,mountAt);
export const release=t=>smoothstep(t,releaseAt+.18,supportLen);
// One transform drives the grip, reticle, energy effects and actual hit origin.
export function gunPose(a){
 const {t,lock}=a.act;
 const lift=mount(t),exit=release(t),fall=sat(t/landAt);
 const fire=Math.max(0,t-fireAt);
 const recoil=t<fireAt?0:.39*Math.exp(-fire*12)+.08*Math.cos(fire*86)+.34*smoothstep(t,releaseAt-.02,releaseAt+.04);
 const origin=V(lerp(-3.25,-1.92,lift),2.28+.13*Math.sin(fall*Math.PI)+4*lift,1.67-recoil).applyAxisAngle(UP,a.yaw).add(a.p);
 const axis=V(0,.06*(1-fall)+.095*Math.sin(Math.PI*lift),1).applyAxisAngle(UP,a.yaw)
   .lerp(lock.clone().sub(origin).normalize(),smoothstep(t,1.16,1.56)).normalize();
 const muzzle=origin.clone().addScaledVector(axis,muzzleReach);
 return {origin,axis,muzzle}
}
