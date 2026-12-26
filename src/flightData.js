import {PI,wrap} from './common.js';

// Ground, moving decks and both combatants use one world frame. The
// bearing at the cockpit is independent of where the body points.
export const velocity=a=>a.motion?.velocity||a.v;
export const heading=yaw=>String((Math.round(-wrap(yaw)*180/PI)+360)%360).padStart(3,'0');
export function closure(a,b){
   const u=velocity(a),v=velocity(b);
   if(!v||!u)return null;
   const x=b.p.x-a.p.x,y=b.p.y-a.p.y,z=b.p.z-a.p.z,d=Math.hypot(x,y,z);
   return d>1e-5?((u.x-v.x)*x+(u.y-v.y)*y+(u.z-v.z)*z)/d:0
}
export function radialLabel(a,b){
   const k=closure(a,b);
   if(k===null)return '';
   if(Math.abs(k)<.05)return '径向 0.0 m/s';
   return (k>0?'接近 ':'远离 ')+Math.abs(k).toFixed(1)+' m/s'
}
export function sector(relative){
   const index=Math.round(wrap(relative)*4/PI);
   return ['前方','右前','右侧','右后','后方','左后','左侧','左前'][(index+8)%8]
}
export function viewLabel(x,y,ventral){
   const side=Math.round(x*180/PI),vertical=Math.round(y*180/PI);
   const tag=ventral===1?'下视透显':Math.abs(side)>155?'后视':Math.abs(side)<10?'正前':side>0?'左视':'右视';
   return tag+'  '+Math.abs(side)+'°     '+(vertical<0?'俯角':'仰角')+'  '+Math.abs(vertical)+'°'
}
