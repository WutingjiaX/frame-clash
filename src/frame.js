import {fitImpulse,poseImpulse} from './impulseRig.js';
import * as freedom from './freedomRig.js';
import {shotMotion} from './shotMotion.js';
import {broken,WEAPON,SHIELD,DRIVE,LEGS} from './wear.js';
import * as pt from './thirtyRig.js';
import {serviceJoint} from './keelArt.js';
import {dorsalPack,mantle} from './eclipseArt.js';
import {asset,prop,mountBranch} from './foundry.js';
import {Employee} from './employee.js';
import {xArmor,xPalette,foldArms} from './xArt.js';
import {launcherAge} from './shoulderLauncher.js';
import {installBazooka,poseBazooka} from './bazooka.js';
import {installSupport,poseSupport} from './supportRig.js';
import {landAt,mount,release} from './support.js';
import * as hi from './hinu.js';
import {readyNu,mountNu} from './nuModel.js';
import {mountStudio,studioSlot} from './studioRig.js';
import {arrayRig,poseArray} from './halo.js';
import {Chassis,armor,equipment,booster,shoulder} from './armor.js';
import {contactPhase,forward,right,facing} from './battle.js';
import {SwingBlend,swingProgress,plantFoot,aimLimb,braceArm} from './swingMotion.js';
import {installCradle,poseRecovery,settleRecovery} from './recoveryMotion.js';
import {T,V,PI,sides,group,units,SF,MARK42,UP,sat,lerp,clamp,damp,smoothstep} from './common.js';
import {hardMaterial,emitter,sprite,glowTexture} from './geometry.js';

// All dimensions in common rig space, y up, +z forward.
const geomCache=new Map();
function built(key,g,m,build,shadow=true){
 let geo=geomCache.get(key);
 if(!geo){const b=new Chassis();build(b);geo=b.geo();geo.userData.shared=true;geomCache.set(key,geo)}
 const mesh=new T.Mesh(geo,m);mesh.castShadow=shadow;mesh.receiveShadow=shadow;g.add(mesh);return mesh
}
const q1=new T.Quaternion(),q2=new T.Quaternion(),q3=new T.Quaternion(),e1=new T.Euler();
function glowTube(parent,light,outer,radius,length,alpha=1){
 const mat=new T.MeshBasicMaterial({color:light,transparent:true,opacity:alpha,depthWrite:false,toneMapped:false,blending:outer?T.AdditiveBlending:T.NormalBlending});
 const mesh=new T.Mesh(asset('salvage','Edge'),mat);mesh.scale.set(radius,length,radius);mesh.position.y=length/2;mesh.renderOrder=outer?6:5;parent.add(mesh);return mesh
}
// Sculpt the plume along the nozzle's local axis. The camera may look straight into it.
function plume(parent,color,side){
 const mat=new T.ShaderMaterial({
   uniforms:{tint:{value:new T.Color(color)},phase:{value:0}},
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
   vertexShader:`
     varying vec2 p; varying float incidence;
     uniform float phase;
     void main(){
        p=uv;
        vec3 z=position;
        float r=1.+.045*sin(phase*2.+uv.y*22.+uv.x*12.566);
        z.xz*=r;
        vec4 v=modelViewMatrix*vec4(z,1.);
        incidence=abs(dot(normalize(normalMatrix*normal),normalize(v.xyz)));
        gl_Position=projectionMatrix*v;
     }`,
   fragmentShader:`
     varying vec2 p; varying float incidence;
     uniform vec3 tint; uniform float phase;
     void main(){
        // MSAA may extrapolate varyings beyond the triangle at the rim.
        // Negative input to a fractional power poisons both bloom passes.
        float t=clamp(p.y,0.,1.);
        float axis=pow(clamp(incidence,0.,1.),.72);
        float ripple=sin(phase+41.*t)+.43*cos(phase*1.75-73.*t+p.x*6.283);
        float cell=1.+.096*ripple;
        float fade=(1.-smoothstep(.04,.94,t))*(.25+.62*axis);
        vec3 cold=mix(tint,vec3(.81,.968,1.),(1.-smoothstep(.041,.57,t))*.62);
        vec3 outC=mix(cold,tint,.12+.16*t);
        gl_FragColor=vec4(outC,fade*cell*.86);
        #include <colorspace_fragment>
     }`
 });
 const craft=new T.Mesh(asset('salvage','Jet'),mat);craft.position.y=1.69;
 craft.renderOrder=6;parent.add(craft);
 const inner=glowTube(parent,0xcdf6ff,true,.214,1.55,.74);
 return mat.uniforms.phase
}

