import {bisect} from './cleave.js';
import {T,V,UP,PI,TAU,rng,lerp,smoothstep,group} from './common.js';
import {boxHit,forward} from './simulation/rules.js';
import {weaponName} from './simulation/match.js';
import {fireworks,launchPlan,ignition,curtain} from './fireworks.js';
import {exposure,plasma,vents} from './plasma.js';

// Only the batch that actually ended combat is eligible. In particular, the
// final online poll can contain earlier kills followed by a player leaving.
export function finalBlow(sim,events){
 if(!sim.result||sim.result.timeout||sim.training||sim.core?.hp===0)return;
 const teams=new Set(sim.actors.filter(a=>!a.dead||a.respawn>0).map(a=>a.team));
 if(teams.size>1)return;
 for(let i=events.length-1;i>=0;i--){
    const e=events[i];
    if(e.type!=='kill'||!e.b.dead||e.respawn||teams.has(e.b.team))continue;
    const damage=events.slice(0,i).reverse().find(d=>d.type==='damage'&&d.b===e.b&&d.a===e.a);
    const weapon=damage?.kind&&!e.a.breed?weaponName(e.a,damage.kind):'';
    return {event:e,weapon:weapon==='其他伤害'?'':weapon,kind:damage?.kind,sweep:damage?.sweep||1}
 }
}

const blue=0x45deff,amber=0xff7515,gold=0xffbd3b,white=0xfff8dd;
const Z=V(0,0,1);
const ringQ=new T.Quaternion().setFromUnitVectors(Z,UP);

// Borrow rigid, visible armor panels at the exact impact pose. Skinned
// avatars keep their skeleton intact and rely on the shared shrapnel pool.
function panels(root,rig,origin,rand){
 const parts=[];
 if(!rig||rig.custom)return parts;
 rig.root.updateMatrixWorld(true);
 const list=[];
 rig.root.traverseVisible(m=>{
    if(!m.isMesh||m.isSkinnedMesh||m.isInstancedMesh||m.material.transparent||Array.isArray(m.material))return;
    const g=m.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
    const s=g.boundingSphere.clone().applyMatrix4(m.matrixWorld);
    if(s.radius>.31&&s.radius<2.41&&s.center.distanceTo(origin)<6.2)list.push({m,s})
 });
 for(let n=0;n<14&&list.length;n++){
    const {m,s}=list.splice(Math.floor(rand()*list.length),1)[0];
    const pivot=group(root),plate=new T.Mesh(m.geometry,m.material);
    plate.userData.shared=true;plate.matrixAutoUpdate=false;
    const p=s.center;
    plate.matrix.makeTranslation(-p.x,-p.y,-p.z).multiply(m.matrixWorld);
    pivot.add(plate);pivot.visible=false;
    const v=p.clone().sub(origin).normalize();
    v.x+=rand()-.5;v.y+=.46+rand()*.49;v.z+=rand()-.5;
    v.multiplyScalar(8+rand()*11);
    parts.push({pivot,p,v,clearance:Math.min(.69,s.radius*.56),spin:V(rand()-.5,rand()-.5,rand()-.5).normalize(),turn:4+rand()*7,delay:rand()*.04})
 }
 return parts
}
export class Finale{
 constructor(sim,fx,blow,settings){
    const {b,pos}=blow.event,space=this.space=!!sim.fleet;
    this.who=blow.event;this.weapon=blow.weapon;this.settings=settings;
    this.melee=blow.kind==='slash'||blow.kind==='thrust'||blow.kind==='auxM';this.sweep=blow.sweep;
    this.explosive=['shell','mortar','missile','artillery','stamp','auxB','auxE','auxG'].includes(blow.kind);
    this.clock={value:0};this.floor=space?-1e4:Math.max(0,b.ground||0);
    this.yaw=b.yaw+.29;
    const seed=7019+b.key*341+b.id*271+Math.floor(sim.t*120),rand=rng(seed);
    const rec=b.breed?null:fx.bind(b),rig=rec?.rig;
    for(const child of fx.root.children)if(!child.isLight)child.visible=false;
    for(const l of fx.lights)l.intensity=0;
    if(rec){
       rig.root.position.copy(b.p);rig.root.rotation.y=b.yaw;
       if(!rec.wasAlive)rig.pose(b,fx.t,.36);
       rec.shield.visible=false;rig.root.visible=true;this.subject=[rig.root]
    }else this.subject=[];
    const origin=this.origin=pos.clone();
    if(rig){
       origin.copy(rig.body.getWorldPosition(V()));origin.y+=.52;
       if(origin.distanceTo(pos)>3.5)origin.copy(pos)
    }else origin.y+=b.breed==='brood'?.3:-1.18;
    if(blow.event.cleaved&&rig){
       this.yaw=blow.event.a.yaw+PI;
       this.halves=bisect(fx.root,rig,pos,blow.event.a.yaw)
    }
    this.armor=panels(fx.root,rig,origin,rand);
    const root=this.root=group(fx.root);
    root.position.copy(origin);root.rotation.y=this.yaw;
    const q=settings.quality;
    this.plan=launchPlan(space,q,seed);
    this.trails=fireworks(this.plan,this.clock,this.floor-origin.y,q);
    root.add(this.trails);
    this.cloud=plasma(this.clock,q,space);
    fx.root.add(this.cloud,exposure(this.clock));
    this.rays=vents(this.clock,rand);root.add(this.rays);
    this.scrap=Array.from({length:q?123:67},(_,i)=>{
       const a=rand()*TAU,y=space?rand()*2-1:rand()*1.48-.28;
       const v=V(Math.cos(a),y,Math.sin(a)).multiplyScalar(8+rand()*24);
       return {v,size:.08+rand()**2*.4,c:[0x5c6875,0x152331,0x202936,0x974026][i%4],phase:rand()*TAU}
    });
    this.pools=[fx.fragments,fx.wheel,fx.glints,fx.flares,fx.fireballs];
    fx.flares.mesh.renderOrder=11;fx.fireballs.mesh.renderOrder=13;
    fx.wheel.mesh.renderOrder=10;fx.glints.mesh.renderOrder=15;
    this.shells=this.plan.shells.map(s=>({...s,p:s.p.clone().applyAxisAngle(UP,this.yaw).add(origin)}))
 }
 camera(cam,t){
    const b=t-ignition,wide=1-Math.exp(-Math.max(0,b)*3.55);
    const arc=this.yaw+.41-.31*smoothstep(t,0,.85)-.41*smoothstep(t,.56,curtain);
    const reach=lerp(20.7,18.8,smoothstep(t,0,.51))+wide*25.9+Math.max(b,0)*1.36;
    const origin=this.origin,fit=Math.max(1,1.39/Math.max(.32,cam.aspect));
    cam.fov=37.1+wide*8.6;
    cam.position.copy(origin).addScaledVector(forward(arc),reach*fit);
    cam.position.y+=-1.4+wide*2.1;
    cam.lookAt(origin.x,origin.y-.56+wide*(this.space?1.46:8.53),origin.z);
    if(this.settings.shake){
       const kick=b>=0?Math.exp(-b*10):.6*Math.exp(-t*19);
       cam.translateX(kick*.46*Math.sin(b*57));
       cam.translateY(kick*.35*Math.sin(b*43));
       cam.translateZ(kick*1.32);
       cam.rotateZ(.045*(1-wide)+.027*kick*Math.cos(t*48))
    }
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }

