import {start} from './base.mjs';
import {kitIssue} from '../src/modules.js';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {page:p,browser,path}=await start(1280,720);
const errors=[],results=[];
p.on('pageerror',e=>errors.push(e.message));
const kits=['EAF','CFN','AJM','BIK','IHK','GF0','LDE','MNO','ICN','FAH','ECM','BDH','DJI','GEM','AKC','QTU','MRX','VYZ','PSW'];
assert.ok(kits.every(x=>!kitIssue(x)));
const count=process.argv.includes('--extended')?64:8;
try{
 await p.context().setOffline(true);
 await p.goto(path);await p.waitForFunction(()=>window.mxTest&&!game.restoring);
 await p.evaluate(()=>{game.stepping=true;cancelAnimationFrame(game.raf);game.s.volume=0;game.s.intro=false});
 for(let i=0;i<count;i++){
  const s=await p.evaluate(({index,kits})=>{
   const g=game,{T}=mxTest,ai=[index%7,(index+2)%7,(index+4)%7,(index+6)%7];
   const config={watch:index%8<4?'2v2':'ffa',diff:2,map:index%4,slot:ai[0],enemy:ai[1],ally:ai[2],other:ai[3],kits:Array.from({length:4},(_,k)=>kits[(index*4+k)%kits.length])};
   g.start(config);const sim=g.sim;sim.reset(60992+index);sim.cd=0;
   const hz=index%8<4?60:30,dt=1/hz,step=1/120,rows={},clock=performance.now();
   const record={index,config,hz,frames:0,poses:0,hidden:0,missing:0,clipped:0,badPose:0,collar:0,onFire:0,covered:0,blocked:0,bends:0,routes:0,aimOnly:0,rockets:0,mines:0,beacons:0,objectOverlap:0,samples:[],used:rows};
   const inv=new T.Matrix4(),mat=new T.Matrix4(),calc=new T.Box3(),box=new T.Box3(),extent=new T.Box3(),ray=new T.Ray(),check=new T.Vector3(),up=new T.Vector3(0,1,0),anchor=up.clone(),target=up.clone();
   // Observe the real segments passed to effects after the final muzzle pose.
   const routes=[],original=mxTest.Mounted.prototype.path;
   mxTest.Mounted.prototype.path=function(i,...args){
     const path=original.call(this,i,...args);
     routes.push({path,part:this.items[i],pods:this});
     return path
   };
   for(let frame=0;frame<hz*180&&!sim.result;frame++){
     routes.length=0;
     const before=sim.t,events=[];
     for(let n=0;n<120/hz;n++){
       sim.step(step,{});for(const e of sim.drain()){g.fx.event(e);if(e.type==='aux'){events.push(e);(rows[e.id]??=new Set()).add(e.stage)}}
     }
     g.t+=dt;g.chase.update(sim,g.land,dt);
     const pose=sim.halt>0||sim.t-before<dt*.55?sim.t-before:dt;
     g.fx.update(sim,g.camera,pose+(dt-pose)*.44,undefined,pose);
     record.frames++;
     // Read the final GPU instance transforms as well. Each rocket is
     // checked against its owner, each raised ground core against all pilots.
     function checkObject(pool,i,a,kind){
       if(a.dead)return;
       const mesh=pool.mesh;
       if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
       const {rig,pods}=g.fx.bind(a);
       mesh.getMatrixAt(i,mat);
       mat.premultiply(inv.copy(rig.root.matrixWorld).invert());
       calc.copy(mesh.geometry.boundingBox).applyMatrix4(mat);
       record[kind]++;
       if(pods.bounds.some(r=>!r.bounds.isEmpty()&&r.pieces.some(({box})=>box.intersectsBox(calc)))){
         record.objectOverlap++;
         if(record.samples.length<8)record.samples.push([frame,kind,a.id,a.rack.code,i])
       }
     }
     let slot=0;
     for(const shot of sim.shots){
       if(shot.type!=='missile'||shot.a.desk&&shot.port==null)continue;
       if(shot.port!=null&&shot.age<.34)checkObject(g.fx.missiles,slot,shot.a,'rockets');
       slot++
     }
     if(slot!==g.fx.missiles.mesh.count)throw Error('Unexpected number of missile instances');
     for(const [pool,key] of [[g.fx.beacons,'beacons'],[g.fx.mines,'mines']]){
       for(let j=0;j<pool.mesh.count;j++)for(const a of sim.actors)checkObject(pool,j,a,key)
     }
     for(const a of sim.actors){
       if(a.dead)continue;
       const rec=g.fx.bind(a),root=rec.rig.root,pods=rec.pods;
       if(!pods||pods.code!==a.rack.code)throw Error('missing loadout '+a.id);
       inv.copy(root.matrixWorld).invert();
       const body=pods.body.slice(0,pods.solidCount);
       for(const part of pods.items){
         if(!part)continue;
         const sample=k=>{record[k]++;if(record.samples.length<8)record.samples.push([frame,k,a.id,a.act?.kind,a.rack.code,part.i])};
         record.poses++;
         if(!part.link.visible){sample('hidden');continue}
         if(!part.hardware.visible)sample('missing');
         calc.makeEmpty();
         for(const m of part.solids){
            mat.multiplyMatrices(inv,m.matrixWorld);
            calc.union(box.copy(m.geometry.boundingBox).applyMatrix4(mat))
         }
         if(!part.box.clone().expandByScalar(.002).containsBox(calc))sample('badPose');
         if(body.some(b=>b.intersectsBox(calc)))sample('clipped');
         if(!Number.isFinite(calc.min.x+calc.min.y+calc.min.z+calc.max.x+calc.max.y+calc.max.z))sample('badPose');
         body.push(calc.clone());
         part.hardware.updateWorldMatrix(false,true);
         const end=part.line.visible?part.line:part.damper;
         if(end.visible&&anchor.copy(up).applyMatrix4(end.matrix).distanceTo(part.joint.position)>.02)sample('collar');
         if(part.line.visible&&anchor.copy(up).applyMatrix4(part.damper.matrix).distanceTo(part.line.position)>.02)sample('collar');
         extent.copy(calc).applyMatrix4(root.matrixWorld);
         if(extent.min.y<-.01||sim.cover.some(c=>c.alive&&extent.min.y<c.h&&extent.min.x<c.right&&extent.max.x>c.left&&extent.min.z<c.far&&extent.max.z>c.near))sample('covered');
         const fire=events.find(e=>e.a===a&&e.slot===part.i&&e.stage==='fire'&&'ACDUXZ'.includes(e.id)&&e.to);
         const measured=routes.filter(r=>r.part===part);
         if(fire){record.onFire++;if(!measured.length)sample('missing')}
         for(const {path} of measured){
           record.routes++;
           if(path.length===1){
             if(part.id==='C'&&a.rack.cells[part.i].phase==='wind'&&!fire)record.aimOnly++;
             else sample('missing');
             continue
           }
           if(path.length>2){record.bends++;if(part.id==='C')sample('badPose')}
           if(part.muzzle.getWorldPosition(anchor).distanceTo(path[0])>.002)sample('badPose');
           for(let j=1;j<path.length;j++){
             anchor.copy(path[j-1]).applyMatrix4(inv);target.copy(path[j]).applyMatrix4(inv);
             const len=anchor.distanceTo(target);
             ray.set(anchor,target.sub(anchor).normalize());
             if(pods.body.some(box=>box!==part.box&&ray.intersectBox(box,check)&&check.distanceTo(anchor)<len-.001))sample('blocked')
           }
         }
       }
     }
   }
   mxTest.Mounted.prototype.path=original;
   for(const k in rows)rows[k]=[...rows[k]];
   record.simTime=+sim.t.toFixed(2);record.end=!!sim.result;record.ms=+(performance.now()-clock).toFixed(2);g.home();
   return record;
  },{index:i,kits});
  results.push(s);console.log(JSON.stringify(s));writeFileSync('shots/modules-fleet.json',JSON.stringify(results,null,2)+'\n');
 }
 const totals={};
 for(const key of ['frames','poses','hidden','missing','clipped','badPose','collar','onFire','covered','blocked','bends','routes','aimOnly','rockets','mines','beacons','objectOverlap'])totals[key]=results.reduce((v,s)=>v+s[key],0);
 console.log('Totals',totals);
 assert.deepEqual(errors,[]);
 for(const k of ['hidden','missing','clipped','badPose','collar','covered','blocked','objectOverlap'])assert.equal(totals[k],0,k);
 for(const key of ['onFire','routes','rockets','mines','beacons'])assert.ok(totals[key]>0,key);
 assert.ok(results.every(s=>s.end));console.log('All AI matches reached results')
}finally{await browser.close()}
