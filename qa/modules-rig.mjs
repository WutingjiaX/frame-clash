import {start} from './base.mjs';
import assert from 'node:assert/strict';
import {inventory,kitIssue} from '../src/modules.js';
import {units} from '../src/common.js';
import {writeFileSync} from 'node:fs';

const {browser,page,path}=await start(1280,720);
const errors=[],records=[];
const all=process.argv.includes('--kits');
const alphabet=['0',...inventory.map(d=>d.id)];
const legal=[];
for(const i of alphabet)for(const j of alphabet)for(const k of alphabet){
  const code=i+j+k;if(!kitIssue(code)&&code!=='000')legal.push(code)
}
console.log(legal.length,'legal non-stock loadouts');
const codes=['AJH','BDK','CEN','FG0','ILM','O00','QTU','MRX','VYZ','PSW'].flatMap(s=>[s,s.slice(1)+s[0],s.slice(2)+s.slice(0,2)]);
assert.equal(codes.every(code=>!kitIssue(code)),true);
for(const m of inventory)for(const i of [0,1,2])assert.ok(codes.some(c=>c[i]===m.id));
try{
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(path);await page.waitForFunction(()=>window.mxTest&&!game.restoring);
 await page.evaluate(()=>{game.stepping=true;cancelAnimationFrame(game.raf);game.s.volume=0});
 for(const id of units.keys()){
   const report=await page.evaluate(({id,codes,legal})=>{
      const {T,equip,Mounted}=window.mxTest;
      if(game.sim)game.home();
      Object.assign(game.cfg,{slot:id,enemy:1,mode:3,map:0});
      game.start();const sim=game.sim;
      const a=sim.player,b=a.target;sim.cd=0;
      const rig=game.fx.bind(a).rig;
      let samples=0,frames=0,collisions=0,hidden=0,loose=0,brokenLink=0,shoots=0,masked=0,disjoint=0,peak=0,notFinite=0,unmounted=0;
      let worst=null,peakSpeed=0,fastest=null,peakBearingStep=0,t0=performance.now(),changes=0;
      const clipped=[],spikes=[],maskedBy={},types=new Set(),pads=new Set();
      const inverse=new T.Matrix4(),mat=new T.Matrix4(),box=new T.Box3(),testBox=new T.Box3(),axis=new T.Vector3(),to=new T.Vector3(),ray=new T.Ray();
      const v=new T.Vector3(),small=new T.Vector3(),check=new T.Vector3();
      const inspect=(pods,code,n,action)=>{
        const root=rig.root;inverse.copy(root.matrixWorld).invert();
        const occupied=[];
        for(const part of pods.bounds)if(!part.bounds.isEmpty())for(const span of part.pieces)occupied.push({box:span.box,name:part.o.name});
        for(const p of pods.items)if(p){
           samples++;pads.add(p.id+p.i);
           if(!p.link.visible){hidden++;continue}
           const label=[code,n,action,p.i,p.id];
           const dist=p.localPort.distanceTo(p.link.position);if(dist>peak){peak=dist;worst=label}
           if(dist>4.6)loose++;
           if(!p.hardware.visible)unmounted++;
           // Three updates the post-IK hardware during render, which this CPU
           // sampler intentionally omits.
           p.hardware.updateWorldMatrix(false,true);
           const tip=p.joint.position;
           const end=p.line.visible?p.line:p.damper;
           if(end.visible&&new T.Vector3(0,1,0).applyMatrix4(end.matrix).distanceTo(tip)>.02)brokenLink++;
           if(p.line.visible&&new T.Vector3(0,1,0).applyMatrix4(p.damper.matrix).distanceTo(p.line.position)>.02)brokenLink++;
           if(!p.link.position.toArray().every(Number.isFinite))notFinite++;
           if(p.prev){
              const speed=p.prev.distanceTo(p.link.position);
              // Remove translation only. A forced hull turn can change the
              // socket coordinates even when the module stays still in space.
              const travel=p.prev.clone().applyAxisAngle(new T.Vector3(0,1,0),p.previousYaw-a.yaw).distanceTo(p.link.position);
              peakBearingStep=Math.max(peakBearingStep,travel);
              if(speed>peakSpeed){peakSpeed=speed;fastest=[...label,p.prev.toArray().map(x=>+x.toFixed(2)),p.link.position.toArray().map(x=>+x.toFixed(2))]}
              if(speed>1.35){changes++;if(spikes.length<6)spikes.push([...label,+speed.toFixed(2)])}
           }
           p.prev=p.link.position.clone();p.previousYaw=a.yaw;
           // Rebuild actual assembled extents from final rendered matrices. This
           // checks the solve post-aim, after deployment, rather than its input.
           box.makeEmpty();
           for(const mesh of p.solids){
             mat.multiplyMatrices(inverse,mesh.matrixWorld);
             box.union(testBox.copy(mesh.geometry.boundingBox).applyMatrix4(mat))
           }
           for(const other of occupied)if(other.box.intersectsBox(box)){
              if(clipped.length<4)clipped.push([...label,other.name]);collisions++
           }
           if(!p.box.clone().expandByScalar(.002).containsBox(box))disjoint++;
           occupied.push({box:box.clone(),name:p.name});
           const cell=a.rack.cells[p.i];
           if(cell?.phase==='wind'&&cell.left<.033&&'ABCDF'.includes(cell.id)){
              const from=p.muzzle.getWorldPosition(v).applyMatrix4(inverse);
              to.copy(cell.aim).applyMatrix4(inverse);axis.subVectors(to,from).normalize();
              ray.set(from,axis);shoots++;
              for(const part of pods.bounds)if(!part.bounds.isEmpty()&&part.pieces.some(({box})=>ray.intersectBox(box,check)&&from.distanceTo(check)<Math.min(11,from.distanceTo(to)))){
                 masked++;maskedBy[part.o.name]=(maskedBy[part.o.name]||0)+1;break
              }
           }
        }
        frames++
      };
      // Test every legal assignment on the live chassis, including empty
      // cells and swapping a second weapon into an occupied opposite rail.
      if(legal){
         const pods=new Mounted(rig);
         a.p.set(0,0,-12);b.p.set(0,0,12);a.yaw=0;a.target=b;rig.root.position.copy(a.p);
         rig.root.rotation.y=0;
         rig.pose(a,0,1);
         for(const code of legal){
            pods.set(code);equip(a,code);
            for(const p of pods.items)if(p){
               p.prev=null;p.drive=0;p.primed=false;p.heat=0;p.coupling=1;p.out=0
            }
            pods.update(1,.67,a,sim);inspect(pods,code,0,'idle');
            for(const slot of [0,1,2]){
               const m=a.rack.cells[slot];if(!m)continue;
               for(const p of pods.items)if(p)p.prev=null;
               const ranged='ABCDFUXZ'.includes(m.id);
               if(ranged){
                  m.aim=b.p.clone();m.aim.y+=4.2;m.left=.004;m.phase='UXZ'.includes(m.id)?'assist':'wind'
               }else m.flare=.201;
               pods.update(1.5,.57,a,sim);inspect(pods,code,slot+1,'ready');
               m.phase='';m.aim=null;m.flare=0
            }
         }
         pods.destroy()
      }
      for(const code of codes){
         const pods=new Mounted(rig);pods.set(code);
         equip(a,code);a.hp=a.max;a.v.setScalar(0);a.kick.setScalar(0);a.p.set(0,0,-18);b.p.set(0,0,13);
         sim.shots=[];sim.zones=[];sim.drones=[];sim.scheduled=[];sim.drain();a.gauge=100;
         b.hp=b.max=200000;a.act=b.act=null;
         for(const k of ['hitStop','ex','sub','dash','stun','fall','inv','aim','guardLock','hot','launch','recovery','guardBuffer','rocketTime','pursuitLock','cd'])a[k]=0;
         a.target=b;a.yaw=0;
         for(let n=0;n<450;n++){
           const cmd={};
           if(n===10||n===77||n===145)cmd['aux'+([10,77,145].indexOf(n)+1)]=true;
           if(n>=12&&n<41)cmd.fire=true;
           if(n>=45&&n<63)cmd.block=true;
           if(n===66){cmd.dash=true;cmd.x=1}
           if(n===101)cmd.ex=true;
           if(n>=144&&n<169){cmd.subHeld=true;cmd.sub=n===144}
           if(n===171){b.inv=b.stun=b.fall=0;b.p.copy(a.p).add(new T.Vector3(0,0,15));a.yaw=0}
           if(n===177&&id===4){a.act=null;a.recovery=0;a.hot=0;a.energy=a.st.boost}
           if(n>=177&&n<236){cmd.melee=true;cmd.meleeTap=n===177}
           if(n===253){
             a.act=null;a.stun=a.guardLock=a.fall=a.recovery=a.aim=a.dash=a.hot=a.brake=a.hitStop=a.meleeBuf=a.spin=0;a.yaw=0;a.gauge=100;a.target=b;a.energy=a.st.boost;
             a.p.set(0,0,-22);b.p.set(0,0,13);b.inv=0;cmd.ult=true
           }
           sim.step(1/120,cmd);sim.step(1/120,{...cmd,ex:false,sub:false,ult:false,dash:false,meleeTap:false,aux1:false,aux2:false,aux3:false});
           sim.drain();
           if(n===441){a.stun=.22;a.impact={power:1,dir:small.set(1,0,0),duration:.31,side:1};a.reaction=.31}
           rig.root.position.copy(a.p);rig.root.rotation.y=a.yaw;
           if(!a.hitStop)rig.pose(a,sim.t,n===0?1:1/60);
           const action=a.act?.kind|| (a.guard?'guard':a.stun?'stun':a.dash?'dash':a.rocketTime?'rocket':a.aim?'aim':'free');types.add(action);if(a.overdrive)types.add('overdrive');
           if(a.act?.kind==='slash'&&a.act.over)types.add('finisher');
           pods.update(sim.t,1/60,a,sim);
           inspect(pods,code,n,action)
         }
         pods.destroy()
      }
      return {id,frames,samples,pairs:pads.size,collisions,clipped,hidden,unmounted,brokenLink,disjoint,notFinite,peak:+peak.toFixed(2),worst,loose,peakSpeed:+peakSpeed.toFixed(2),fastest,peakBearingStep:+peakBearingStep.toFixed(2),changes,spikes,shoots,masked,maskedBy,types:[...types],ms:Math.round(performance.now()-t0)}
   },{id,codes,legal:all?legal:null});
   records.push(report);console.log(JSON.stringify(report))
 }
 writeFileSync(all?'shots/modules-rig-all.json':'shots/modules-rig.json',JSON.stringify(records,null,2)+'\n');
 for(const r of records){
    assert.equal(r.pairs,inventory.length*3);assert.ok(r.types.includes(['ult','ult','overdrive','ult','assemble','sign','collapse','ult','ult','finisher','ult','ult'][r.id]));assert.equal(r.notFinite,0);
    assert.equal(r.hidden,0);assert.equal(r.masked,0);assert.ok(r.shoots>0);assert.ok(r.types.includes('slash'));
    assert.equal(r.collisions,0);assert.equal(r.disjoint,0);assert.equal(r.unmounted,0);assert.equal(r.brokenLink,0)
 }
 assert.deepEqual(errors,[]);
 console.log('Verified',records.reduce((s,r)=>s+r.samples,0),'module poses')
}finally{await browser.close()}