 impact(fx,cam,t){
    const x=V(1,0,0).applyQuaternion(cam.quaternion),y=V(0,1,0).applyQuaternion(cam.quaternion);
    const f=V(0,0,1).applyQuaternion(cam.quaternion);
    if(this.melee){
       const alpha=1-smoothstep(t,.095,.395);
       if(!alpha)return;
       const sweep=this.sweep;
       const cut=u=>this.who.cleaved?this.who.pos.clone().addScaledVector(y,-6.5*u).addScaledVector(f,2.6):
          this.origin.clone().addScaledVector(x,u*7*sweep)
          .addScaledVector(y,-3.14*u+1.12*u*u).addScaledVector(f,2.24-3.66*u*u);
       const edge=2*smoothstep(t,-.035,.128)-1;
       let prev=cut(-1);
       for(let j=1;j<=30;j++){
          const u=lerp(-1,edge,j/30),point=cut(u);
          const width=(1-u*u)*alpha;
          fx.flares.segment(prev,point,.14*width,0xff2c85,3.4*alpha);
          fx.flares.segment(prev,point,.037*width,white,5.5*alpha);
          fx.glow(point,1.25*width,0xff3c75,.35*alpha);
          prev=point
       }
       const flare=alpha*(1-smoothstep(t,.073,.164));
       fx.glow(prev,3.1*flare,white,1.5*flare)
    }else if(this.explosive){
       for(const [at,dx,dy] of [[0,-.72,-.92],[.102,-1.54,1.35],[.229,1.69,.62]]){
          const a=(t-at)/.41;
          if(a<0||a>1)continue;
          const size=1+4.77*Math.sqrt(a);
          const p=this.origin.clone().addScaledVector(f,1.65)
            .addScaledVector(x,dx*(1+.31*a)).addScaledVector(y,dy+.88*a);
          fx.fireballs.add(p,size,size,1,new T.Color(a,0,0),cam.quaternion);
          fx.glow(p,size*1.86,amber,1.27*(1-a)**2)
       }
    }
 }
 cues(t,audio){
    const prev=this.clock.value;
    if(this.explosive)for(const [at,side] of [[.102,-.36],[.229,.45]]){
       if(prev<at&&t>=at)audio.finale('vent',side)
    }
    if(prev<ignition&&t>=ignition)audio.finale('burst');
    for(const s of this.shells){
       if(prev<s.at&&t>=s.at)audio.finale('shell',s.p.clone().sub(this.origin).dot(forward(this.yaw+PI/2))/24,s.radius)
    }
 }
 draw(fx,sim,cam,t){
    this.clock.value=t;
    this.camera(cam,t);
    const b=t-ignition,center=this.origin,ground=this.floor;
    for(const c of sim.cover){
       const blocked=boxHit(cam.position,center,c,1.82)<1;
       fx.land.objects[c.id].visible=c.alive&&!blocked
    }
    for(const m of this.subject)m.visible=b<0&&!this.halves;
    if(this.halves){
       if(b<0)this.halves.draw(t);
       else{this.halves.dispose();this.halves=null}
    }
    const daylight=fx.lights[0],rim=fx.lights[1];
    daylight.position.copy(center).addScaledVector(cam.getWorldDirection(V()),-2.25);
    rim.position.copy(center).addScaledVector(forward(this.yaw),-3);
    const rise=smoothstep(t,.02,ignition);
    rim.color.setHex(blue);rim.intensity=b<0?254+107*rise:0;
    daylight.color.setHex(b<0?gold:amber);
    daylight.intensity=b<0?31+135*rise**3:2600*Math.exp(-b*3.99);
    fx.cameraQ.copy(cam.quaternion);
    const dir=cam.getWorldDirection(V()).negate();
    const front=center.clone().addScaledVector(dir,b<0?1.84:2.65);
    const glare=(s,w,c,k)=>fx.glints.add(front,s,w,1,c,cam.quaternion,k);
    this.rays.visible=b<0;
    if(b<0){
       this.impact(fx,cam,t);
       glare(6.5*rise,6.5*rise,amber,2.85*rise);glare(2.8*rise,2.8*rise,white,2.1*rise);
       glare(31,.217,blue,2.11*rise);
       glare(16,.096,white,3.4*rise);
       if(!this.explosive&&!this.melee){
          const r=7.4*(1-smoothstep(t,.12,.51))+.48;
          fx.wheel.add(center,r,r,r,blue,cam.quaternion,.9*rise)
       }
    }
    this.cloud.visible=b>=0&&b<2.24;
    if(b>=0){
       const flash=Math.exp(-b*14.6);
       const fire=this.cloud,spread=1-Math.exp(-b*7);
       fire.position.copy(center);fire.position.y+=this.space?0:2.65*b;
       fire.scale.setScalar(1.7+spread*7.8+1.7*b);
       fire.quaternion.copy(cam.quaternion);
       glare(32,32,amber,2.14*flash);glare(14,14,white,3.34*flash);
       glare(87,1.04,amber,2.67*flash);glare(64,.15,white,4*flash);
       const r=1-Math.exp(-b*3.28);
       const pos=center.clone().setY(this.space?center.y:ground+.12);
       if(this.space||center.y-ground<13){
          fx.wheel.add(pos,37*r,37*r,37*r,gold,this.space?cam.quaternion:ringQ,1.55*(1-r)**1.61);
          fx.wheel.add(pos,25*r,25*r,25*r,amber,ringQ,1.12*(1-r)**1.57)
       }
       const g=this.space?0:16;
       for(const {p,pivot,v,clearance,spin,turn,delay} of this.armor){
          const a=Math.max(0,b-delay),fade=1-smoothstep(a,.61,1.31);
          pivot.visible=fade>.001;
          if(!pivot.visible)continue;
          // Solve floor contact analytically so skipped frames and slow
          // spectator playback have the same bounce and loss of spin.
          const base=ground+clearance,speed=Math.sqrt(v.y*v.y+4*g*Math.max(0,p.y-base));
          const hit=this.space?Infinity:(v.y+speed)/(2*g),flight=Math.min(a,hit),roll=a-flight;
          const run=this.space?a:(1-Math.exp(-1.24*flight))/1.24+.064*(1-Math.exp(-6*roll));
          pivot.position.copy(p).addScaledVector(v,run);
          pivot.position.y=roll>0?base+Math.max(0,.26*speed*roll-g*roll*roll):p.y+v.y*a-g*a*a;
          pivot.scale.setScalar(fade);
          pivot.quaternion.setFromAxisAngle(spin,turn*(flight+.08*(1-Math.exp(-5*roll))));
          if(roll>0&&roll<.14)fx.glow(pivot.position,1.8,amber,(1-roll/.14)*fade)
       }
       const xyz=V(),quat=new T.Quaternion(),euler=new T.Euler();
       for(const {v,size,c,phase} of this.scrap){
          const d=size*(1-smoothstep(b,.45,1.59));
          xyz.copy(center).addScaledVector(v,this.space?b:(1-Math.exp(-1.19*b))/1.19);
          xyz.y-=g*b*b;
          if(xyz.y<ground||d<=0)continue;
          const a=phase+b*19;
          fx.fragments.add(xyz,d,d*1.47,d,c,quat.setFromEuler(euler.set(a*.7,a,phase)))
       }
    }
    for(const s of this.shells){
       const a=t-s.at;
       if(a<0||a>.55)continue;
       const k=Math.exp(-a*8.4);
       fx.glow(s.p,s.radius*2,s.color,1.45*k);fx.glow(s.p,s.radius*.76,white,2.84*k);
       fx.glints.add(s.p,s.radius*2.94,.185,1,s.color,cam.quaternion,1.35*k)
    }
    for(const pool of this.pools)pool.flush()
 }
}
