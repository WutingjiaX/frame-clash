import {T,V,sat,smoothstep} from '../common.js';

// Applied after the selected machine's own animation, before attachments.
// The office chair and imported rigs can use the same pressure controller
// without depending on a specific skeleton or a fixed thruster position.
const aim=new T.Quaternion(),rotation=new T.Euler();
export function brace(fx,rig,story,t,dt){
 const field=story.field,exit=story.scene;
 if(!field&&exit?.key!=='axis'&&exit?.key!=='rainbow')return;
 const shield=story.id==='rainbow',age=exit?t-exit.t:0;
 const join=field?smoothstep(field.elapsed,.1,.92):1;
 const release=1-smoothstep(age,.12,1.39);
 const force=field?field.strength:release;
 const amount=join*release,charge=sat(force);
 const green=shield?0x6ed9ff:0x60ffcc;
 if(!rig.custom){
    for(const {s,arm,elbow,gunRoot,wrist} of rig.arms||[]){
       if(!arm||!elbow||!wrist)continue;
       const bow=shield?-.91-.19*charge:-1.08-.17*charge;
       aim.setFromEuler(rotation.set(bow,s*(shield?.22:.054),s*.24,'YXZ'));
       arm.quaternion.slerp(aim,amount);
       aim.setFromEuler(rotation.set(-.57-.19*(1-charge),0,0));
       elbow.quaternion.slerp(aim,amount);
       if(gunRoot&&amount>.28)gunRoot.visible=false;
       if(amount>.2){
          const q=wrist.getWorldPosition(V()),hot=amount*(.23+charge*.72);
          const to=q.clone().add(V(0,shield?1.62:.14,shield?10.3:2.06));
          fx.glow(q,2.26,green,hot);
          fx.flares.segment(q,to,.16,green,hot);
          if(dt&&force>.33&&Math.random()<dt*27)
             fx.chunk(q,V(s*6,Math.sin(17*t)*8,-8),green,.16,.45,'spark')
       }
    }
 }
 if(!shield&&force>.01)for(const {thrust} of rig.nozzles){
    const at=thrust.getWorldPosition(V());
    const q=at.clone().add(V(.46*Math.sin(t*4),-1.2,-4.1-6*force));
    for(let i=0;i<5;i++){
       const fade=1-i/5;
       fx.flares.segment(at.clone().lerp(q,i/5),at.clone().lerp(q,(i+1)/5),(.095+.117*force)*fade,green,.68*fade)
    }
    fx.glow(at,2.4+force,green,sat(force*.8));
    if(dt&&Math.random()<dt*34*force)
       fx.chunk(at,V(3*Math.cos(t*4),-3,-40+Math.sin(t*31)*12),green,.32,.49,'spark')
 }
}
