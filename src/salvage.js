import {T,V,TAU,rand,clamp} from './common.js';
import {asset,metal} from './foundry.js';

const parts=['Hull','CargoWall','Lattice','Manifold'];
const kinds=[[0,2,0,3],[1,1,2,1],[0,3,2,3],[0,3,0,2]];
const q=new T.Quaternion(),turn=new T.Quaternion();
const limits=[.23,.15,.23,.27];

// These pieces are cosmetic. The moment of a collapse and the collision boxes
// stay authoritative in the simulator. There is no second collision world.
export class Salvage{
 constructor(pool){
    this.batches=parts.map(name=>pool(asset('salvage',name),metal('tinted'),96,0));
    this.scraps=[];
 }
 eject(p,velocity,kind,size,drift){
    if(this.scraps.length>=96)this.scraps.shift();
    const axis=V().randomDirection();
    this.scraps.push({kind,p,velocity,size,axis,spin:rand(1.9,7.7)/Math.sqrt(size),
       rot:new T.Quaternion().setFromAxisAngle(axis,rand(0,TAU)),steps:0,age:0,
       life:rand(2.78,4.51)+(drift?2.28:0),drift})
 }
 collapse(pos,c){
    const w=c?.w||11,d=c?.d||8,h=c?.h||6;
    const k=kinds[c?.kind]||kinds[0];
    const n=clamp(Math.ceil((w+d)*.4),7,17);
    for(let i=0;i<n;i++){
       const angle=TAU*(i+Math.random())/n;
       const dx=Math.cos(angle),dz=Math.sin(angle);
       const p=V(pos.x+dx*w*.37,rand(.28,.84)*h,pos.z+dz*d*.37);
       const size=rand(.079,.174)*Math.min(14,Math.sqrt(w*d));
       const v=V(dx*rand(4,13),rand(4,17),dz*rand(4,13));
       this.eject(p,v,k[i%k.length],size,false)
    }
 }
 drift(pos,velocity,ship){
    for(let i=0;i<(ship?13:3);i++){
       const dir=V().randomDirection();
       const origin=pos.clone().addScaledVector(dir,ship?3.6:.65);
       const v=dir.multiplyScalar(rand(4,11)*(ship?2:1)).addScaledVector(velocity,.89);
       this.eject(origin,v,[0,3,0,2][i%4],rand(.328,.671)*(ship?5:1),true)
    }
 }
 draw(fx,dt){
    for(let i=this.scraps.length-1;i>=0;i--){
       const a=this.scraps[i],{p,velocity:v,kind,rot,size}=a;
       a.age+=dt;
       if(a.age>=a.life){this.scraps[i]=this.scraps.at(-1);this.scraps.pop();continue}
       const f=clamp((a.life-a.age)*1.66,0,1),s=size*f*f*(3-2*f);
       if(a.drift||a.steps<3){
          if(!a.drift)v.y-=dt*31;
          p.addScaledVector(v,dt);
          rot.premultiply(turn.setFromAxisAngle(a.axis,a.spin*dt));
          if(!a.drift&&p.y<size*limits[kind]&&v.y<0){
             p.y=size*limits[kind];
             if(!a.steps&&v.y<-8){
                for(let j=0;j<5;j++)fx.chunk(p,V(rand(-4,4)+v.x*.53,rand(1.38,5.61),rand(-4,4)+v.z*.53),0xffb95a,.038,rand(.15,.31),'spark',23);
                fx.chunk(p,V(0,1.84,0),0x888c8b,size*1.38,.44,'smoke')
             }
             v.y*=-.32;v.x*=.56;v.z*=.56;a.spin*=.43;a.steps++;
             if(v.y<1.23)a.steps=3
          }
       }
       if(a.steps>0){
          // Flatten the plate onto the deck while retaining its yaw.
          if(a.steps===3){
             a.flat??=new T.Quaternion().setFromEuler(new T.Euler(Math.PI*.5,0,a.axis.x*TAU));
             rot.slerp(a.flat,1-Math.exp(-dt*13));
             p.y=s*limits[kind]*.78
          }
       }
       this.batches[kind].add(p,s,s,s,0xffffff,q.copy(rot))
    }
 }
}
