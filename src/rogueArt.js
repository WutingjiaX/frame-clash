import {T,V,TAU,UP,clamp} from './common.js';
import {centerOf} from './battle.js';
import {asset,metal} from './foundry.js';

const violet=0xad72ff,red=0xff3a22,amber=0xffb041,teal=0x51ffcf;
const dummy=new T.Object3D(),front=V(0,0,1);
const horizontal=new T.Quaternion().setFromUnitVectors(front,UP);

// A single draw for all the auxiliary funnels, even at the third evolution.
const wingGeometry=type=>asset('arsenal',type==='office'?'CoPilot':type==='fin'?'WhiteFin':'VioletFin');
function drawWings(fx,sim,t){
 const groups=fx.rgBatches??=new Map();
 for(const m of groups.values())m.count=0;
 for(const w of sim.wings){
    let m=groups.get(w.type);
    if(!m){
       m=new T.InstancedMesh(wingGeometry(w.type),metal(),w.type==='fin'?30:6);
       m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);
       groups.set(w.type,m);fx.root.add(m)
    }
    const staff=w.type==='office',fin=w.type==='fin';
    dummy.position.copy(w.p);
    dummy.lookAt(w.aim||centerOf(sim.player));
    if(!staff)dummy.rotateZ(w.angle+t*.84);
    dummy.scale.setScalar(clamp(w.age*5,0,1)*(staff?1.44:fin?1.02:1.16));dummy.updateMatrix();
    m.setMatrixAt(m.count++,dummy.matrix);
    const tint=staff?teal:fin?0x428aff:amber;
    const nozzle=V(0,staff?-1.09:0,staff?0:-1.63).applyMatrix4(dummy.matrix);
    fx.glow(nozzle,staff?2.3:1.52,tint,.94);
    if(!staff){
       const tail=V(0,0,-2.51-.85*Math.sin(t*8+w.i)).applyMatrix4(dummy.matrix);
       fx.beam(nozzle,tail,.099,tint,.67)
    }
    if(w.flash)fx.glow(w.p,3.82,tint,w.flash*7)
 }
 for(const m of groups.values())m.instanceMatrix.needsUpdate=true
}
export function drawRogue(fx,sim,t){
 if(sim.wings.length||fx.rgBatches)drawWings(fx,sim,t);
 const boss=sim.boss;
 if(boss&&!boss.dead){
    const n=boss.enraged?9:6,tint=boss.enraged?red:amber;
    const hub=centerOf(boss,5);
    const point=(u,r,y)=>hub.clone().add(V(Math.sin(u)*r,y,Math.cos(u)*r));
    const spin=t*(boss.enraged?1.55:.57);
    for(let i=0;i<n;i++){
       const u=spin+TAU*i/n,y=.45+1.45*Math.sin(2*u+t*2),p=point(u,5.2,y);
       fx.beam(p,point(u-.28,5,y-.71),.135,tint,.93);
       fx.beam(p,point(u-.14,5.5,y+1.05),.075,tint,.77);
       fx.glow(p,1.3,tint,.96)
    }
 }
 for(const f of sim.fields){
    const danger=f.owner.team!==0,progress=clamp(1-f.left/f.delay,0,1);
    const pos=f.pos.clone(),r=f.radius,c=danger?red:f.pull?violet:amber;
    if(!sim.fleet)pos.y=Math.max(.25,pos.y-3.83);
    const k=r*(1-progress);
    fx.wheel.add(pos,r,r,r,c,horizontal,1.65);
    fx.wheel.add(pos,k,k,k,danger?0xffbe77:0x7df7ff,horizontal,1.15);
    if(f.pull){
       for(let i=0;i<3;i++){
          const angle=i*2.1+t*3,rot=new T.Quaternion().setFromAxisAngle(V(Math.sin(angle),0,Math.cos(angle)),.42*progress);
          const field=r*(.82-i*.15);
          fx.wheel.add(f.pos,field,field,field,c,rot.multiply(horizontal),.8)
       }
       fx.glow(f.pos,4+7*progress,c,.8)
    }
    if(!danger)continue;
    const top=pos.clone();top.y+=43;
    fx.beam(pos,top,.05+progress**5*1.21,c,.7);
    for(let i=0;i<12;i++){
       const u=TAU*i/12+t*.61,dir=V(Math.sin(u),0,Math.cos(u));
       const p=pos.clone().addScaledVector(dir,r);
       fx.beam(p,p.clone().addScaledVector(UP,1.1+2.4*progress),.09,c);
       fx.beam(p,p.clone().addScaledVector(dir,-1.74),.117,c)
    }
 }
}
