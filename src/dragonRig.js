import {T,PI,V,UP,group,sides,clamp,sat,smoothstep as ease} from './common.js';
import {hardMaterial} from './geometry.js';
import {installCradle,poseRecovery,settleRecovery} from './recoveryMotion.js';
import {contactPhase} from './melee.js';
import {formOf,forms,impactAt} from './dragon.js';
import {SwingBlend} from './swingMotion.js';
import {armor,warmForms} from './dragonArmor.js';

const down=V(0,-1,0);
function armPose({arm,elbow,wrist,s},p){
   // Solve in chest space, elbow out and behind the grip. Even the second
   // hand is driven by a point on the shaft, not an independent animation.
   const diff=p.clone().sub(arm.position),dist=diff.length(),axis=diff.normalize();
   const pole=V(s*.73,-1,-.69);
   pole.addScaledVector(axis,-pole.dot(axis)).normalize();
   const bend=Math.sqrt(Math.max(.018,1.52**2-(dist*.5)**2));
   const v=axis.multiplyScalar(dist*.5).addScaledVector(pole,bend);
   const lower=p.clone().sub(arm.position).sub(v);
   arm.quaternion.setFromUnitVectors(down,v.clone().normalize());
   elbow.position.y=-v.length();
   elbow.quaternion.setFromUnitVectors(down,lower.normalize()).premultiply(arm.quaternion.clone().invert());
   wrist.position.y=-v.length();
   wrist.quaternion.multiplyQuaternions(arm.quaternion,elbow.quaternion).invert()
}
export class DragonRig{
 constructor(parent,id,team){
    this.id=id;this.team=team;this.root=group(parent);this.baseH=2.81;
    this.mat=hardMaterial({env:1.02});this.bones=[];this.shell=[];this.parts={};
    this.arms=[];this.legs=[];this.nozzles=[];this.guns=[];this.tail=[];this.tailBasis=new T.Quaternion();
    const piece=(parent,key,name,x,y,z,s=0)=>{
       const bone=group(parent,x,y,z),mesh=new T.Mesh(armor('base',key),this.mat);
       bone.name=name+(s<0?'R':s?'L':'');mesh.name='Dragon_'+bone.name;
       mesh.castShadow=mesh.receiveShadow=true;
       if(s)mesh.scale.x=s;
       bone.add(mesh);this.shell.push({mesh,key});
       this.parts[bone.name]=bone;this.bones.push(bone);return bone
    };
    this.hip=piece(this.root,'hip','pelvis',0,this.baseH,0);
    this.body=piece(this.hip,'body','chest',0,1.47,0);
    this.head=piece(this.body,'head','head',0,1.93,.17);
    this.eye=group(this.head,0,-.17,1.46);
    this.halo=piece(this.body,'halo','halo',0,1.22,-1.95);
    for(const s of sides){
       const leg=piece(this.hip,'leg','thigh',1.52*s,.04,0,s);
       const knee=piece(leg,'shin','shin',0,-1.09,0,s);
       const ankle=piece(knee,'boot','foot',0,-1.15,0,s);
       this.legs.push({leg,knee,ankle,s});
       const arm=piece(this.body,'arm','upperArm',s*2.03,.63,0,s);
       const elbow=piece(arm,'elbow','forearm',0,-1.52,0,s);
       const wrist=piece(elbow,'hand','hand',0,-1.52,0,s);
       const pauldron=piece(this.body,'shoulder','shoulder',2.06*s,.86,-.01,s);
       const wing=piece(this.body,'wing','wing',s*1.96,.83,-1.16,s);
       this.arms.push({s,arm,elbow,wrist,pauldron,wing});
       this.nozzles.push({s,thrust:group(this.body,s,-.07,-1.68)})
    }
    const blade=this.arms[0].blade=piece(this.arms[0].wrist,'sword','sword',0,0,0);
    this.blades=[{node:blade,s:-1,base:group(blade,0,.47,0),tip:group(blade,0,8.55,0),edgeColor:0xffcb46}];
    this.sheath=piece(this.hip,'sword','sheath',0,.41,-1.56);
    this.sheath.rotation.z=-2.24;this.sheath.position.set(-1.69,3.68,-2.18);this.sheath.scale.setScalar(1.01);
    let parentTail=this.hip;
    for(let i=0;i<12;i++){
       const joint=piece(parentTail,i===11?'tip':'tail','tail'+i,0,i?0:-.19,-.91);
       joint.scale.setScalar(.991);this.tail.push(joint);parentTail=joint
    }
    warmForms([...forms,'super'],[...new Set(this.shell.map(({key})=>key))]);
    installCradle(this);
    this.carry=new SwingBlend([this.hip,this.body,this.head,blade,
       ...this.arms.flatMap(({arm,elbow,wrist,pauldron})=>[arm,elbow,wrist,pauldron])]);
    this.pose({},0,0,true)
 }
 pose(a,t,dt,park=false){
    const f=formOf(a),asc=f==='super',h=a.act,cut=h?.kind==='slash',i=h?.dragon;
    // The opening catch already has an authored draw. Blend chained cuts only.
    this.carry.begin(a,cut?h:null,dt,false);
    const u=h?sat(h.t/h.len):0,time=h?.t||0;
    const lift=i===4?ease(time,.12,1.09)*(1-ease(time,1.57,impactAt)):0;
    const finish=i===4?ease(time,1.56,impactAt)*(1-ease(time,2.09,2.48)):0;
    const k=cut?u-contactPhase(h):0,sign=h?.step===1?-1:1;
    if(f!==this.form){
       this.summon=asc&&this.form&&!park?1:0;
       this.form=f;
       for(const {mesh,key} of this.shell)mesh.geometry=armor(f,key);
       this.flare=park?0:.2
    }
    this.flare=Math.max(0,this.flare-dt);
    this.mat.userData.flash.value=(a.flash||0)*.7+this.flare*1.7;
    const run=park?0:sat((a.speed||0)/24),air=!!a.airborne,walk=air?0:run;
    const sway=Math.sin(t*2.7),pulse=Math.sin(u*PI),hit=a.stun?sat(a.stun*4):0;
    this.hip.position.y=this.baseH+(asc?1.071:0)+.049*sway+walk*.087*Math.sin(t*27)+lift*2.66-finish*.23;
    this.body.rotation.set(.16*run-.26*hit-.24*lift+.38*finish,
       cut?.69*sign*Math.sin(k*5.1):i===6&&asc?ease(u,.06,.79)*2*PI:0,-(a.strafe||0)*.24+.07*hit);
    this.head.position.z=asc?1.117:.781;
    this.head.rotation.set(-.042+.037*sway-.43*lift,.024*sway-this.body.rotation.y*.38,hit*.13);
    this.halo.visible=f==='moon';
    this.halo.position.set(0,1.3+pulse*2.09,-1.77);
    this.halo.rotation.set(-pulse*1.39,0,t*.89);
    this.tail[0].visible=asc||f==='tiger'||f==='thunder';
    if(this.tail[0].visible){
       // Describe the arc in pelvis space so curls cannot stack pitch and
       // drive the tip through the ground or up through the wrist.
       const basis=this.tailBasis.identity();
       for(const [j,part] of this.tail.entries()){
          const pitch=asc?-.376+.041*Math.min(j,5):-.192+.038*Math.min(j,6);
          const yaw=asc?-1.244-.063*j-.287*Math.max(0,j-5):-.39-.107*j;
          part.rotation.set(pitch,yaw+.098*Math.sin(t*3-j*.32),0,'YXZ');
          part.quaternion.premultiply(basis.invert());
          basis.invert().multiply(part.quaternion)
       }
    }
    for(const {leg,knee,ankle,s} of this.legs){
       const stride=s*walk*Math.sin(t*13.5);
       leg.position.x=(asc?1.247:1.52)*s;
       leg.rotation.set(-.26+stride*.54-(air?.43*(s+1):0)-lift*.48,s*(asc?.23:.13),s*(asc?.426:.351));
       knee.rotation.x=.48+Math.max(0,stride)*.56+(air?.57:0);
       ankle.rotation.set(asc?-.606:-.22+(air?.43:0),asc?0:.283*s,asc?.446*s:-.351*s)
    }
    const blade=this.arms[0].blade;
    blade.visible=!!(asc||cut||[3,4,6].includes(i));this.sheath.visible=!blade.visible&&(f==='base'||f==='lion');
    // A first attack catches the falling sword immediately. The flourish
    // never holds up a command or changes the replicated combat state.
    this.summon=h||a.fired||a.guard||a.down||a.dead?0:Math.max(0,this.summon-dt);
    const summon=this.summon,reach=ease(summon,0,.23)*(1-ease(summon,.76,1));
    blade.position.y=19*ease(summon,.24,.67);
    if(summon>.67)blade.visible=false;
    const drift=run*Math.sin(t*13.5);
    const grip=V(asc?-4.169:-3.58,asc?-1.67:-1.36,1.43+drift*.42),off=V(asc?4.169:3.58,asc?-1.67:-1.36,1.43-drift*.42);
    const axis=asc?V(-.73,.082,.74):V(-.65,-.08,.8);
    this.paired=false;
    if(summon){
       grip.lerp(V(-3.01,2.57,1.18),reach);
       axis.lerp(UP,reach)
    }
    if(a.guard||i===5){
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

    }else if(i===4){
       grip.set(-.18,1+lift*2.3-finish*1.36,1.98+finish*.69);
       const angle=1.44*ease(time,1.56,impactAt)+.54*finish;
       axis.set(.04,Math.cos(angle),Math.sin(angle));this.paired=true
    }else if(i===6&&asc){
       grip.set(-1.85,.18,2.33);axis.set(-1,.03,.28)
    }else if(i===3||i===2&&asc){
       const rot=i===2?-1.42*Math.cos((time-.097)*PI/.167):clamp((time-.32)*6,-1.62,1.47);
       grip.set(-1.21+Math.sin(rot)*.95,.18,2.46);
       if(i===3&&asc)axis.set(.18,Math.sin(rot),Math.cos(rot));
       else axis.set(Math.sin(rot),-.19,Math.cos(rot))
    }else if(i===6||asc&&a.fired>0){
       grip.set(-.72,.19,2.71);axis.set(.13,0,1)
    }else if(f==='phoenix'||f==='lion'){
       grip.set(-3.83,-.43,.87);off.set(3.83,-.43,.87)
    }
    axis.normalize();
    if(this.paired)off.copy(grip).addScaledVector(axis,-.86);
    for(const {s,pauldron,wing} of this.arms){
       pauldron.position.x=s*(asc?2.35:2.06);
       pauldron.rotation.z=s*(.043*sway+.25*lift+.086*pulse);
       wing.rotation.set(.05*sway,s*((asc?.056:.095)+.063*sway),s*(.067*sway+.23*lift));
    }
    armPose(this.arms[0],grip);armPose(this.arms[1],off);
    blade.quaternion.setFromUnitVectors(UP,axis);
    blade.scale.setScalar(i===4?1+lift*.69+finish*.96:1);
    this.swing=cut?1:0;
    if(this.carry.fade)for(const node of this.carry.parts.keys())this.carry.mix(node);
    poseRecovery(this,a);settleRecovery(this,a)
 }
 destroy(){this.mat.dispose();this.root.removeFromParent()}
}
