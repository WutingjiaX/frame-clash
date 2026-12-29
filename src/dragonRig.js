import { beginPerformance, finishPerformance } from './rig/performance.js';
import {T,PI,V,UP,group,sides,clamp,sat,smoothstep as ease} from './common.js';
import {hardMaterial} from './geometry.js';
import {installCradle,poseRecovery,settleRecovery} from './recoveryMotion.js';
import {contactPhase} from './melee.js';
import {formOf} from './dragon.js';
import {dragonMotion} from './dragonMotion.js';
import {SwingBlend,swingProgress} from './swingMotion.js';
import {library,asset} from './resources/library.js';

function place(target, link){
   target.position.copy(link.position);
   target.quaternion.copy(link.quaternion);
   target.scale.copy(link.scale);
   // Blender may encode a mirror-X as three negative axes and a half turn.
   // Recover the signed X axis before the arm solver stretches local Y.
   if(target.scale.y<0 && target.scale.z<0){
      target.scale.y*=-1;target.scale.z*=-1;
      target.quaternion.multiply(halfTurn)
   }
   return target
}

const down=V(0,-1,0),halfTurn=new T.Quaternion(1,0,0,0);
function armPose({arm,elbow,wrist,s},p,bladeAxis){
   // Solve in chest space, elbow out and behind the grip. Even the second
   // hand is driven by a point on the shaft, not an independent animation.
   const diff=p.clone().sub(arm.position),dist=diff.length(),axis=diff.normalize();
   const pole=V(s*.73,-1,-.69);
   pole.addScaledVector(axis,-pole.dot(axis)).normalize();
   const bend=Math.sqrt(Math.max(.018,1.52**2-(dist*.5)**2));
   const v=axis.multiplyScalar(dist*.5).addScaledVector(pole,bend);
   // Sword King has no wrist hinge. Bias the forearm along the blade.
   if(bladeAxis)v.lerp(p.clone().sub(arm.position).addScaledVector(bladeAxis,-1.21),.61);
   const lower=p.clone().sub(arm.position).sub(v);
   arm.children[0].scale.y=Math.max(1,v.length()/1.52);
   elbow.children[0].scale.y=Math.max(1,lower.length()/1.52);
   wrist.position.y=-lower.length();
   arm.quaternion.setFromUnitVectors(down,v.clone().normalize());
   elbow.position.y=-v.length();
   elbow.quaternion.setFromUnitVectors(down,lower.normalize()).premultiply(arm.quaternion.clone().invert());
   wrist.quaternion.multiplyQuaternions(arm.quaternion,elbow.quaternion).invert()
}
// Limit the downstroke at the floor without changing the bearing or
// shortening the sword. The attack bake samples this same pose.
function clearFloor(rig,grip,axis,length){
   const q=rig.body.quaternion;
   const handY=rig.hip.position.y+rig.body.position.y+grip.clone().applyQuaternion(q).y;
   const limit=clamp((.21-handY)/length,-1,.98);
   const dir=axis.clone().applyQuaternion(q);
   if(dir.y>=limit)return;
   dir.y=0;
   if(dir.lengthSq()<1e-6)dir.z=1;
   dir.setLength(Math.sqrt(1-limit*limit));dir.y=limit;
   axis.copy(dir).applyQuaternion(q.clone().invert())
}
export class DragonRig{
 constructor(parent,id,team){
    this.id=id;this.team=team;this.root=group(parent);
    this.mat=hardMaterial({env:1.02});this.bones=[];this.shell=[];this.parts={};
    this.arms=[];this.legs=[];this.nozzles=[];this.guns=[];this.tail=[];this.tailBasis=new T.Quaternion();
    // The collections are spaced out on the Blender workbench. Bind the
    // common skeleton below its display root, then resolve skin swaps by joint.
    const {nodes}=library('dragon');
    const piece=name=>{
       if(this.parts[name])return this.parts[name];
       const link=nodes.get('base_'+name),skin=nodes.get('base_'+name+'_skin');
       const parent=link.parent==='base'?this.root:piece(link.parent.slice(5));
       const bone=place(group(parent),link);
       const mesh=place(new T.Mesh(skin.geometry,this.mat),skin);
       bone.name=name;mesh.name='Dragon_'+name;
       mesh.castShadow=mesh.receiveShadow=true;
       mesh.userData.switchable=true;
       bone.add(mesh);this.shell.push({mesh,key:name});
       this.parts[name]=bone;this.bones.push(bone);return bone
    };
    this.hip=piece('pelvis');this.baseH=this.hip.position.y;
    this.body=piece('chest');this.head=piece('head');
    this.crest=piece('thunderCrest');
    this.eye=group(this.head,0,-.17,1.46);
    this.reactor=group(this.body,0,.024,2.07);
    this.shield=piece('moonShield');this.halo=piece('halo');
    for(const s of sides){
       const side=s<0?'R':'L';
       this.legs.push({leg:piece('thigh'+side),knee:piece('shin'+side),ankle:piece('foot'+side),s});
       this.arms.push({s,arm:piece('upperArm'+side),elbow:piece('forearm'+side),
          wrist:piece('hand'+side),pauldron:piece('shoulder'+side),wing:piece('wing'+side)});
       this.nozzles.push({s,thrust:group(this.body,s,-.07,-1.68)})
    }
    const blade=this.arms[0].blade=piece('sword');
    this.blades=[{node:blade,s:-1,base:group(blade,0,.47,0),tip:group(blade,0,8.55,0),edgeColor:0xffcb46}];
    this.sheath=piece('sheath');
    for(let i=0;i<12;i++)this.tail.push(piece('tail'+i));
    installCradle(this);
    this.carry=new SwingBlend([this.hip,this.body,this.head,blade,
       ...this.arms.flatMap(({arm,elbow,wrist,pauldron})=>[arm,elbow,wrist,pauldron])]);
    this.pose({},0,0,true)
 }
 pose(a,t,dt,park=false){
    beginPerformance(this, a, dt, park);
    const f=formOf(a),asc=f==='super',h=a.act,cut=h?.kind==='slash',i=h?.dragon;
    // The opening catch already has an authored draw. Blend chained cuts only.
    this.carry.begin(a,cut?h:null,dt,false);
    const u=h?sat(h.t/h.len):0,time=h?.t||0;
    const k=cut?swingProgress(h)-contactPhase(h):0,sign=h?.step===1?-1:1;
    if(f!==this.form){
       this.summon=asc&&this.form&&!park?1:0;
       this.form=f;
       for(const {mesh,key} of this.shell){
          const skin=library('dragon').nodes.get(f+'_'+key+'_skin');
          place(mesh,skin).geometry=skin.geometry
       }
       this.flare=park?0:.2
    }
    this.flare=Math.max(0,this.flare-dt);
    this.mat.userData.flash.value=(a.flash||0)*.7+this.flare*1.7;
    const run=park?0:sat((a.speed||0)/24),air=!!a.airborne,walk=air?0:run;
    const sway=Math.sin(t*2.7),pulse=Math.sin(u*PI),hit=a.stun?sat(a.stun*4):0;
    const drift=run*Math.sin(t*13.5);
    const grip=V(asc?-4.169:-3.58,asc?-1.67:-1.36,1.43+drift*.42),off=V(asc?4.169:3.58,asc?-1.67:-1.36,1.43-drift*.42);
    const axis=asc?V(-.73,.082,.74):V(-.65,-.08,.8);
    const m=dragonMotion(a,grip,off,axis);
    if(cut){
       const drive=ease(k,-.22,.04)*(1-ease(k,.13,.51));
       m.step=sign*drive*.73;m.rise=-drive*.17;m.fan=drive*.23
    }
    this.trail=m.trail;
    this.hip.position.y=this.baseH+(asc?1.071:0)+.049*sway+walk*.087*Math.sin(t*27)+m.rise;
    this.body.rotation.set(.16*run-.26*hit+m.pitch,
       cut?.69*sign*Math.sin(k*5.1)*ease(time,0,.068):m.yaw,-(a.strafe||0)*.24+.07*hit+m.roll);
    this.head.position.z=asc?1.117:.781;
    this.head.rotation.set(-.042+.037*sway-.32*m.pitch,.024*sway-clamp(this.body.rotation.y,-1,1)*.38,hit*.13);
    if(i===6&&asc)this.head.rotation.y=0;
    this.crest.visible=f==='thunder';
    if(this.crest.visible){
       const drop=1-ease(time,.015,.195);
       this.crest.position.y=13*drop+.24*Math.sin(PI*ease(time,.195,.252));
       this.crest.rotation.y=-.71*drop
    }
    this.halo.visible=this.shield.visible=f==='moon';
    if(this.shield.visible){
       // Leave the gold carrier on the back. Clear the crest before
       // turning the disc face down and moving it over the pilot.
       const fly=ease(time,0,.33)*(1-ease(time,.98,1.23));
       const tilt=ease(fly,.55,1);
       this.shield.position.set(0,1.22+6.32*fly,-1.95-1.44*Math.sin(fly*PI)+2.92*tilt);
       this.shield.rotation.set(tilt*(PI/2+.17),0,2*PI*fly)
    }
    // Ice bullets form in the gap between two open palms. The sword and
    // bullet stance share the tiger shell, so the hands follow the action.
    if(f==='tiger'){
       for(const {wrist,s} of this.arms){
          const palm=wrist.children[0];
          palm.geometry=asset('dragon',f+'_'+wrist.name+(i===7?'_open':'_skin'));
          palm.rotation.y=i===7?-s*(1.11-.64*ease(time,.21,.32)):0
       }
    }else for(const {wrist} of this.arms)wrist.children[0].rotation.y=0;
    this.arms[0].wrist.children[0].visible=f!=='king';
    this.blades[0].tip.position.set(f==='king'?-1.55:0,f==='king'?9.12:8.61,0);
    this.tail[0].visible=asc||f==='tiger'||f==='thunder';
    if(this.tail[0].visible){
       // Describe the arc in pelvis space so curls cannot stack pitch and
       // drive the tip through the ground or up through the wrist.
       const basis=this.tailBasis.identity();
       for(const [j,part] of this.tail.entries()){
          const pitch=asc?-.376+.041*Math.min(j,5):-.192+.038*Math.min(j,6);
          const yaw=asc?-1.244-.063*j-.287*Math.max(0,j-5):-.39-.107*j;
          part.rotation.set(pitch,yaw+.098*Math.sin(t*3-j*.32)+(asc?0:.48*Math.sin(time*11-j*.24)),0,'YXZ');
          part.quaternion.premultiply(basis.invert());
          basis.invert().multiply(part.quaternion)
       }
    }
    // Transfer weight onto the bent front knee as the running cycle fades.
    const freeStep=1-sat(Math.abs(m.step));
    const stridePose=walk*Math.sin(t*13.5)*freeStep+m.step;
    for(const {leg,knee,ankle,s} of this.legs){
       const stride=s*stridePose;
       leg.position.x=(asc?1.247:1.52)*s;
       leg.rotation.set(-.26+stride*.42-(air?.26*(s+1)*freeStep:0)-m.charge*.44,s*(asc?.23:.13),s*(asc?.426:.351));
       knee.rotation.x=.48+Math.max(0,-stride)*.38+(air?.57:0);
       ankle.rotation.set(asc?-.606:-.22+(air?.43:0),asc?0:.283*s,asc?.446*s:-.351*s)
    }
    const blade=this.arms[0].blade;
    const drawing=i===4&&!asc&&time<.12;
    blade.visible=!drawing&&!!(asc||cut||[3,4,6].includes(i));
    this.sheath.visible=drawing||(!blade.visible&&(f==='base'||f==='lion'));
    if(i===4&&!asc&&time<.17){
       // Match the carried hilt in chest coordinates at the hand-off.
       const q=this.body.quaternion.clone().invert();
       const w=ease(time,0,.12)*(1-ease(time,.12,.17));
       grip.lerp(this.sheath.position.clone().sub(this.body.position).applyQuaternion(q),w);
       axis.lerp(UP.clone().applyQuaternion(this.sheath.quaternion).applyQuaternion(q),w)
    }
    // A first attack catches the falling sword immediately. The flourish
    // never holds up a command or changes the replicated combat state.
    this.summon=h||a.fired||a.guard||a.down||a.dead?0:Math.max(0,this.summon-dt);
    const summon=this.summon,reach=ease(summon,0,.23)*(1-ease(summon,.76,1));
    blade.position.y=19*ease(summon,.24,.67);
    if(summon>.67)blade.visible=false;
    this.paired=false;
    if(summon){
       grip.lerp(V(-3.01,2.57,1.18),reach);
       axis.lerp(UP,reach)
    }
    if(a.guard&&!h&&!a.fired){
       grip.set(-1.19,.32,2.11);off.set(1.19,.32,2.11);axis.set(.85,.62,.12)
    }
    if(cut){
       const angle=clamp(k*5.4,-1.39,1.68)*sign;
       const vertical=h.heavy||h.style==='dive'||h.style==='lift';
       grip.set(-1.35+Math.sin(angle)*.98,.11-.63*angle,2.48-.54*Math.abs(angle));
       if(vertical){
          const y=h.style==='lift'?angle:-angle;
          axis.set(.14,Math.sin(y),Math.cos(y));grip.y=.16+1.45*Math.sin(y)
       }else axis.set(Math.sin(angle),-.29*angle,Math.cos(angle));
       off.lerp(V(3.61,.16,-1.31),ease(angle,-1.24,.91));
       if(!asc){
          if(vertical){
             grip.z+=.67;grip.x=-1.46;
             this.body.rotation.x+=.23*Math.sin(angle)
          }else{
             grip.x+=1.11*Math.sin(angle);grip.z+=.37;
             this.body.rotation.z-=.18*Math.sin(angle)
          }
       }
       if(asc){
          // The two-handed sword drives a rising stroke, return cut and
          // overhead finish. Keep the blade centre line on the baked path.
          const sweep=clamp(k*6.37,-1.38,1.47);
          grip.set(.67*Math.sin(sweep),.26+.83*Math.sin(sweep),2.17+.41*Math.cos(sweep));
          if(h.step===0)axis.set(.32*Math.sin(sweep),Math.sin(sweep),Math.cos(sweep));
          if(h.step===1)axis.set(-Math.sin(sweep),-.51*Math.sin(sweep),Math.cos(sweep));
          if(h.heavy)axis.set(0,-Math.sin(sweep),Math.cos(sweep));
          this.paired=true
       }
       if(h.aimVector){
          const aim=h.aimVector.clone().applyAxisAngle(UP,-a.yaw).sub(this.body.position).sub(this.hip.position);
          aim.applyQuaternion(this.body.quaternion.clone().invert()).sub(grip);
          axis.normalize().lerp(aim.normalize(),1-ease(Math.abs(k),.028,.161))
       }

    }
    if((i===6&&!asc||asc&&!h&&a.fired)&&a.p){
       const dest=i===6?h.lock:a.target?.p?.clone().add(V(0,4.2,0));
       if(dest){
          const aim=dest.clone().sub(a.p).applyAxisAngle(UP,-a.yaw).sub(this.hip.position).sub(this.body.position);
          aim.applyQuaternion(this.body.quaternion.clone().invert()).sub(grip);
          const w=i===6?ease(time,.235,.32)*(1-ease(time,.658,.8)):ease(a.fired,.04,.2);
          axis.normalize().lerp(aim.normalize(),w)
       }
    }
    axis.normalize();
    const scale=1+m.charge*.81;
    if(!air&&blade.visible&&(cut||i===4||asc&&i===2)){
       clearFloor(this,grip,axis,this.blades[0].tip.position.length()*scale)
    }
    if(m.bind===1)this.paired=true;
    if(this.paired||m.bind)off.lerp(grip.clone().addScaledVector(axis,-.86*scale),this.paired?1:m.bind);
    for(const {s,pauldron,wing} of this.arms){
       pauldron.position.x=s*(asc?2.35:2.06);
       pauldron.rotation.z=s*(.043*sway+.36*m.fan+.086*pulse);
       wing.rotation.set(.05*sway,s*((asc?.056:.095)+.063*sway),s*(.067*sway+m.fan));
    }
    armPose(this.arms[0],grip,f==='king'?axis:null);armPose(this.arms[1],off);
    blade.quaternion.setFromUnitVectors(UP,axis);
    // The hook is offset from the root of the curved blade.
    if(f==='king')blade.rotateZ(-Math.atan2(1.55,9.12));
    blade.scale.setScalar(scale);
    this.swing=cut?1:0;
    if(this.carry.fade)for(const node of this.carry.parts.keys())this.carry.mix(node);
    finishPerformance(this, a, dt, park);
    poseRecovery(this,a);settleRecovery(this,a)
 }
 destroy(){this.mat.dispose();this.root.removeFromParent()}
}