import {DragonRig} from './dragonRig.js';
export class Frame{
 constructor(parent,id,team=0,custom=null,options={}){
   if(units[id].dragon)return custom?new Frame(parent,0,team,custom,options):new DragonRig(parent,id,team);
   if(units[id].office)return custom?new Frame(parent,0,team,custom,options):new Employee(parent,id,team);
   this.id=id;this.team=team;this.custom=custom;this.root=group(parent);this.parts={};this.bones=[];
   const impulse=this.impulse=units[id].sword&&!custom;
   this.sf=units[id].sf&&!custom;
   const sf=this.sf||impulse;
   const bird=units[id].pt30&&!custom;
   const nu=this.nu=id===3&&!custom,x=this.viewfinder=units[id].code==='X'&&!custom;
   const studio=!custom&&studioSlot(id);
   const authored=this.authored=studio||(nu&&readyNu());
   const mark=id===MARK42,original=mark&&!custom;
   this.baseH=sf?4.50:bird?4.696:nu?4.89:4.214;this.mat=hardMaterial({plating:!original,enamel:original,field:true,env:nu?.72:.98});this.nozzles=[];this.arms=[];this.legs=[];this.guns=[];this.blades=[];
   const color=team?0xff493a:units[id].glow,light=emitter(color);this.color=color;
   const link=(parent,k,offsetX,y,z,s=0)=>{
      const name=k+(s<0?'R':s>0?'L':'');
      const g=group(parent,offsetX,y,z);g.name=name;this.parts[name]=g;this.bones.push(g);
      if(!custom&&!authored)built('rig/'+id+'/'+color+'/'+name,g,this.mat,b=>b.flip(s||1,()=>{if(x&&xArmor(b,k,s))return;nu?hi.armor(b,k,s):armor(b,k,x?0:id,team,light,s,x?xPalette:undefined)}));
      const joint=k==='shin'&&!original,band=options.livery??color;
      if(!custom&&id!==3&&(joint||k==='chest'&&id<3)){
         built('keel/'+id+'/'+name+'/'+band,g,this.mat,b=>b.flip(s||1,()=>{
           if(joint)serviceJoint(b,band);
           else dorsalPack(b,id)
         }))
      }
      return g
   };
   this.hip=link(this.root,'pelvis',0,this.baseH,0);this.body=link(this.hip,'chest',0,nu?.38:original?.54:.653,0);this.head=link(this.body,'head',0,custom?2.012:original?2.035:nu?1.997:impulse?1.964:1.895,custom?.067:original?.072:nu?.403:.31);
   const base=this.body;
   if(bird)pt.equip(this);
   this.mounts=[];
   if(!custom&&!nu&&!mark&&!bird&&!x&&!sf)for(const side of sides){
     const hinge=group(base,side*.83,1.04,-1.29);
     if(!authored)built('kit/'+id+'/'+side+'/'+color,hinge,this.mat,b=>b.flip(side,()=>b.at(-.83,-1.04,1.29,null,()=>equipment(b,id,team,light,side))));
     this.mounts.push({side,hinge});
   }
   if(mark){this.reactor=group(this.body,0,original?1.128:1.032,original?.657:.73);this.arcHalo=sprite(this.reactor,0,0,0,color,.58,.2)}
   if(!custom&&!mark&&!bird&&!x&&!sf){
     this.eye=sprite(this.head,-.092,.103,1.243,color,.582,.95);
     this.eye.scale.x=1.19;
     if(studio){
       this.eye.position.set(id===1?-.211:id===2?0:-.146,id===1?.172:.132,id===2?.88:.984);
       this.eye.scale.set(.83,.369,1);this.eye.material.opacity=.619
     }
     if(id===3){this.eye.position.set(0,.033,.405);this.eye.scale.set(.428,.114,1);this.eye.material.opacity=.16}
   }
   for(const s of sides){
     const leg=link(this.hip,'thigh',s*(sf?.562:bird?.642:nu?.542:original?.428:.685),bird?.533:-.024,0,s),knee=link(leg,'shin',0,-1.834,0,s),ankle=link(knee,'foot',0,sf?-2.104:bird?-2.936:nu?-2.346:-1.963,0,s);
     let contact;
     if(options.display&&!custom){
        contact=new T.Mesh(new T.PlaneGeometry(3.8,5.3),new T.MeshBasicMaterial({color:0x010205,transparent:true,opacity:.96,map:glowTexture(),depthWrite:false}));
        contact.rotation.x=-PI/2;contact.renderOrder=3;this.root.add(contact)
     }
     this.legs.push({s,leg,knee,ankle,contact});
     const arm=link(base,'upperArm',s*(custom?1.626:[1.68,1.842,1.61,1.167,1.022,0,1.396,1.43,1.237][impulse?SF:id]),nu?1.228:1.376,-.048,s),elbow=link(arm,'forearm',0,bird?-1.057:nu?-.924:original?-1.14:-1.361,0,s),wrist=link(elbow,'hand',0,bird?-1.217:nu?-1.275:original?-1.21:-1.487,0,s);
     const mount=group(wrist);
     const hasGun=s<0||id===2||!!bird||sf;
     let gunRoot=null,blade=null;
     if(mark){
       const front=group(wrist,0,-.2,.16);this.guns.push({node:wrist,front,flash:sprite(front,0,0,0,color,1.4,0),s});
     }else if(hasGun){
       gunRoot=group(mount);
       if(!authored){
          if(id===3)built('caster/'+color+'/'+id,gunRoot,this.mat,hi.rifle);
          else if(!x){
             const kit=id===1?'pilot_siege':id===2?'pilot_raptor':id===6?'pilot_30th':'pilot_ranger';
             const shell=mountBranch(gunRoot,kit,'rifleR');
             shell.rotation.set(0,0,0)
          }
       }
       const front=group(gunRoot,0,sf?.334:id===3?.409:.516,[3.44,4.37,2.16,3.814,0,0,3.651,.34,3.456][impulse?SF:id]),flash=sprite(front,0,0,0,color,1.7,0);
       this.guns.push({node:gunRoot,front,flash,s});gunRoot.userData.front=front;
       if(custom?.options?.weapons===false)gunRoot.children[0].visible=false;
       blade=group(mount);const edge=group(blade,0,.47,.02);
       prop(blade,'arsenal','Hilt');
       const L=id===1?4.6:id===2?4.4:5.07;
       const edgeColor=nu&&authored?(team?0xff655c:0xff54d5):bird||sf?0xff40bc:color;
       if(id===1){
         prop(edge,'arsenal','PileDriver')
       }else{
       glowTube(edge,0xfffeee,false,.106,L);glowTube(edge,edgeColor,true,.261,L+.12,.89);glowTube(edge,edgeColor,true,.44,L+.33,.175);
       }
       const tip=group(edge,0,L,0);sprite(edge,0,.15,0,authored?edgeColor:color,1.31,.92);
       this.blades.push({node:blade,base:edge,tip,s,edgeColor});
     }
     let pauldron;
     if(!custom){
        pauldron=group(base,...arm.position.toArray());
        if(!authored)built('shield/'+id+'/'+color+'/'+s,pauldron,this.mat,b=>b.flip(s,()=>x?b.box(.05,.03,-.03,1.01,.47,1.10,xPalette[0],.17):nu?hi.shoulder(b):shoulder(b,id,s,team,light)))
        const band=options.livery??color;
        if(id<3)built('eclipse/'+id+'/'+team+'/'+s+'/'+band,pauldron,this.mat,b=>b.flip(s,()=>mantle(b,s,id,team,band)))
     }
     if(nu&&s>0){this.buckler=group(elbow,1.031,-.534,-.321);if(!authored)built('nuShield',this.buckler,this.mat,hi.shield)}
     this.arms.push({s,arm,elbow,wrist,mount,gunRoot,blade,pauldron});
     const jet=mark?group(ankle,0,-.37,.02):group(base,s*(nu?.32:.527),nu?.915:1.05,nu?-1.931:-1.361);
     if(!custom&&!mark&&!authored)built('drive/'+id+'/'+color,jet,this.mat,b=>nu?hi.booster(b):booster(b,x?0:id,team,light));
     const thrust=group(jet,0,mark||nu?0:-.398,mark?0:custom?-.49:nu?-.53:-1.027),exhaust=group(thrust);
     exhaust.rotation.x=-PI*.5;
     const phase=plume(exhaust,color,s);
     const halo=sprite(thrust,0,0,-.21,color,1.72,.88);
     this.nozzles.push({jet,thrust,exhaust,halo,s,phase});
   }
   if(id===3){arrayRig(this,built);if(!options.display){installSupport(this);if(nu)installBazooka(this)}}
   if(nu&&authored)this.motion=mountNu(this);
   if(studio)this.studio=mountStudio(this);
   if(this.sf)freedom.fit(this);
   if(impulse)fitImpulse(this);
   if(custom)custom.mount(this);
   installCradle(this);
   this.carry=new SwingBlend([...this.bones,...this.arms.flatMap(p=>[p.pauldron,p.blade])]);
   this.breathe=0;this.step=0;this.air=0;this.firing=0;this.burst=0;this.swing=0;this.guard=0;this.speed=0;this.stagger=0;this.crouch=0;
 }
 pose(a,t,dt,showcase=false){
   if(showcase&&this.sf)return freedom.park(this,t);
   if(showcase&&this.pt)return pt.park(this,t);
   const raw=a.act,attacking=raw?.kind==='slash'||raw?.kind==='thrust',special=raw?.kind==='cannon'||raw?.kind==='ult';
   const u=raw?swingProgress(raw):0;
   const carry=this.carry;
   carry.begin(a,attacking?raw:null,dt);
   const support=raw?.support,seat=support?1-release(raw.t):0;
   const braced=support?seat*smoothstep(raw.t,.19,landAt):0;
   const reach=support?braced*(1-mount(raw.t)):0;

   const hit=a.stun>0?1:0;
   const tech=a.tech>0?Math.sin(PI*a.tech/a.techDuration):0;
   const techRoll=tech*(a.techSide||1);
   const impact=a.reaction>0?a.impact:null;
   // First the chassis absorbs the blow, then the torso and head spring back.
   const phaseHit=impact?1-a.reaction/impact.duration:0;
   const recoilCut=impact?.cut&&!a.down;
   const pulse=impact?impact.power*(recoilCut?
      (.42+.71*smoothstep(phaseHit,0,.15))*Math.exp(-phaseHit*2.05)*Math.cos(phaseHit*5.48):
      (.31+Math.min(1,phaseHit*8))*Math.exp(-phaseHit*3.8)*Math.cos(phaseHit*5.4))*sat(4*(1-phaseHit)):0;
   const catchWeight=recoilCut?impact.power*smoothstep(phaseHit,.05,.32)*(1-smoothstep(phaseHit,.32,.96)):0;
   const back=impact?-impact.dir.dot(forward(a.yaw))*pulse:0;
   const lateral=impact?impact.dir.dot(right(a.yaw))*pulse:0;
   const torque=impact?impact.side*pulse*(recoilCut?1.42:1):0;
   const buckle=this.buckle=damp(this.buckle||0,a.broken>0?1:0,12,dt);
   const firedAgo=this.rocketMount?launcherAge(a):10;
   const braceGoal=raw?.kind==='bazooka'?smoothstep(u,.02,.77):1-smoothstep(firedAgo,.03,.34);
   const setShoulder=this.rocketMount?this.shoulder=damp(this.shoulder||0,braceGoal,33,dt):0;
   const shock=smoothstep(firedAgo,0,.058)*(1-smoothstep(firedAgo,.058,.304));
   const fixedGun=this.sf&&(raw?.kind==='calidus'||raw?.kind==='xiphias');
   const launching=this.sf&&a.wings>9.5&&!a.aim;
   const shot=shotMotion(this,a,dt,fixedGun||launching||showcase||attacking||support||setShoulder>.01||
      ['gravity','collapse','overdriveCut','unibeam','assemble'].includes(raw?.kind));
   const fire=showcase?.15:(a.aim>0||special?1:shot.hold);
   // The shot has already left the simulated muzzle. Don't spend its
   // first few frames firing through the floor at high refresh rates.
   const releasing=shot.age<.038;
   if(releasing)this.firing=Math.max(.94,this.firing||0);
   const recoil=shock*.126+(a.recoil||0)**2*[.095,.182,.071,.098,.065,0,.091,.07,.068][this.impulse?SF:this.id];
   const physics=!showcase&&!a.down&&a.motion;
   const landing=a.landing>0?(a.landPower||1)*Math.sin(PI*(1-a.landing/.205)**.59):0;
   const airborne=showcase?0:((a.airborne||a.alt>.08)?1:0);
   const boost=showcase?0:(a.dash>0||raw?.kind==='orbit'||attacking&&raw.catch&&u<contactPhase(raw)?1:a.sprinting?.76:0);
   const actual=physics&&!a.hitStop?Math.hypot(physics.velocity.x-physics.support.x,physics.velocity.z-physics.support.z):a.speed;
   const move=showcase?0:sat((actual||0)/units[this.id].speed);
   const pitch=showcase?0:clamp(a.pitch||0,-1.18,1.18);
   const roll=clamp(a.strafe||0,-1,1),fwd=clamp(a.forward||0,-1,1);
   const ease=(k,v,d=14)=>this[k]=damp(this[k]??0,v,d,dt);
   const air=ease('air',airborne,19),speed=ease('speed',move,32),dash=ease('burst',boost,boost?44:21),aim=ease('firing',fire,fire?62:23),block=ease('guard',a.guard?1:0,33),stagger=ease('stagger',hit,18);
   const fan=ease('deploy',Math.max(special?1:0,air*.46,dash*.92,aim*.28),24);
   for(const {side,hinge} of this.mounts)hinge.rotation.set((this.id===2?-.12:this.id===1?.127:.179)*fan,side*.058*fan,-side*(this.id===2?.197:.067)*fan);
   if(attacking)this.lastCut=raw;
   const h=attacking?raw:this.lastCut;
   // Unwind the shoulders during the tail without holstering between blows.
   const unwind=attacking?smoothstep(u,contactPhase(raw)+.31,1):0;
   // Finish the arc after input unlock. Yield instantly to a new action.
   const finishing=!attacking&&h&&!h.over&&swingProgress(h)>.68&&!raw&&!showcase&&
      !a.aim&&!a.down&&!a.dead&&!a.stun&&!a.guard&&!boost&&!a.tech;
   this.finishTime=attacking?0:finishing?(this.finishTime??1)+dt:1;
   const finish=finishing?1-smoothstep(this.finishTime,0,h.heavy?.35:.24):0;
   const swing=ease('swing',attacking?1-unwind*(raw.heavy?.38:.25):finish*(h?.heavy?.62:.75),attacking?50:finish?33:24);
   const dive=h?.style==='dive',flank=h?.style==='flank';
   const stab=this.id===1&&!dive&&!flank&&h?.style!=='lift'||h?.kind==='thrust'||h?.style==='stab'||h?.style==='counter',liftHit=h?.style==='lift';
   const high=dive||!flank&&this.id!==1&&(h?.heavy||h?.step===2&&!h?.target||this.pt&&h?.step===0),side=this.pt?(h?.heavy||h?.step===1?-1:1):(this.id===2||this.reactor||this.sf||this.impulse)&&h?.step%2===1?1:-1;
   const handed=h?.step%2?-1:1,wide=stab?.17:high?.31:liftHit?.45:1;
   const phase=attacking?u-contactPhase(raw):1;
   // Expose the wind-up, whip through contact and coast past the hit.
   const cut=smoothstep(phase,-.16,.16)*.84+smoothstep(phase,-.24,.36)*.16;
   const wind=swing*(1-smoothstep(phase,-.19,.02)),drive=swing*Math.sin(PI*cut);
   const settle=swing*smoothstep(phase,.17,.48);
   const arc=(cut*2-1)*handed*(flank?(h.side||1)*1.15:1);
   const crouch=ease('crouch',physics?landing*.46:landing,31);
   const idle=Math.sin(t*1.82)*.026;
   // Legs cycle with travel at low speed and transition into a braced power slide.
   const skate=ease('skate',smoothstep(move,.34,.90),26);
   const brake=ease('braking',Math.max(sat((a.brake||0)/.17),!attacking&&physics?physics.braking*.67:0),38);
   const bank=ease('bank',roll,31),surge=ease('surge',fwd,32);
   const inertia=ease('inertia',surge,9),drift=ease('drift',bank,9);
   const glide=skate*(1-air)*(1-dash)*(1-swing);
   const rush=dash*(1-swing*.67),turn=clamp(bank-drift,-.75,.75);
   const load=ease('load',sat((a.v?.y||0)/28),23);
   const sweepBack=(skate*.41+rush*.55+air*.28)*(1-block)*(1-swing);
   const bankScale=this.id===1?.76:this.id===2?1.09:1;
   const intoTurn=bankScale*(bank*(.21+.32*rush)+.34*turn);
   const leadLeg=bank*.64+.36*Math.cos(this.step*.45);
   // Loaded stance between inputs. Keep the torso pointed at the target as the hips turn.
   const ready=showcase?0:(1-air)*(1-speed)*(1-block)*(1-stagger)*(1-swing);
   const readyWeight=ready*[.78,.52,1,.51,.45,0,.48,.43,.69][this.impulse?SF:this.id];
   const follow=swing*smoothstep(phase,.01,.19)*(1-smoothstep(phase,.28,.58));
   const plant=(this.id===2?handed:1)*swing;
   const lunge=drive*(h?.heavy?.46:.29)+follow*.34;
   const pivot=(a.spin||0)/units[this.id].turn;
   this.step+=dt*speed*(glide>.48?6.9:19);
   const stride=this.step,groundMove=speed*(1-air)*(1-dash)*(1-skate*.91);
   const nu=this.nu,displayNu=nu&&showcase;
   const lean=.12*setShoulder+.57*reach+.14*braced+(nu?-.023:.075)+idle*.46+surge*(.30+rush*.28)+.29*(surge-inertia)+.21*glide*Math.abs(bank)+.13*load-stagger*.14-block*.08+
      .31*drive+.19*settle-.12*wind+.33*lunge+.136*readyWeight-.39*back+.53*buckle+.29*crouch-recoil;
   const yawGoal=displayNu?0:.127*groundMove*Math.sin(stride)+swing*arc*(this.motion?.54:1.06)*wide-(showcase?.21:.12)*(.75+aim)+.33*torque+recoil*(a.gunSide||-1);
   const twist=ease('twist',yawGoal-.45*bank*(1-swing)*(1-aim*.68)+.22*leadLeg*glide-.23*readyWeight+.16*pivot,attacking?72:33);
   const hip=this.hip,body=this.body;
   const stance=this.custom?0:[.356,.552,.624,.196,.075,0,.216,.18,.261][this.impulse?SF:this.id]*(1-air*.84)*(1-swing*.96);

   // Unload the damaged strut during its support phase, before solving feet.
   const sag=!attacking&&!a.down&&!showcase&&broken(a,LEGS)?groundMove*Math.max(0,a.partSide*Math.sin(stride)):0;
   hip.position.set(-.54*reach-.37*bank-.39*lateral-.081*sag*(a.partSide||1),this.baseH+idle-.065-stance-.13*groundMove-.085*Math.cos(stride*2)*groundMove-.126*sag
      -.145*setShoulder-1.12*reach-.126*braced-.67*crouch-.04*air-.43*dash-.25*block-.22*swing-.25*wind-.38*brake-.16*shock-.69*buckle-.31*catchWeight-.36*glide-.12*load-.28*readyWeight-.48*lunge,
      .36*drive-.28*wind-.45*back-recoil+.22*surge+.58*lunge);
   hip.rotation.set(.075*surge+.14*dash*surge-.135*back,twist*.33-.31*bank-.16*pivot,
      intoTurn*.45+lateral*.15+.063*pivot+.72*techRoll-.049*sag*(a.partSide||1),'YXZ');
   body.rotation.set(lean+stance*.297-pitch*.41*aim+.34*tech,twist*.67+.14*bank,intoTurn*.69+idle+swing*side*.145*arc+.36*lateral-(recoilCut?.24:.11)*torque+.12*handed*follow,'YXZ');
   this.head.rotation.set(-pitch*.67-lean*.59+idle*.5+(showcase?-.074:.003)-back*.22+buckle*.39,
      -twist*.9-.078*setShoulder+.19*bank+(displayNu?0:showcase?.255:0),-idle+lateral*.2-intoTurn*.55+.17*catchWeight*(impact?.side||0),'YXZ');
   const curves=this.studio||this.motion;
   curves?.sample(a,t,dt,showcase,{attacking,phase,impact,phaseHit,dash,block,swing,brake,aim});
   if(physics){
      const v=physics.tilt,gain=(1-.78*swing)*(1-.83*braced);
      const load=physics.compression;
      hip.position.y-=load;hip.rotation.x+=.27*gain*v.x;hip.rotation.z+=.36*gain*v.z;
      body.rotation.x+=.73*gain*v.x+.29*load;
      body.rotation.z+=.64*gain*v.z;
      // The pelvis follows the thrust vector before the shoulder line.
      const transfer=ease('weightShift',v.z,12)*gain;
      hip.position.x+=transfer*.86;
      hip.rotation.y+=transfer*.79;
      body.rotation.y+=gain*v.y-transfer*(.48+aim*.62);
      body.rotation.z-=transfer*.52*aim;
      this.head.rotation.x-=gain*v.x*.56;this.head.rotation.z-=gain*v.z*.53;
      this.head.rotation.y-=gain*v.y*.72
   }
   const folded=this.viewfinder?ease('folded',showcase||!raw&&!a.down&&!a.stun&&!a.loop&&!a.aim&&!a.guard&&!a.dash&&!a.airborne&&!(a.speed>1)?1:0,16):0;
   if(folded){this.head.rotation.x-=.13*folded;this.head.rotation.y-=.20*folded}
   // Put the acceleration into the hips first. The shoulders and the
   // off hand can counterbalance independently of the aiming wrist.
   const launch=showcase||support||a.down||swing>.01||attacking||raw?.over?0:rush*(1-block)*(1-.8*aim);
   const stop=showcase||a.down||attacking||support?0:brake*(1-swing);
   const coil=attacking&&!raw.over?wind*smoothstep(u,0,.10)*(1-smoothstep(phase,-.285,-.20)):0;
   // Leave the centre rail a plunging firing lane through the follow-through.
   const dorsal=a.rack?.cells?.[2];
   const overhead=dorsal?.phase==='wind'&&dorsal.aim&&'ABCDF'.includes(dorsal.id);
   if(!attacking||this.laneCut!==a.attackNum)this.clearLane=false;
   this.laneCut=a.attackNum;
   if(attacking&&overhead)this.clearLane=true;
   const cutFollow=this.clearLane?follow*smoothstep(phase,.205,.34):smoothstep(phase,.201,.32)*(1-.62*smoothstep(u,.76,1));
   const trail=attacking&&!raw.over?cutFollow:.38*finish;
   const hitDrive=showcase||a.down?0:catchWeight;
   if(dive){
      body.rotation.x+=.56*settle-.38*wind;
      hip.position.y-=.36*settle;this.head.rotation.x+=.29*wind
   }
   hip.position.y-=.47*coil+shot.sink+.34*launch+.39*stop+.34*trail+.31*hitDrive;
   hip.position.z-=.63*coil+.39*shot.pull+.21*shot.brace+.31*stop-.47*trail;
   hip.position.x+=.11*shot.turn-.16*bank*launch+.16*side*trail;
   hip.rotation.y+=.26*shot.turn-.27*bank*launch;
   body.rotation.x+=.32*surge*launch-.25*stop-.32*back-.12*hitDrive-shot.rock+.23*trail;
   body.rotation.y+=.74*shot.turn+.32*torque+.52*handed*trail;
   body.rotation.z+=.37*shot.turn+.27*lateral+.21*handed*trail;
   this.head.rotation.x+=.72*shot.rock-.21*surge*launch+.14*stop-.15*trail;
   this.head.rotation.y-=.88*shot.turn+.43*handed*trail;
   this.head.rotation.z-=.29*shot.turn;
   if(attacking&&raw.knife){
      // Step into the cut with the hips, turn the shoulder through it,
      // then load the other leg. The stab finishes with the deepest lunge.
      const push=1-smoothstep(Math.abs(phase),.025,.28);
      const pivot=(raw.step%2?-1:1)*(smoothstep(phase,-.23,.21)-.5);
      const stab=raw.step===3;
      hip.position.z+=push*(stab?1.26:.79);
      hip.position.y-=push*(stab?.63:.42);
      hip.position.x+=.61*pivot*push;
      body.rotation.y=lerp(body.rotation.y,(stab?.68:.44)+pivot*1.41,push);
      body.rotation.x+=push*(stab?.36:.19);
      body.rotation.z+=pivot*push*.74;
      this.head.rotation.y-=push*.47
   }
   if(a.bladeBind||a.beamBind){
      const lock=a.bladeBind||a.beamBind;
      const drive=a.bladeBind?lock.duration-a.hitStop:t-lock.start;
      const shove=Math.sin(Math.min(1,Math.max(0,drive)*10)*Math.PI);
      const strain=lock.heavy?.16:.089;
      hip.position.z-=.19*shove;
      hip.position.y-=strain*(1+.19*Math.sin(49*t));
      body.rotation.x+=strain-.21*shove+.026*Math.sin(t*61);
      body.rotation.z+=.035*Math.sin(t*47);
      this.head.rotation.x-=strain*.66
   }
   carry.mix(hip);carry.mix(body);carry.mix(this.head);
   this.motion?.seatHelmet();
   const planted=!showcase&&!this.custom&&!a.airborne&&!a.down&&!a.dash&&a.p&&a.v&&a.kick?
      (attacking?1:Math.max(shot.brace,swing,setShoulder,catchWeight,sat((physics?.compression||0)*7),a.landing>0?.87:0)):0;
   for(const limb of this.legs){
      const {s,leg,knee,ankle,contact}=limb;
      const ph=stride+(s<0?PI:0),sweep=Math.cos(ph),lift=Math.max(0,-Math.sin(ph));
      const dz=displayNu?.027:s*.64*braced+(s*((showcase?.327:.232)+stance*.97)+sweep*groundMove*fwd*1.26)*(1-swing*.4)+s*(plant*(.9+.69*lunge)+skate*.90+brake*.48+readyWeight*.58)+drive*.42-brake*.59-.32*glide*surge;
      const dx=displayNu?s*(this.motion?.926:1.232):s*((showcase?(this.impulse?.766:.45):.33)+stance*1.86)-bank*sweep*groundMove*.995+s*(.51*skate+.17*buckle+.31*brake+.19*readyWeight)+bank*.76;
      const h=hip.position.y+(this.pt?leg.position.y:0)-(nu?.667:.54)-lift*groundMove*.58-.39*wind*(s*plant>0?1:0);
      const thigh=-knee.position.y,shin=-ankle.position.y;
      const dist=clamp(Math.hypot(h,dz,dx),1.23,thigh+shin);
      const bend=Math.acos(clamp((dist*dist-thigh**2-shin**2)/(2*thigh*shin),-1,1));
      const fold=this.pt||this.impulse?Math.atan2(shin*Math.sin(bend),thigh+shin*Math.cos(bend)):bend*.514;
      const ax=-Math.atan2(dz,h)-fold-hip.rotation.x,az=Math.atan2(dx,h)-hip.rotation.z;
      // Tuck one knee and extend the trailing leg. Reverse the tuck when side-stepping.
      const tuck=sat(.5-.44*s+.42*s*bank);
      const hover=lerp(.38,-.81,tuck)+.22*stagger-.24*drive+.11*Math.sin(t*5+s*1.4)*air+
          surge*(.32+.25*rush)-load*.14;
      const raised=.32+1.03*tuck+.13*Math.sin(t*5+s)+load*.12;
      const free=sat(Math.max(air,dash*.9));
      const legX=lerp(ax,hover-.48*tech+s*.21*lateral+launch*(.32-.75*tuck)+s*.21*shot.brace,free);
      leg.rotation.set(legX,s*.071-twist*.22,lerp(az,s*.265+bank*.45,free),'ZXY');
      knee.rotation.set(lerp(bend,raised+.49*tech+.12*dash+.29*launch*tuck+s*.21*drive,free),0,0);
      ankle.rotation.set(lerp(-ax-bend-hip.rotation.x,-.254,free)+lift*.21*groundMove,s*(displayNu?.351:this.impulse&&showcase?.447:.076),-leg.rotation.z-hip.rotation.z,'YXZ');
      curves?.lower(s,leg,knee,ankle,showcase);
      carry.mix(leg);carry.mix(knee);carry.mix(ankle);
      plantFoot(this,a,limb,sat(planted),dt);
      if(contact){
         contact.visible=showcase;
         if(showcase){
            this.root.worldToLocal(ankle.getWorldPosition(contact.position));
            contact.position.y=.025;contact.position.z+=.177
         }
      }
   }
   // Clear the hip rails with both arms. The torso absorbs the chest pulse.
   const clearance=fixedGun?smoothstep(raw.t,0,.16)*(1-smoothstep(raw.t,raw.len-.18,raw.len)):0;
   if(fixedGun)body.rotation.x+=clearance*(.075-(raw.kind==='calidus'?.108:.065)*(a.mountKick||0));
   for(const {s,arm,elbow,wrist,mount,gunRoot,blade,pauldron} of this.arms){
      const use=!!gunRoot,trigger=use?aim:0,recoil=(a.recoil||0)*(!this.sf&&this.id!==2||a.gunSide===s?1:0);
      const natural=(use?.117:.097)+idle*(s+1.2)+s*Math.cos(stride)*groundMove*.49;
      let ax=lerp(natural+.49*sweepBack+s*.29*bank-.29*glide*(s<0?1:0)+readyWeight*(s<0?-.32:.22),-1.033-pitch*.49-lean*.67,trigger)+recoil*.17;
      let az=s*(.148+.053*speed+(showcase?.071:0)+rush*.31+glide*.14)*(1-trigger*.72);
      let ay=-twist*.76-.29*bank*(1-trigger);
      let ex=lerp(-.446-(showcase?.142:0)-groundMove*.37-sweepBack*(s<0?.49:.19)-readyWeight*(s<0?.36:.21),-.55,trigger)-recoil*.269;
      if(clearance){
         ax+=.14*clearance;az+=s*.28*clearance;ex+=.13*clearance
      }
      if(use&&setShoulder){
         ax+=.13*setShoulder;az+=s*.11*setShoulder;ex-=.08*setShoulder
      }
      if(this.pt&&raw?.kind==='collapse'){ax=-.89;az=s*.06;ay=-.32*s;ex=-.85}
      if(this.impulse&&showcase){az=s*.302;ex=-.34}
      if(displayNu){ax=.249;az=s*(s<0?.237:.204);ay=s<0?-.231:0;ex=s<0?-1.147:-.312}
      if(!use){ax-=block*1.02;az+=s*block*.236;ex-=block*.96;ay-=block*.84}
      else{ax+=block*.26;az+=s*block*.5;ex-=block*.71}
      ax+=stagger*.12+.47*back-.47*buckle+.15*crouch;
      az+=s*(tech*.42+stagger*.28+.36*pulse+.16*brake)+lateral*.28;
      ex+=.26*pulse-.18*buckle;
      if(attacking||swing>.01){
        const useBlade=s===side;
        const actArm=liftHit?-.51-cut*1.29:stab?-.61-cut*.879:high?-2.68+cut*2.16:-1.32-arc*.36-.15*drive;
        ax=lerp(ax,useBlade?actArm:.72-arc*.47+.33*drive,swing);
        ay=lerp(ay,useBlade?arc*(this.motion?.53:1.12)*wide-side*.13:-arc*.244,swing);
        az=lerp(az,useBlade?(high?s*.277:s*(.64-.41*cut)):.72*s,swing);
        ex=lerp(ex,useBlade?(-.92+.74*cut+.29*drive):-.92,swing);
      }
      if(support){
         ax=lerp(ax,s<0?-.56:.238,seat);
         ex=lerp(ex,s<0?-.36:-.887,seat);
         az+=s*(.24*braced+.63*reach);ay+=s*.18*braced
      }
      const palmAim=this.reactor&&!showcase&&!attacking&&!a.guard&&!raw&&a.gunSide===s?aim:0;
      if(this.reactor){
         ax=lerp(ax,-1.36-pitch*.57-lean*.65,palmAim);ex=lerp(ex,-.22,palmAim);ay=lerp(ay,-twist,palmAim);
         if(showcase){ax=.07;ex=-.21;az=s*.138;ay=s*.08}
         if(raw?.kind==='unibeam'||raw?.kind==='assemble'){az=s*(raw.kind==='assemble'?.69:.39);ax=.15;ex=-.31}
         if(attacking&&s===side){ax=-.49-1.01*drive;ex=-1.35+1.27*drive}
      }
      const active=s===shot.side;
      if(active){
         ax+=.36*shot.pull;
         ex-=.53*shot.pull;
         az+=s*.22*shot.pull;
         ay-=.81*shot.turn
      }else{
         ax+=.48*shot.brace;az+=s*.55*shot.brace;ex-=.37*shot.brace;
         ay-=.36*shot.turn
      }
      ax+=.51*launch+.29*back;
      az+=s*(.35*launch+.37*stop+.34*hitDrive);
      if(this.id!==2&&attacking&&s!==side&&!raw.over){
         ax+=.56*wind-.46*follow;az+=s*(.42*wind+.38*drive);
         ex-=.32*wind
      }
      if(broken(a,s>0?SHIELD:WEAPON)&&!support&&!attacking&&!this.custom){
         const droop=(1-swing)*(1-block)*(1-aim)*(1-stagger*.75);
         ax=lerp(ax,.22+.08*Math.sin(t*3.43+s),droop*.89);
         az=lerp(az,s*.08,droop*.84);ex=lerp(ex,-.13,droop*.87)
      }
      if(pauldron)pauldron.rotation.set(ax*.214,ay*.33,az*.32-s*.092,'YXZ');
      const smoothArm=1-Math.exp(-dt*(attacking?69:39));
      const smoothing=dt>.2?1:releasing&&active?Math.max(.77,smoothArm):smoothArm;
      q1.setFromEuler(e1.set(ax,ay,az,'YXZ'));
      q2.setFromEuler(e1.set(ex,0,0,'XYZ'));
      if(curves){
         curves.arm(arm,q1);curves.arm(elbow,q2);
         curves.arm(pauldron,pauldron.quaternion)
      }
      carry.mix(arm,q1);carry.mix(elbow,q2);carry.mix(pauldron);
      arm.quaternion.slerp(q1,smoothing);
      elbow.quaternion.slerp(q2,smoothing);wrist.rotation.set(0,0,0);
      if(!showcase&&!raw&&!a.down&&!a.guard&&!a.stun&&!a.tech&&setShoulder<.01&&
         (palmAim||use&&(!this.pt||s<0))){
         const weight=(palmAim||aim)*(1-swing)*(1-block);
         braceArm(hip,body,arm,elbow,wrist,s,pitch+(active?shot.rise*.43:0),active?shot.pull:0,weight)
      }
      if(folded>.002)foldArms(arm,elbow,s,folded);
      if(this.reactor){
         wrist.rotation.y=-s*.96*(1-palmAim);
         if(attacking&&s===side)aimLimb(this.root,arm,wrist,1-smoothstep(Math.abs(phase),.026,.193));
         if(palmAim>0){
            q1.copy(hip.quaternion).multiply(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
            wrist.quaternion.slerp(q1.multiply(q2.setFromEuler(e1.set(-pitch-shot.rise,0,0))),palmAim);
         }
      }
      if(nu&&s>0){
         const inv=q1.copy(hip.quaternion).multiply(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
         const rot=q2.setFromEuler(e1.set(.025+.24*speed-.37*braced,1.369-1.21*block+.168*braced,.144-.14*block+.291*braced,'ZXY'));
         this.buckler.quaternion.copy(inv.multiply(rot))
      }
      // Align emitters in world space with the simulated aim vector.
      if(use){
        gunRoot.visible=!support&&!(attacking||swing>.32);
        blade.visible=!support&&!gunRoot.visible&&(s===side||this.id===2||this.sf||this.impulse);

        q1.copy(hip.quaternion).multiply(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert();
        if(blade.visible){
          // The keyed shoulders already supply part of the cut. Keep the
          // hand in front of the fin racks even during the backswing.
          const theta=arc*(high?.52:this.motion?1.49:1.98)*wide;
          const towards=V(Math.sin(theta),liftHit?-1.12+2.38*cut:stab?.04:high?1.27-2.45*cut:.02-arc*.53,Math.cos(theta)).normalize();
          if(s!==side)towards.set(s*.52,-.48+follow*.37,-.79).normalize();
          // Steer the blade through the actual contact point, even on a rising target.
          const align=attacking&&s===side&&raw.target&&(raw.aimVector||facing(a,raw.target)<1)?1-smoothstep(Math.abs(phase),.028,.161):0;
          if(align){
             const goal=raw.aimVector?a.p.clone().add(raw.aimVector):raw.target.p.clone().add(V(0,4.28,0));
             this.root.worldToLocal(goal);
             const grip=this.root.worldToLocal(mount.getWorldPosition(V()));
             towards.lerp(goal.sub(grip).normalize(),align).normalize()
          }
          q3.copy(q1).multiply(q2.setFromUnitVectors(UP,towards));
          carry.mix(blade,q3);
          blade.quaternion.slerp(q3,Math.max(align,smoothing));
        }
        q2.setFromEuler(e1.set(-pitch-recoil*.047-(active?shot.rise:0),0,0,'YXZ'));
        q1.multiply(q2);
        q3.setFromEuler(e1.set(PI*.5-(showcase?.38:.117)+idle,s*.123,-s*.046,'YXZ'));
        if(nu)q3.copy(q1).multiply(q2.setFromEuler(e1.set(showcase?.674:.752,showcase?-.443:-.107,.015,'YXZ')));
        if(this.id===1&&!this.custom){
           // The long siege muzzle needs clearance even at the lowest point of the stance.
           q3.copy(q1).multiply(q2.setFromEuler(e1.set((showcase?.709:.586)+pitch,-.189,.043,'YXZ')))
        }
        gunRoot.quaternion.copy(q3).slerp(q1,trigger);
      }
   }
   for(const gun of this.guns){
     const amount=(a.gunSide===gun.s||special)?(a.recoil||0):0;
     const heat=gun.s===shot.side?shot.brace*(1-smoothstep(shot.age,.10,.36)):0;
     gun.flash.material.opacity=special?.64+Math.sin(t*44)*.29:sat(amount*1.65-.4+.86*heat);gun.flash.scale.setScalar(1.24+2.25*amount+.84*heat);
   }
   if(this.arcHalo){
      const charge=raw?.kind==='unibeam'?sat(raw.t/.45):0;
      this.arcHalo.scale.setScalar(.46+charge*2.7);this.arcHalo.material.opacity=.15+charge*.70;
   }
   poseRecovery(this,a);
   const thrust=physics?.thrust,output=thrust?sat(thrust.length()/430):0;
   const reverse=thrust?sat(-thrust.dot(forward(a.yaw))/300):0;
   const demand=a.down?this.jetPulse:tech>0 ? .72+tech : a.retreat&&a.forward<-.1?.17:(a.overdrive?.61:0)+dash*(1.09+.48*sat((a.dash||0)/units[this.id].dashTime))+air*.30+speed*.16+skate*.39+(a.rising?.37:0)+wind*.22;
   const jetStrength=Math.max(demand,output*.89)*(1-.89*reverse);
   const axis=output?V(-thrust.dot(right(a.yaw)),-thrust.y,Math.min(-108,-thrust.dot(forward(a.yaw)))).normalize():null;
   for(const {jet,thrust,exhaust,halo,s,phase} of this.nozzles){
     jet.rotation.x=-.28-air*.329+dash*.29;
     // Gimbal the plumes opposite the travel vector rather than following a twisting torso.
     const jetAxis=V(bank*.94+s*.12,-.42-load*.85+dash*.24,-1-.59*surge).normalize();
     q1.copy(hip.quaternion).multiply(body.quaternion).multiply(jet.quaternion).invert();
     if(axis)jetAxis.lerp(axis,.8*output).normalize();
     if(tech)jetAxis.set(-a.ddir.dot(right(a.yaw)),-.64,-a.ddir.dot(forward(a.yaw))).normalize();
     jetAxis.applyQuaternion(q1);
     thrust.quaternion.setFromUnitVectors(V(0,0,-1),jetAxis);
     phase.value=t*39.3+s;exhaust.visible=jetStrength>.04;
     exhaust.scale.set(.736+jetStrength*.39,jetStrength*(.99+.145*Math.sin(t*67+s))+.069,.736+jetStrength*.39);
     halo.material.opacity=.18+.31*jetStrength;halo.scale.setScalar(.86+1.35*jetStrength);
     if(s<0&&broken(a,DRIVE)){
        const thrustLoss=.11+.56*(.5+.5*Math.sin(37*t))**4;
        exhaust.scale.y*=thrustLoss;halo.material.opacity*=thrustLoss
     }
     if(this.reactor){
        jet.rotation.set(-PI/2+.28*dash,0,0);thrust.quaternion.identity();halo.visible=exhaust.visible;
        exhaust.scale.multiplyScalar(.65);halo.scale.multiplyScalar(.54)
     }
   }
   this.mat.userData.flash.value=(a.flash||0)**2*(impact?.cut?.275:.50);
   if(this.launcher)poseSupport(this,a);
   if(this.satellites)poseArray(this,a,t,dt);
   if(this.rocketMount)poseBazooka(this,a);
   if(this.impulse)poseImpulse(this,a,dt);
   if(this.sf)freedom.pose(this,a,t,dt);
   if(this.pt)pt.pose(this,a,t,dt);
   if(this.custom)this.custom.animate(this,a,t,dt);
   settleRecovery(this,a);
 }
 destroy(){
   this.root.traverse(o=>{
      if(o.userData.shared)return;
      if(o.geometry&&!o.isSprite&&!o.geometry.userData.shared)o.geometry.dispose();
      if(o.material&&o.material!==this.mat&&!o.material.userData?.shared)o.material.dispose();
   });
   if(this.sf)freedom.dispose(this);
   this.studio?.dispose();this.motion?.dispose();this.custom?.unmount(this);this.mat.dispose();this.root.removeFromParent()
 }
}
