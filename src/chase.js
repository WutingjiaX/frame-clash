import {CombatCamera} from './combatCamera.js';
import {ChaseImpact,advanceSpring} from './chaseImpact.js';
import {chronicleCamera} from './chronicle/cameras.js';
import {launcherAge} from './shoulderLauncher.js';
import {groundedPose} from './knockdown.js';
import {landAt,mountAt,fireAt,releaseAt,supportLen,gunPose} from './support.js';
import {T,V,clamp,lerp,sat,damp,angleLerp,wrap,PI,smoothstep} from './common.js';
import {centerOf,forward,right,boxHit} from './simulation/rules.js';
export class Chase{
 constructor(camera,settings){
    this.cam=camera;this.config=settings;this.yaw=0;this.y=0;this.impact=new ChaseImpact();this.motion=new CombatCamera();this.zKick=0;this.turn=0;
    this.pitch=0;this.closest=0;this.init=false;this.offset=0;this.range=1;this.follow=null;this.lastVictim=null;this.endTime=0;this.time=0;
    this.punch=V();this.vel=V();this.cam.clearViewOffset()
 }
 resetMotion(){
   this.impact.reset();this.motion.reset();
   this.vel.setScalar(0);this.punch.setScalar(0);this.bank=this.zKick=0
 }
 event(e,pov){
   if(e.type==='kill')this.lastVictim=e.b;
   if(e.type==='coreLost')this.lastVictim={p:e.pos.clone().setY(0)};
   if(e.type==='transfer')this.resetMotion();
   if(this.config.shake && this.config.combatMotion!==0)this.motion.event(e,this.follow,this.angle);
   if(!this.config.shake)return;
   const player=e.a?.isPlayer||!!pov&&pov===e.a,enemy=e.b?.isPlayer||!!pov&&pov===e.b;
   if(!player&&!enemy)return;
   if(e.type==='respawn'&&player)this.resetMotion();
   if((e.type==='damage'&&enemy)||(e.type==='storyHit'&&player)){
      this.impact.hit(e,this.angle??this.yaw);
      return
   }
   const hit=(x,y,z)=>{
      this.vel.x=clamp(this.vel.x+x,-21,21);
      this.vel.y=clamp(this.vel.y+y,-22,22);
      this.vel.z=clamp(this.vel.z+z,-37,37)
   };
   if(e.type==='damage'||e.type==='navalHit'&&e.sweep){
      const p=e.power*.76;
      if(e.sweep&&!e.guard){
         const arc=e.finish?-1:e.style==='lift'?1:-e.sweep*.63;
         hit(p*e.sweep*12,p*11*arc,p*(e.finish?30:21))
      }else hit(p*(e.sweep||0)*8,p*7,p*(e.heavy?27:12))
   }
   if(e.type==='blast'&&e.kind==='stamp')hit(0,-19,29);
   if(e.type==='kill')hit(6,15,-30);
   if(e.type==='parry'||e.type==='clash')hit(0,10,e.heavy?-31:-23);
   if(e.type==='beamClash'&&!e.instant)hit(0,-5,-12);
   if(e.type==='unbind'||e.type==='beamBreak')hit(enemy?-4:4,-7,e.winner?24:14);
   if(!player)return;
   if(e.type==='dash'||e.type==='rush'){this.zKick=1.14;hit(-e.a.strafe*6,-4,-18)}
   if(e.type==='shoot'){
      // Unlisted chassis must not inject NaN into the persistent camera spring.
      const k=e.magnum ? (e.final ? 2.8 : 2.05) : e.a.st?.sf ? .76 : ([1,1.64,.57,.92,.69,.48,.81,.66][e.a.id]??1);
      hit((e.a.gunSide??0)*1.7*k,4*k,-9*k)
   }
   if(e.type==='evade'){this.zKick=1.32;hit(-e.a.ddir.dot(right(this.yaw))*8,3,-18)}
   if(e.type==='shoot'&&e.charged)hit(0,6,-13);
   if(e.type==='landing')hit(0,-16*e.a.landPower,-5);
   if(e.type==='slam')hit(2*e.dir.dot(right(this.yaw)),-20,-11);
   if(e.type==='wake'&&e.move!=='stand')hit(0,5,-9);
   if(e.type==='intercept')hit(e.dir.x*3,1,-3);
   if(e.type==='unfold')hit(0,4,-9);
   if(e.type==='salute'&&e.final)hit(0,4,-11);
   if(e.type==='auxShot'&&e.heavy){hit(5,13,-27);this.zKick=.83}
   if(e.type==='supplyImpact')hit(1,-21,-18);
   if(e.type==='nova'||e.type==='surge'){hit(-3,12,-32);this.zKick=1.22}
   if(e.type==='beamStart')hit(0,9,-29);

 }
 overview(sim,dt){
   // Fit every survivor to the visible area above the scoreboard.
   const cam=this.cam,points=sim.actors.filter(a=>!a.dead).map(a=>centerOf(a));
   if(sim.raid)points.push(...sim.parts.map(b=>centerOf(b)));
   if(!points.length)return;
   const box=new T.Box3().setFromPoints(points),goal=box.getCenter(V());
   const eye=V(0,.82,.572).normalize(),up=V(0,eye.z,-eye.y);
   if(this.init||!this.focus)this.focus=goal;
   else this.focus.lerp(goal,1-Math.exp(-7*dt));
   cam.fov=46;
   const tan=Math.tan(cam.fov*PI/360);
   let range=47;
   for(const p of points){
      const d=p.sub(this.focus);
      range=Math.max(range,d.dot(eye)+Math.max((Math.abs(d.x)+6)/(.87*cam.aspect),(Math.abs(d.dot(up))+7)/.62)/tan)
   }
   this.distance=this.init||!this.distance?range:Math.max(range,damp(this.distance,range,4,dt));
   cam.position.copy(this.focus).addScaledVector(eye,this.distance);
   cam.lookAt(this.focus);cam.updateProjectionMatrix();cam.updateMatrixWorld();
   this.init=false;this.hide=[]
 }
 update(sim,land,dt){
   if(!this.config.shake||sim.wide||sim.result||(this.follow&&this.follow!==sim.player))this.impact.reset();
   if(sim.wide&&!sim.result){this.motion.reset();return this.overview(sim,dt)}
   const cam=this.cam,a=sim.player,b=a.target;
   const scout=sim.stage==='trace'?sim.odessa?.scout:sim.story?.aim;
   const contact=b?.p||scout;
   const d=contact?Math.hypot(a.p.x-contact.x,a.p.z-contact.z):49,dy=contact?contact.y-a.p.y:0;
   const p=centerOf(a,4.08);
   const end=!sim.mission&&sim.result&&this.lastVictim&&!sim.result.timeout;
   const reset=!this.init||this.follow!==a;
   if(reset||sim.result)this.motion.reset();
   this.time+=dt;
   if(end){
      this.endTime+=dt;
      const victim=this.lastVictim,goal=centerOf(victim),dir=goal.clone().sub(p).normalize();
      if(this.endTime<1.43){
         const desiredPos=goal.clone().addScaledVector(forward(this.yaw+.35*this.endTime),-20);
         desiredPos.y+=4;
         cam.position.lerp(desiredPos,1-Math.exp(-dt*2.28));
         cam.lookAt(goal);cam.fov=damp(cam.fov,42,7,dt);cam.updateProjectionMatrix();cam.updateMatrixWorld();
         return
      }
   }
   // Lead the curved flank with the camera only. Never rotate the units with it.
   const arc=a.act?.kind==='orbit'?a.act:null;
   let theta=sim.entry?.solo?a.yaw:contact&&d>.42?Math.atan2(contact.x-a.p.x,contact.z-a.p.z):this.yaw;
   if(arc&&b){
      const u=sat((arc.t+.093)/arc.len),t=u*u*(3-2*u);
      const future=arc.start.clone().multiplyScalar((1-t)**2).addScaledVector(arc.via,2*t*(1-t)).addScaledVector(arc.end,t*t);
      theta+=clamp(wrap(Math.atan2(b.p.x-future.x,b.p.z-future.z)-theta),-.88,.88)
   }
   const angle=wrap(theta-this.yaw),switching=!!(this.tracking&&this.tracking!==b);
   if(switching){this.transition=.354;this.motion.reset()}
   this.tracking=b;this.transition=Math.max(0,(this.transition||0)-dt);
   const close=1-smoothstep(d,5,29);
   // Follow translation directly, with independent springs for azimuth, vertical aim and zoom.
   const yawRate=a.crossCam?15.8:this.transition?11.6:arc?10.3:6.91;
   this.yaw=reset?theta:this.yaw+clamp(angle*(1-Math.exp(-dt*(d<18?20:16))),-dt*yawRate,dt*yawRate);
   const dz=clamp(Math.atan2(dy,Math.max(8,d)),-1.18,1.21);
   this.pitch=reset?dz:damp(this.pitch,dz,12,dt);
   this.closest=reset?close:damp(this.closest,close,11,dt);
   const U=this.closest;
   const fast=sat(a.speed/76);
   // Brief pull-back at ignition, stable framing once the unit reaches cruise.
   const accel=sat((a.speed-a.st.speed*.9)/55);
   this.boost=damp(this.boost||0,accel,accel>this.boost?29:9,dt);
   this.range=reset?this.config.zoom:damp(this.range,this.config.zoom,9,dt);
   const narrow=1-smoothstep(cam.aspect,.48,1);
   const motion=this.motion;
   motion.update(sim,dt,this.angle??this.yaw,d,dy,narrow,this.config);
   const tall=a.nodes||a.st.pt30;
   const view=this.range*(tall?1.14:1)*(1+(tall?.354:.21)*narrow);
   const above=clamp(p.y-1.45,0,90);
   const extra=clamp((dy-above)*1.045-.735*d-4,0,69)*.89;
   const zoomWant=Math.max(extra,0);
   this.lift=reset?zoomWant:damp(this.lift??0,zoomWant,9,dt);
   const drop=a.act?.form==='cleave'?a.act.t/a.act.len:0;
   const hoist=smoothstep(drop,.04,.34)*(1-smoothstep(drop,.63,.95));
   // Keep both ends of the joined blade in the chase shot without
   // pumping the camera between consecutive cuts.
   const joined=a.st.sword&&a.awake&&!a.down&&!a.dead?1-smoothstep(d,15,36):0;
   this.poleView=reset?joined:damp(this.poleView??0,joined,9,dt);
   const back=(19.8-17.59*U+fast*.9+this.poleView*4.5+5.4*motion.pull)*view;
   const extraRoom=a.rack&&!sim.watching?2.75*(1-U)*(1-narrow):0;
   const side=(6.664+extraRoom+10.65*U+hoist*6.4)*view*(1-.25*narrow);
   const height=(4.688+2.96*U-2.85*motion.flank+.74*motion.pull-(1-U)*(.49*fast+.54*this.boost))*view;
   const reach=Math.hypot(back,side);
   const ratio=(1+this.lift/reach)*Math.max(.664,Math.cos(this.pitch*.865));
   const sensor=clamp(height*Math.cos(this.pitch)-reach*Math.sin(this.pitch*.91),-above,36);
   const f=forward(this.yaw),r=right(this.yaw);
   // Track the transfer over the shoulder, then bring the target back
   // beside the bore before release. Use the normal chase near walls.
   const mainGun=a.act?.kind==='collapse',pair=a.act?.kind==='gravity';
   const clock=a.act?.t||0;
   const reveal=mainGun?smoothstep(clock,.07,.64)*(1-smoothstep(clock,.77,1.22)):0;
   const flank=mainGun?smoothstep(clock,.09,.68)*(1-smoothstep(clock,1.51,2.11)):
      pair?smoothstep(clock,0,.41)*(1-smoothstep(clock,1.12,1.58)):0;
   const wide=(1-narrow)*(1-U)*(1-smoothstep(Math.abs(this.pitch),.28,.67));
   // Bring the collision past the nearer wing without turning the chassis,
   // stealing focus from a third pilot or overriding a cockpit / wide view.
   const opposed=a.beamBind&&a.beamBind.foe===b?1:0;
   this.contest=reset?opposed:damp(this.contest??0,opposed,opposed?17:10,dt);
   const sweep=(flank*.57+reveal*1.09+this.contest*(.69-.49*flank))*wide;
   const wantedOrbit=this.yaw+Math.atan2(side,back)+sweep+.31*motion.flank;
   if(reset)this.orbit=wantedOrbit;
   else{
      const change=wrap(wantedOrbit-this.orbit),velocity=this.transition?11.6:arc?10.35:6.91;
      this.orbit+=clamp(change*(1-Math.exp(-dt*100)),-dt*velocity,dt*velocity)
   }
   const targetCam=p.clone().addScaledVector(forward(this.orbit),-reach*ratio*(1-.28*reveal*wide));
   targetCam.y=Math.max(1.2,p.y+sensor-4.12*hoist-2.95*reveal*wide);
   if(!reset&&dt>0){
      const nextY=damp(cam.position.y,targetCam.y,20,dt);
      targetCam.y=clamp(nextY,Math.max(1.25,targetCam.y-2.25),targetCam.y+2.25)
   }
   cam.position.copy(targetCam);
   const target=b?centerOf(b,4.12-1.74*groundedPose(b)):scout||p.clone().addScaledVector(f,47);
   const ad=p.clone().sub(cam.position),bd=target.clone().sub(cam.position);
   const az=Math.hypot(ad.x,ad.z),bz=Math.hypot(bd.x,bd.z);
   // A fallen frame extends towards the camera. Reserve room below the
   // standing footprint so the HUD does not swallow it against a high target.
   const prone=groundedPose(a);
   const a0=Math.atan2(ad.y-4.04-2.2*prone,az),a1=Math.atan2(ad.y+(hoist>0?3.81+hoist*8.8:a.st.pt30?6.83:a.rack?5.92:3.81),az),b0=Math.atan2(bd.y-4.05,bz),b1=Math.atan2(bd.y+3.91,bz);
   const minAng=Math.min(a0,b0),maxAng=Math.max(a1,b1);
   // Sword Impulse lands with its long legs toward the lower HUD. Widen
   // the lens and bias aim toward the pilot only during that pose.
   const swordFall=a.st.sword?prone:0;
   const baseFov=43.56+8*swordFall+fast*4.5+(this.config.shake?this.zKick*3.7+this.boost*3.9:0)+Math.max(0,1.37-cam.aspect)*17.6;
   const minFov=Math.min(74,(maxAng-minAng)*180/PI*1.147);
   const spread=Math.abs(wrap(Math.atan2(ad.x,ad.z)-Math.atan2(bd.x,bd.z)));
   const horizontalFov=2*Math.atan(Math.tan(Math.min(.95,spread*.615))/cam.aspect)*180/PI;
   const goalFov=Math.max(baseFov+3.2*motion.pull-motion.zoom,minFov,Math.min(63+15*narrow,horizontalFov));
   cam.fov=reset?goalFov:Math.max(minFov*.973,damp(cam.fov,goalFov,motion.zoom>0?32:this.boost>.38?19:11,dt));
   const halfFov=cam.fov*PI/360;
   const minPitch=maxAng-halfFov*.797,maxPitch=minAng+halfFov*.856;
   const bPitch=Math.atan2(bd.y,bz);
   const wantedPitch=lerp(bPitch-.106,(maxAng+minAng)*.5-.032,.64*U)-.105*narrow-.065*swordFall;
   let phi=minPitch<maxPitch?clamp(wantedPitch,minPitch,maxPitch):(minPitch+maxPitch)*.5;
   this.vertical=reset?phi:this.vertical+clamp(phi-this.vertical,-dt*4.56,dt*4.56);
   phi=this.vertical;
   let turn=angleLerp(Math.atan2(ad.x,ad.z),Math.atan2(bd.x,bd.z),(lerp(.894-U*.352,.54,narrow)-.12*swordFall)*(1-.73*reveal*wide-.21*flank*wide-.31*this.contest*wide*(1-.66*flank)));
   const arcLimit=Math.atan(Math.tan(halfFov)*cam.aspect)*.782;
   const delta=wrap(turn-Math.atan2(ad.x,ad.z));
   turn=Math.atan2(ad.x,ad.z)+clamp(delta,-arcLimit,arcLimit);
   if(!reset){
      const rate=a.crossCam?16.4:this.transition?12.17:arc?11.4:8.2;
      turn=this.angle+clamp(wrap(turn-this.angle),-dt*rate,dt*rate)
   }
   this.angle=turn;
   const look=cam.position.clone().addScaledVector(forward(turn),Math.cos(phi)*20);
   look.y+=Math.sin(phi)*20;
   if(sim.cd>0&&!sim.odessa&&!sim.story){
      const u=smoothstep(sim.cd,.13,2.25);
      cam.position.addScaledVector(r,u*9.51).addScaledVector(f,u*6.7);
      cam.position.y-=u*5.3;look.lerp(p,u*.91)
   }
   if(hoist>0&&d<22){
      // Leave headroom above the lead edge, then follow it to deck level.
      const weight=hoist*(1-smoothstep(Math.abs(this.pitch),.26,.72))*(1-smoothstep(d,12,22));
      const aim=p.clone().lerp(target,.36);aim.y+=3.32;
      const dolly=aim.clone().addScaledVector(r,(27+12*narrow)*Math.max(1,view)).addScaledVector(f,-6);
      dolly.y-=1.39;
      cam.position.lerp(dolly,weight);look.lerp(aim,weight)
   }
   if(a.act?.dragon===4){
      const h=a.act,t=h.t,cut=smoothstep(t,0,.36)*(1-smoothstep(t,2.02,h.len));
      const pan=smoothstep(t,1.22,1.77),lift=smoothstep(t,.08,1.09)*(1-smoothstep(t,1.53,1.83));
      const side=right(a.yaw),face=forward(a.yaw);
      const eye=p.clone().addScaledVector(side,(25+12*lift+4*pan)*Math.max(view,1)).addScaledVector(face,21+11*lift-32*pan);
      eye.y+=4+5*pan;
      const focus=p.clone().lerp(h.lock,pan*Math.min(.54,11/Math.max(1,p.distanceTo(h.lock))));
      focus.y+=9.4*lift;
      focus.addScaledVector(face,-6*lift);
      cam.position.lerp(eye,cut);look.lerp(focus,cut)
   }
   if(a.act?.support){
      const t=a.act.t;
      // Hold the pilot on the near side of the barrel while it settles, then track the muzzle.
      const cut=smoothstep(t,0,.30)*(1-smoothstep(t,releaseAt,supportLen));
      const high=1-smoothstep(t,.28,landAt);
      const pan=smoothstep(t,mountAt+.18,fireAt+.094);
      const aim=p.clone().addScaledVector(f,5.32+1.03*narrow);
      aim.y+=.72*(1-narrow)-high*2.44;
      const shoulder=narrow>.48?1:-1;
      const boom=p.clone().addScaledVector(r,shoulder*(9.8+21.9*narrow+high*10)*view).addScaledVector(f,23.4-10.62*narrow-high*13);
      boom.y+=5-2.3*narrow-high*3.2;
      const fireCam=p.clone().addScaledVector(r,shoulder*16*view).addScaledVector(f,-14*view);
      fireCam.y+=6.2;
      // At steep angles and in portrait mode hand framing back to the regular chase camera.
      const wide=(1-narrow)*(1-smoothstep(Math.abs(this.pitch),.27,.6));
      const focus=p.clone().sub(fireCam).normalize().lerp(target.clone().sub(fireCam).normalize(),.56).normalize().multiplyScalar(26).add(fireCam);
      // Interpolate once. Preserve distance while the long barrel swings across narrow screens.
      const reach=Math.max(0,(27/Math.max(.34,cam.aspect))-(boom.distanceTo(aim)));
      boom.addScaledVector(r,reach*narrow);
      const rest=1-cut,sideWeight=cut*(1-pan),fireWeight=cut*pan*wide;
      const chaseWeight=rest+cut*pan*(1-wide);
      cam.position.multiplyScalar(chaseWeight).addScaledVector(boom,sideWeight).addScaledVector(fireCam,fireWeight);
      look.multiplyScalar(chaseWeight).addScaledVector(aim,sideWeight).addScaledVector(focus,fireWeight);
      // Bow the dolly path outwards so the orbit never cuts across the gun.
      cam.position.addScaledVector(r,shoulder*(9.1*4*sideWeight*fireWeight+12*4*sideWeight*chaseWeight)*(1-narrow));
      const clearance=4*narrow*sideWeight*chaseWeight;
      cam.position.addScaledVector(r,8*clearance);
      if(narrow>0&&t<fireAt){
         const {muzzle}=gunPose(a);
         const at=q=>Math.atan2(q.x-cam.position.x,q.z-cam.position.z);
         const limit=Math.atan(Math.tan(halfFov)*cam.aspect*.84);
         const angle=at(look),error=wrap(at(muzzle)-angle);
         const correction=error-clamp(error,-limit,limit);
         look.sub(cam.position).applyAxisAngle(V(0,1,0),correction*cut*smoothstep(narrow,0,.3)*smoothstep(t,.15,.4)).add(cam.position)
      }
   }
   if(this.config.shake&&a.rocketTime>0&&!a.act?.support){
      // A short shoulder shift separates the flame trail from the target silhouette.
      const age=launcherAge(a);
      const drift=-4.4*smoothstep(age,0,.19)*(1-smoothstep(age,.23,.69))*(1-U)*(1-narrow);
      cam.position.addScaledVector(r,-drift);
      look.addScaledVector(r,-drift*.69)
   }
   this.zKick*=Math.exp(-dt*8.2);
   const k=this.punch;
   advanceSpring(k,this.vel,dt,15,26);
   if(sim.armada&&!a.act?.support){
      if(a.deck>=0&&b?.port){
         // Keep the lens outboard while the boots and reactor travel with the ship.
         const u=sim.fleet.ships[a.deck],f=u.face,t=smoothstep(a.latch,.2,1);
         const eye=V(p.x+f*7.8,p.y+6.2,p.z+f*14.6);
         cam.position.lerp(eye,t);look.lerp(p.clone().lerp(target,.56),t);
         cam.fov=lerp(cam.fov,53,t)
      }else{
         // Lift over intervening hulls rather than shrinking a nearby cruiser.
         for(const u of sim.fleet.ships)if(!u.dead){
            const z=(cam.position.z-u.p.z)*u.face/u.size,x=Math.abs(cam.position.x-u.p.x)/u.size;
            if(Math.abs(z)>60||x>30||cam.position.y<u.p.y-9*u.size)continue;
            // Avoid a mast-height camera jump when skimming the lower bow.
            const mask=(1-smoothstep(x,20,30))*(1-smoothstep(Math.abs(z),46,60));
            const aft=(1-smoothstep(z,-14,1))*(1-smoothstep(x,14,21));
            const roof=12+(u.flag?11:6)*aft;
            const lift=Math.max(0,u.p.y+roof*u.size-cam.position.y)*mask;
            if(lift>0){cam.position.y+=lift;look.y+=lift*.27}
         }
      }
   }
   if(sim.odessa){
      const o=sim.odessa;
      if(sim.cd>0){
         // Brief establishing shot, then hand off to the usual chase rig.
         const alpha=smoothstep(sim.cd,.35,1.68),u=sim.cd/2.25;
         const eye=o.convoy?V(-6-19*u,34+u*4,41):o.trio?V(8+9*u,5.8+u*2,2):V(-22-11*u,17,27);
         const focus=o.convoy?V(2,28,84):o.trio?V(-4,4.8,41):o.scout;
         cam.position.lerp(eye,alpha);
         look.lerp(focus,alpha);cam.fov=lerp(cam.fov,39+u*5,alpha)
      }
      if(o.convoy&&sim.stage==='landing'&&!sim.living(1).length){
         const alpha=smoothstep(sim.t-sim.stageAt,.21,1.19);
         const q=o.planes.find(a=>a.hp&&a.index===1)||o.planes.find(a=>a.hp);
         if(q){
            const eye=q.p.clone().add(V(23,10+12*(1-o.progress),33));
            cam.position.lerp(eye,alpha);look.lerp(q.p,alpha);cam.fov=lerp(cam.fov,45,alpha)
         }
      }
      if(o.cut){
         const age=sim.t-o.cut.at,weight=smoothstep(age,0,.18);
         const focus=o.cut.point.clone().addScaledVector(o.cut.v,.5*age);
         focus.y-=2*age*age;
         const normal=o.cut.side;
         const eye=focus.clone().addScaledVector(right(o.cut.yaw+age*.39),normal*(22+6*age)).addScaledVector(forward(o.cut.yaw),5.5);
         eye.y+=1.8-1.6*age;
         cam.position.lerp(eye,weight);look.lerp(focus.clone().lerp(p,.29),weight);
         cam.fov=lerp(cam.fov,36+11*smoothstep(age,.12,1.62),weight)
      }
   }
   if(sim.entry?.solo){
      const air=sim.entry;
      const f=smoothstep(sim.t-air.soloAt,0,1.68)*(air.ground?1-smoothstep(sim.t-sim.stageAt,0,.82):1);
      const shake=this.config.shake?air.flux:0;
      const goal=V(3.35+air.cross*.61,7+shake*.13*Math.sin(sim.t*54),-26.6).add(p);
      cam.position.lerp(goal,f);
      look.lerp(V(-1.44,-1.61,6.17).add(p),f);
      cam.fov=lerp(cam.fov,49+shake*4.6,f)
   }
   if(sim.story)chronicleCamera(sim,cam,look,p);
   cam.lookAt(look);
   this.bank=damp(this.bank||0,a.strafe*(a.dash>0?.043:a.sprinting?.025:.008),12,dt);
   if(this.config.shake){
      cam.translateX(k.x);cam.translateY(k.y);cam.translateZ(-k.z);
      cam.rotateX(k.y*.036);cam.rotateY(-k.x*.024);
      cam.rotateZ(-this.bank-k.x*.041);
      if(motion.roll){cam.rotateY(motion.pan);cam.rotateZ(motion.roll)}
      this.impact.apply(cam,dt);
      if(sim.entry?.solo&&!sim.entry.ground){
         cam.rotateZ(.04*sim.entry.cross+.008*sim.entry.flux*Math.sin(sim.t*29));
         cam.rotateY(.006*sim.entry.flux*Math.sin(sim.t*47))
      }
   }
   if(sim.mission&&!sim.odessa&&!sim.story&&sim.cd>0){
      // Establish the obstruction, atmospheric corridor or air raid in the
      // existing countdown. Blend away before the first playable frame.
      const q=smoothstep(sim.cd,.21,1.64),t=2.25-sim.cd;
      const eye=sim.parts?V(63-26*t,37+6*t,-111+23*t):sim.entry?V(-64+32*t,52-4*t,-49-11*t):V(43-14*t,42-13*t,-69);
      const at=sim.parts?V(7,32,-3+15*t):sim.entry?V(19-6*t,31,9):V(0,47-13*t,84-27*t);
      const shot=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye,at,cam.up));
      cam.position.lerp(eye,q);cam.quaternion.slerp(shot,q);cam.fov=lerp(cam.fov,41+3*t,q)
   }
   cam.updateProjectionMatrix();cam.updateMatrixWorld();
   this.follow=a;this.init=true;
   // A crate can clear the standing sight line but hide the entire torso
   // after impact. Keep the upper ray for the backpack during the roll.
   const chest=centerOf(a,3.31),low=prone>0?centerOf(a,3.31-2.1*prone):null;
   this.hide=[];
   for(const c of sim.cover){
      if(c.alive&&(boxHit(cam.position,chest,c,.24)<1||low&&boxHit(cam.position,low,c,.24)<1))this.hide.push(c.id)
   }
 }
}
