import {swingClip} from './swingMotion.js';
import {SI,SF,T,group,sat,clamp,damp} from './common.js';
import {library} from './foundry.js';
import {compileClips} from './nuMotion.js';
import {nuSurface} from './nuSurface.js';

const required='Hover Boost Brake Guard Stagger Settle Fire Cross Reverse Breaker Rising Pierce Release'.split(' ');
const decks=['pilot_ranger','pilot_siege','pilot_raptor',null,'pilot_comet',null,'pilot_30th'];
decks[SF]='freedom';decks[SI]='impulse';
const restQ=new T.Quaternion(),q=new T.Quaternion(),v=new T.Vector3();
export const studioSlot=id=>!!decks[id];

// Compiled curves never hold per-pilot state. The renderer can sample one
// shared clip at different phases for two pilots of the same class.
export function curves(lib,names=required){
 if(!lib.curves){
    const clips=compileClips(lib.animations,lib.nodes,names);
    lib.curves=Object.fromEntries(Object.entries(clips).map(([name,clip])=>[name,clip.tracks.map(track=>{
       const [id,field]=track.name.split('.');
       return {id,field,len:clip.duration,fn:track.createInterpolant()}
    })]))
 }
 return lib.curves
}
export function mountStudio(rig){
 const lib=library(decks[rig.id]),nodes=lib.nodes;
 const links={Hull:rig.root,...rig.parts};
 for(let i=0;i<2;i++){
    const suffix=i?'L':'R';
    links['pauldron'+suffix]=rig.arms[i].pauldron;
    links['jet'+suffix]=rig.nozzles[i].jet;
    links['rifle'+suffix]=rig.arms[i].gunRoot;
    links['rack'+suffix]=rig.pt?.fins[i].pivot||rig.mounts[i]?.hinge;
    links['secondary'+suffix]=rig.pt?.guns[i].barrelRoot
 }
 if(rig.pt)links.cannon=rig.pt.cannon;
 const extras=[];
 const get=name=>{
    if(links[name])return links[name];
    const entry=nodes.get(name);
    if(!entry?.parent)throw Error('Unbound rigid link '+name);
    const link=links[name]=group(get(entry.parent));
    link.position.copy(entry.position);link.quaternion.copy(entry.quaternion);
    extras.push({link,entry});
    return link
 };
 const material=nuSurface(rig.mat.userData.flash,!!rig.team);
 material.name='Foundry / '+decks[rig.id];
 if(rig.pt||rig.sf)material.userData.patina.value=.34;
 for(const [name,{geometry}] of nodes){
    if(!geometry||name==='Outrider')continue;
    const link=get(name);
    link.name=name;
    const mesh=new T.Mesh(geometry,material);
    mesh.name=name+'-plating';mesh.castShadow=mesh.receiveShadow=true;
    link.add(mesh)
 }
 return new StudioMotion(rig,links,extras,curves(lib),material)
}

class StudioMotion{
 constructor(rig,links,extras,clips,material){
    this.rig=rig;this.links=links;this.extras=extras;this.clips=clips;this.material=material;
    this.drive=0;this.raise=0;this.wing=0;this.last='';this.keys={};
    for(const tracks of Object.values(clips))for(const {id} of tracks){
       if(!links[id])throw Error('Missing motion anchor '+id);
       this.keys[id]??={quaternion:new T.Quaternion(),position:new T.Vector3()}
    }
    this.channels=Object.values(this.keys)
 }
 layer(key,time,amount=1){
    if(!(amount>.0005))return;
    amount=sat(amount);
    for(const {id,field,len,fn} of this.clips[key]){
       if(key==='Fire'&&this.rig.id===2&&id.startsWith('slide')&&id!==this.fireSide)continue;
       const a=fn.evaluate(sat(time)*len),target=this.keys[id];
       if(field==='position')target.position.addScaledVector(v.fromArray(a),amount);
       else target.quaternion.multiply(q.fromArray(a).slerp(restQ,1-amount))
    }
 }
 sample(a,t,dt,show,{attacking,impact,phaseHit,dash,block,swing,brake,aim}){
    const rig=this.rig,live=!show&&!a.dead,h=a.act;
    for(const channel of this.channels){channel.quaternion.identity();channel.position.set(0,0,0)}
    this.layer('Hover',(t*(rig.id===1?.374:.49))%1,show?.93:.67*(1-swing)*(1-aim));
    if(live){
       this.drive=a.sprinting||a.dash>0||h?.kind==='orbit'?Math.min(.3,this.drive+dt):dash>.04?this.drive:0;
       this.raise=a.guard?Math.min(.218,this.raise+dt):block>.05?this.raise:0;
       this.layer('Boost',this.drive/.3,dash*(1-block)*(1-swing)*(1-brake)*(1-.81*aim));
       if(a.brake>0)this.layer('Brake',1-a.brake/.17,1-swing);
       if(a.landing>0)this.layer('Settle',1-a.landing/.205,(a.landPower||1)*(1-swing));
       if(impact)this.layer('Stagger',phaseHit,clamp(impact.power*.74,.24,1));
       this.layer('Guard',this.raise?this.raise/.218:1,block*(1-swing));
       this.fireSide=a.gunSide>0?'slideL':'slideR';
       if(a.recoil>0&&!attacking)this.layer('Fire',1-a.recoil,(1-block)*(1-swing));
       const deploy=['collapse','gravity','assemble','unibeam','cannon','ult','overdriveCut'].includes(h?.kind)||a.overdrive>0||this.deployed;
       this.wing=damp(this.wing,deploy?1:0,deploy?11:16,dt);
       if(this.wing>.002)this.layer('Release',this.wing,this.wing);
       if(attacking){
          this.last=h.style==='lift'?'Rising':h.kind==='thrust'||h.style==='stab'||h.style==='counter'?'Pierce':h.heavy?'Breaker':h.step%2?'Reverse':'Cross';
          this.cut=swingClip(h)
       }
       if(this.last&&swing>.001)this.layer(this.last,this.cut,swing);
    }
    rig.hip.position.add(this.keys.pelvis.position);
    this.arm(rig.hip,rig.hip.quaternion);this.arm(rig.body,rig.body.quaternion);this.arm(rig.head,rig.head.quaternion);
    for(const {link,entry} of this.extras){
       const sample=this.keys[link.name];
       link.position.copy(entry.position);link.quaternion.copy(entry.quaternion);
       if(sample){link.position.add(sample.position);link.quaternion.multiply(sample.quaternion)}
    }
    for(const {node,front,s} of rig.guns){
       if(node.userData.restZ===undefined)node.userData.restZ=front.position.z;
       front.position.z=node.userData.restZ+(this.keys['slide'+(s<0?'R':'L')]?.position.z||0)
    }
    this.free=show?0:(a.airborne||a.alt>.08?1:dash*.61)*(1-swing)
 }
 arm(obj,target){
    const k=this.keys[obj.name];
    if(k)target.multiply(k.quaternion)
 }
 lower(s,thigh,shin,foot,show){
    const skirt=this.links[s<0?'skirtR':'skirtL'];
    if(skirt&&!show)skirt.rotateX(-Math.min(.86,Math.max(0,-thigh.rotation.x-.134)*.66));
    if(!this.free)return;
    for(const link of [thigh,shin,foot]){
       const k=this.keys[link.name];
       if(k)link.quaternion.multiply(q.copy(restQ).slerp(k.quaternion,this.free))
    }
 }
 dispose(){this.material.dispose()}
}
