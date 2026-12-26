import {poseFor} from './content/roster.js';
import {T,V,PI,group,clamp,damp,sat,smoothstep,wrap} from './common.js';
import {asset,library} from './foundry.js';
import {groundedPose} from './knockdown.js';
import {CockpitArms} from './cockpitArms.js';
import {Seat} from './seat.js';
import {PanoramaInstruments} from './panoramaInstruments.js';
import {Avionics} from './avionics.js';
import {flightDeck,stencils} from './cabinMaterials.js';

export class Cockpit{
 constructor(){
    this.arms=new CockpitArms();this.seat=new Seat();this.active=false;this.masked=[];this.keep=new Set();
    this.fins=[];this.copies=new WeakMap();
    this.path=V();this.attitude=new T.Quaternion();this.shift=V();this.twist=V()
 }
 build(optics){
    const nodes=library('cockpit').nodes;
    this.interior=new T.Scene();
    this.hull=group();this.hull.name='Pilot / chassis';
    const cell=this.cell=group(this.hull);
    cell.name='Pressure cell';
    this.rail=group(cell);this.rail.name='Seat suspension';
    this.eye=group(this.rail);this.eye.name='Helmet';
    this.material=flightDeck();
    const mesh=(parent,name)=>{
       const o=new T.Mesh(asset('cockpit',name),this.material);
       o.name=name;o.position.copy(nodes.get(name).position);parent.add(o);return o
    };
    this.release=mesh(cell,'Release');
    mesh(cell,'FlightDeck');mesh(this.rail,'Suit');
    this.hands=['L','R'].map((tag,i)=>({
       side:i?1:-1,grip:mesh(cell,'Stick'+tag),sleeve:mesh(cell,'Sleeve'),
       wrist:nodes.get('Wrist'+tag).position,elbow:nodes.get('Elbow'+tag).position
    }));
    this.bone=V();this.axle=V(0,1,0);
    stencils(cell);
    this.avionics=new Avionics(cell);
    const ventral=this.material.uniforms.ventral;
    cell.traverse(o=>{
       if(o.material?.uniforms?.ventral)o.material.uniforms.ventral=ventral
    });
    this.panel=mesh(cell,'Panorama');
    this.instruments=new PanoramaInstruments();
    this.panel.material=optics.monitor(this.instruments.texture);
    this.panel.renderOrder=2;
    this.panel.frustumCulled=false;
    this.outside=[new T.Plane()]
 }
 reset(){
    if(this.camera){
       this.camera.near=this.previousNear;
       this.camera.rotation.reorder(this.previousOrder);
       this.camera.updateProjectionMatrix();
       this.input.centerHead();this.camera=this.input=null
    }
    this.hull?.removeFromParent();
    this.active=false;this.seat.reset();this.keep.clear();this.rig=null;this.pilot=null
 }
 sync(app){
    const sim=app.sim,a=sim?.player;
    const active=!!(app.cockpitOn&&a&&!sim.result&&!app.finale&&!sim.wide&&!sim.story?.scene&&!a.dead);
    if(!active){
       if(this.active){this.reset();app.chase.init=false;app.chase.resetMotion()}
       return
    }
    if(!this.hull)this.build(app.optics);
    if(!this.active){
       this.interior.add(this.hull);
       this.input=app.input;this.camera=app.camera;
       this.previousNear=app.camera.near;this.previousOrder=app.camera.rotation.order;
       app.camera.near=.045;app.camera.rotation.reorder('YXZ');
       app.camera.clearViewOffset()
    }
    if(!this.active||a!==this.pilot){
       if(!this.active)this.hint=this.looked?0:6;
       this.pilot=a;this.seat.reset(a);this.active=true;
       this.pitch=a.pitch||0;this.lead=this.lookX=this.lookY=this.looking=0;
       for(const hand of this.hands)hand.grip.rotation.set(0,0,0)
    }
 }
 controls(app,dt){
    const a=this.pilot,axes=app.lastCmd||{},bot=app.sim.watching;
    const turn=clamp((a.spin||0)/a.st.turn,-1,1);
    const x=(bot?a.strafe:axes.x)||0,z=(bot?a.forward:axes.z)||0;
    this.rail.updateMatrix();
    for(const {side,grip,sleeve,wrist,elbow} of this.hands){
       const left=side<0;
       const pull=left?clamp(-z*.21-(a.dash||a.sprinting?.10:0),-.28,.22):
          (a.recoil||0)*.174+(a.act?.kind==='bazooka'?.135:0)+(a.guard?.12:0)-(a.act?.kind==='slash'?.178:0)+a.pitch*.093;
       const bank=left?-x*.217:turn*.197+(a.act?.kind==='slash'?-.12:0);
       grip.rotation.x=damp(grip.rotation.x,pull,25,dt);
       grip.rotation.z=damp(grip.rotation.z,bank,23,dt);
       grip.rotation.y=damp(grip.rotation.y,bank*.42+side*pull*.26,16,dt);
       grip.updateMatrix();
       // Solve a sleeve from the moving elbow to the rotating grip. The
       // seam stays inside the reinforced cuff at both ends of travel.
       sleeve.position.copy(elbow).applyMatrix4(this.rail.matrix);
       // Let the elbow float inside its padded seat socket as the hand
       // rolls the stick. Limit stretch without detaching the cuff.
       sleeve.position.x+=side*(.023+.055*Math.abs(grip.rotation.z))-.052*grip.rotation.z;
       sleeve.position.y+=.052*grip.rotation.x;
       const arm=this.bone.copy(wrist).applyMatrix4(grip.matrix).sub(sleeve.position);
       const span=arm.length();
       const slide=clamp((span-.276)*.67,-.031,.031);
       sleeve.position.addScaledVector(arm.normalize(),slide);
       sleeve.scale.y=(span-slide)/.296;
       sleeve.quaternion.setFromUnitVectors(this.axle,arm);
       sleeve.rotateY(side*.21+grip.rotation.z*.81-side*.68*grip.rotation.x)
    }
 }
 update(app,dt){
    const {sim,camera:cam,s}=app,a=sim.player,b=a.target,q=this.seat;
    const strength=s.shake?s.cabinMotion/100:0;
    if(q.peak){
       // Two short, separated transients from the harness and seat rails.
       // No engine loop or vibration while stopped.
       if(strength&&app.audio.playing){
          const k=q.peak*Math.sqrt(strength),pan=clamp(-q.speed.x*.37,-.48,.48);
          app.audio.pulse('sine',128*q.rate,40*q.rate,.184,.134*k,0,pan);
          app.audio.pulse('noise',1830*q.rate,297,.089,.142*k,.037/q.rate,-pan)
       }
       q.peak=0
    }
    const off=this.shift.copy(q.offset).multiplyScalar(strength).clampLength(0,.079);
    const rot=this.twist.copy(q.angle).multiplyScalar(strength).clampLength(0,.102);
    const m=a.motion,tilt=m?.tilt,prone=groundedPose(a),sink=m?.compression||0;
    const height=poseFor(a.id).eye;
    const error=b&&!b.dead?wrap(Math.atan2(b.p.x-a.p.x,b.p.z-a.p.z)-a.yaw):0;
    const want=clamp(error,-.35,.35)*(1-sat((Math.abs(error)-1.36)/1.18))*.238;
    this.lead=damp(this.lead,want,10,dt);
    this.pitch=damp(this.pitch,clamp(a.pitch||0,-1.25,1.25),26,dt);
    // The linear seat and the spherical display ride on the chassis.
    // The outside feed and interior share the pilot's exact eye pose.
    this.hull.position.copy(a.p);this.hull.rotation.y=PI+a.yaw;
    this.cell.position.set(0,height-sink*.79*strength-prone*(height-1.84),.142);
    this.cell.rotation.set(this.pitch+prone*.12-((tilt?.x||0)*.082+sink*.069)*strength,
       (tilt?.y||0)*.151*strength,(prone*(a.down?.side||1)*.14-(tilt?.z||0)*.318)*strength,'YXZ');
    this.release.rotation.set(q.swing.x*Math.min(1,strength),0,q.swing.z*Math.min(1,strength));
    const rail=this.rail;
    rail.position.copy(q.carriage).multiplyScalar(strength);
    rail.rotation.set(rail.position.z*.71,0,rail.position.x*.72);
    if(sim.entry?.solo&&!sim.entry.ground&&strength){
       const air=sim.entry,t=sim.t;
       this.cell.rotation.z+=strength*(air.cross*.052+air.flux*.008*Math.sin(t*27));
       this.cell.rotation.x+=strength*air.flux*.009*Math.sin(t*36);
       rail.position.y+=air.flux*.006*strength*Math.sin(t*48)
    }
    if(sim.story?.field&&strength){
       const f=sim.story.field,v=f.shield?f.pressure:Math.max(0,f.strength-.13);
       this.cell.rotation.z+=strength*(.021*f.speed+.0036*v*Math.sin(f.elapsed*21));
       rail.position.y+=strength*.0034*v*Math.sin(f.elapsed*42);
       rail.position.z+=strength*(f.shield?-.024*v:.009*f.strength)
    }
    const look=this.input.headDrag?this.input.look:this.input.stickView;
    const ease=this.input.headDrag?21:12;
    this.lookX=damp(this.lookX,look.x*PI,ease,dt);
    this.lookY=damp(this.lookY,look.y*(PI*.5-.009),ease,dt);
    this.looking=Math.hypot(this.lookX,this.lookY);
    if(this.looking>.16)this.looked=true;
    this.hint=this.looked?0:Math.max(0,this.hint-dt);
    // Rotation about the neck, not about the lens. Lean slightly over
    // the panel during inspection, producing parallax against the canopy.
    const eye=this.eye;
    eye.position.copy(off).sub(rail.position);
    eye.position.x-=Math.sin(this.lookX)*.103;
    eye.position.y+=(Math.cos(this.lookY)-1)*.071;
    eye.position.z+=Math.sin(this.lookY)*.079+(1-Math.cos(this.lookX))*.047;
    eye.rotation.set(-.024+rot.x+this.lookY,this.lead+rot.y+this.lookX,rot.z,'YXZ');
    this.controls(app,dt);
    this.hull.updateMatrixWorld(true);
    // The sensor's near plane follows the gaze all the way through the
    // rear hemisphere. The cockpit has a separate, much closer depth pass.
    this.outside[0].setComponents(0,0,-1,-.72).applyMatrix4(this.eye.matrixWorld);
    cam.position.setFromMatrixPosition(eye.matrixWorld);
    cam.quaternion.setFromRotationMatrix(eye.matrixWorld);
    cam.fov=clamp(70+Math.max(0,1.7-cam.aspect)*18+(s.zoom-1)*15,64,88);
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    // A vertical glance has no compass bearing. Use the tangent of
    // the gaze on the chassis until the pilot is off the pole again.
    const nearPole=1-smoothstep(Math.abs(Math.cos(cam.rotation.x)),.063,.225);
    this.yaw=wrap(cam.rotation.y-PI+nearPole*wrap(a.yaw+this.lookX-cam.rotation.y+PI));
    this.bank=wrap(cam.rotation.z)*(1-nearPole);
    this.ventral=smoothstep(-this.lookY,.84,1.327);
    const u=this.material.uniforms;
    u.ventral.value.set(this.ventral,1/app.renderer.domElement.height);
    u.cell.value.copy(this.cell.matrixWorld).invert();
    this.attitude.setFromRotationMatrix(this.cell.matrixWorld).invert();
    u.sun.value.copy(app.land.sun.position).sub(app.land.sun.target.position).normalize().applyQuaternion(this.attitude);
    u.horizon.value=Math.sin(this.cell.rotation.x);u.orbit.value=sim.fleet?1:0;
    u.side.value=q.side;u.fire.value=q.flash;u.alarm.value=q.warning+(a.hp<a.max*.22?.15:0)
 }
 // Hide only the pilot's hull during the world pass. Hands, muzzle, melee
 // weapons, launched fins, shields and external ordnance retain world poses.
 mask(rec){
    const rig=rec?.rig;
    if(!rig?.cradle)return;
    this.arms.pose(rig,this);
    if(rig!==this.rig||rig.impulse){
       this.rig=rig;this.keep.clear();
       if(!rig.custom){
          const keep=o=>this.keep.add(o);
          for(const arm of rig.arms)(arm.arm||arm).traverse(keep);
          for(const b of rig.blades)b.node.traverse(keep);
          rig.rocketMount?.pivot.traverse(keep);
          if(rig.pt)for(const g of [...rig.pt.guns,rig.pt.main])g.barrelRoot.traverse(keep)
       }
    }
    // The cameras sit outside the pack. Exclude docked hardware from
    // the rear feed, while deployed fins and the live tube remain visible.
    if(rig.pt)for(const g of [...rig.pt.guns,rig.pt.main])if(!g.travel)g.barrelRoot.traverseVisible(o=>{
       if(o.isMesh){this.masked.push(o,o.layers.mask);o.layers.mask=0}
    });
    const stowed=rig.rocketMount&&rig.rocketMount.travel<.46;
    if(stowed)rig.rocketMount.pivot.traverseVisible(o=>{
       if(o.isMesh){this.masked.push(o,o.layers.mask);o.layers.mask=0}
    });
    if(rig.motion?.batches&&this.pilot.nodes){
       for(const {mesh,links} of rig.motion.batches){
          // Compact only the live instances, keeping their transforms and
          // the affine bottom row valid. Restore even on an interrupted draw.
          const m=mesh.instanceMatrix,buf=m.array;
          let live=0;
          for(let i=0;i<mesh.count;i++){
             const fin=this.pilot.nodes[Number(links[i].name.at(-1))];
             if(fin&&(fin.state==='dock'||fin.time<0))continue;
             if(live!==i){
                let copy=this.copies.get(mesh);
                if(!copy){copy=new Float32Array(buf.length);this.copies.set(mesh,copy)}
                if(this.fins.at(-3)!==mesh){copy.set(buf);this.fins.push(mesh,mesh.count,copy)}
                buf.copyWithin(live*16,i*16,i*16+16)
             }
             live++
          }
          if(live===mesh.count)continue;
          if(!live){this.masked.push(mesh,mesh.layers.mask);mesh.layers.mask=0;continue}
          if(this.fins.at(-3)!==mesh)this.fins.push(mesh,mesh.count,null);
          mesh.count=live;m.needsUpdate=true
       }
    }
    rig.cradle.traverseVisible(o=>{
       if(o.layers.mask&&(o.isMesh||o.isSprite||o.isLine)&&(!this.keep.has(o)||this.pilot.down||this.ventral>0)){
          this.masked.push(o,o.layers.mask);o.layers.mask=0
       }
    })
 }
 restore(){
    this.arms.restore();
    for(let i=0;i<this.masked.length;i+=2)this.masked[i].layers.mask=this.masked[i+1];
    this.masked.length=0;
    for(let i=0;i<this.fins.length;i+=3){
       const mesh=this.fins[i],copy=this.fins[i+2];
       mesh.count=this.fins[i+1];
       if(copy){mesh.instanceMatrix.array.set(copy);mesh.instanceMatrix.needsUpdate=true}
    }
    this.fins.length=0
 }
 prepare(app){
    // Sample the nearest point on the live beam for this frame. A passing
    // beam lights only the corresponding side of the metal surround.
    const l=app.fx.lightPaths?.light,u=this.material.uniforms;
    u.spill.value.setScalar(0);
    if(l?.gain>0){
       const ray=this.path.subVectors(l.b,l.a);
       const near=u.beam.value.subVectors(l.a,app.camera.position);
       near.addScaledVector(ray,sat(-near.dot(ray)/Math.max(1e-6,ray.lengthSq())));
       const k=l.gain*(1-smoothstep(near.length(),0,3*l.radius+12));
       u.spill.value.set(l.color.r,l.color.g,l.color.b).multiplyScalar(.64*sat(k));
       near.applyQuaternion(this.attitude).normalize()
    }
    for(let i=0;i<2;i++){
       const source=app.fx.lights[i],tint=u.radiance.value[i];
       const p=u.lightPos.value[i].copy(source.position).applyMatrix4(u.cell.value);
       const exposure=Math.min(1.65,source.intensity/265)*(1-smoothstep(p.length(),11,source.distance));
       const enter=1-smoothstep(p.z,-.4,2.2);
       tint.set(source.color.r,source.color.g,source.color.b).multiplyScalar(exposure*enter)
    }
    this.avionics.draw(app,this.seat);
    const uPanel=this.panel.material.uniforms;
    uPanel.pulse.value=this.seat.flash;
    const a=app.sim.player;
    uPanel.fault.value=Math.min(1,this.seat.warning+(a.wear?.[0]>=1000?.18:0)+(a.hp<a.max*.22?.09:0));
    this.instruments.draw(app,this);
    uPanel.clock.value=app.sim.t
 }
}
