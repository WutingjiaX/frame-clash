import {V,TAU,clamp} from './common.js';

export function assembleLegion(sim,owner,target){
 const count=5;
 for(let index=0;index<count;index++){
    const theta=owner.yaw+Math.PI+TAU*index/count;
    const start=owner.p.clone().add(V(Math.sin(theta)*14,18+index*2,Math.cos(theta)*14));
    sim.drones.push({kind:'legion',key:++sim.lastID,a:owner,b:target,i:index,theta,start,p:start.clone(),age:-index*.09,n:0,time:0});
 }
}

export function advanceSuit(sim,suit,dt){
 const {a:owner,b:target,age,i:index}=suit;
 if(target.dead||!target.hp||age>=3.65)return false;
 if(age<0)return true;
 suit.time=Math.max(0,suit.time-dt);
 const orbit=suit.theta+Math.min(age,2)*.69;
 const focus=target.p.clone().add(V(0,4.2,0));
 const station=focus.clone().add(V(Math.sin(orbit)*16,4+index%3*2,Math.cos(orbit)*16));
 const prev=suit.p.clone();
 if(age<1){
    suit.p.lerpVectors(suit.start,station,1-(1-age)**2);suit.p.y+=8*Math.sin(age*Math.PI);
 }else if(age<2){
    suit.p.copy(station);
 }else{
    if(!suit.dive){suit.dive=prev.clone();suit.axis=focus.clone().sub(prev).normalize()}
    const run=clamp(age-2,0,.65)*44;
    suit.p.copy(suit.dive).addScaledVector(suit.axis,run);
    suit.p.y+=4.5*(run/28.6)**4;
    if(age>2.65){const exit=age-2.65;suit.p.addScaledVector(suit.axis,exit*18);suit.p.y+=exit*30}
 }
 for(const wall of sim.cover)if(wall.alive&&suit.p.x>wall.left&&suit.p.x<wall.right&&suit.p.z>wall.near&&suit.p.z<wall.far)suit.p.y=Math.max(suit.p.y,wall.h+2.6);
 if(suit.n<2&&age>=1.02+.57*suit.n){
    sim.cast(owner,suit.p.clone(),focus,56,'legion',.41,.17);suit.n++;suit.time=.17;
    sim.emit('drone',{a:owner,pos:suit.p.clone()});
 }
 if(suit.dive&&!suit.struck&&age<2.65){
    const hit=sim.collide(prev,suit.p,owner.team,1.1);
    if(hit.t<=1){
       suit.struck=true;
       if(hit.target)sim.damage(owner,hit.target,99,'legion',hit.point,false,suit.axis);
       if(hit.cover)sim.damageCover(hit.cover,99,hit.point,owner);
       sim.emit('impact',{a:owner,pos:hit.point,kind:'legion'});
    }
 }
 return true;
}
