// Sample the real GLB links inside the render pass, including the cockpit mask.
// This cannot be checked by comparing two copies of the simulation socket.
import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,220))});
try{
 await page.context().setOffline(true);
 await page.goto(path+'?view=beam&unit=hinu');
 await page.waitForFunction(()=>window.game?.sim);
 const records=await page.evaluate(()=>{
    const g=game,step=1/120,results=[];
    cancelAnimationFrame(g.raf);g.stepping=true;g.s.volume=0;
    const vec=()=>g.camera.position.clone().setScalar(0);
    let actor,cmd,tick,record,rig;
    const draw=g.optics.draw.bind(g.optics),dispatch=g.battleEvent.bind(g);
    g.input.read=()=>cmd;
    g.battleEvent=e=>{
       if(e.type==='auxShot'&&e.heavy&&e.a===actor){
          record.events.push(tick);
          record.release={point:e.pos.clone(),axis:e.dir.clone()}
       }
       dispatch(e)
    };
    g.optics.draw=(scene,cam,...args)=>{
       rig=g.fx.rigs.get(actor.key).rig;
       const {pivot}=rig.rocketMount;
       if(tick===23){
          pivot.traverseVisible(o=>{
             if(o.isMesh&&o.layers.test(cam.layers))record.visible.push(o.name)
          })
       }
       return draw(scene,cam,...args)
    };
    // Test armour and both instanced fin leaves against the swept volume
    // of the receiver, nozzle and sleeve in the tube's own coordinates.
    function clearance(){
       const {pivot,slide}=rig.rocketMount,inv=pivot.matrixWorld.clone().invert();
       const p=vec(),m=inv.clone(),link=m.clone();
       const test=(o,mat)=>{
          const points=o.geometry.attributes.position;
          for(let i=0;i<points.count;i+=3){
             p.fromBufferAttribute(points,i).applyMatrix4(mat);
             if(p.z>slide.position.z+3.9795||p.z< -2.37)continue;
             const radius=p.z< -1.82?.62:p.z<.68?.522:p.z>slide.position.z+3.05?.55:.44;
             if(p.x*p.x+p.y*p.y<(radius-.015)**2)throw Error(record.mode+' '+tick+' intersects '+o.name)
          }
       };
       rig.root.traverseVisible(o=>{
          if(!o.isMesh)return;
          if(o.name.endsWith('-plating'))test(o,m.multiplyMatrices(inv,o.matrixWorld));
          if(o.isInstancedMesh&&o.name.startsWith('Hi-ν'))for(let i=0;i<o.count;i++){
             o.getMatrixAt(i,link);test(o,m.multiplyMatrices(inv,o.matrixWorld).multiply(link))
          }
       })
    }
    for(const mode of ['level','cockpit','up','down','left','right','near','orbit','slash','guard','cancel']){
       g.cockpitOverride=mode==='cockpit';
       g.start(null,null,false,false,null,{kind:'beam',slot:3,map:mode==='orbit'?3:2});
       const sim=g.sim;sim.reset(71);sim.cd=0;actor=sim.player;
       const b=actor.target;
       let previous,axis;
       record={mode,events:[],visible:[],rotation:0,jump:0,early:false,peak:0};
       for(tick=-60;tick<=182;tick++){
          cmd={ex:tick===0,x:mode==='left'?-1:mode==='right'?1:0,
             melee:mode==='slash'&&tick>=24,block:mode==='guard'&&tick>=24};
          if(mode==='up')b.p.y=actor.p.y+26;
          if(mode==='down')actor.p.y=26;
          if(mode==='near')b.p.z=actor.p.z+6;
          if(mode==='cancel'&&tick===13)sim.damage(b,actor,275,'shell',actor.p.clone().setY(5));
          g.t+=step;g.updateSim(step);
          if(tick< -1)continue;
          const m=rig.rocketMount,pivot=m.pivot,dir=pivot.getWorldDirection(vec());
          const lip=m.slide.localToWorld(vec().setZ(3.9795));
          const local=rig.root.worldToLocal(lip.clone());
          if(tick<24&&previous){
             record.jump=Math.max(record.jump,local.distanceTo(previous));
             record.rotation=Math.max(record.rotation,dir.angleTo(axis)*180/Math.PI)
          }
          previous=local;axis=dir;
          if(tick<23&&(actor.rocketTime||m.jet.visible||actor.aim||actor.recoilTime||actor.shots))record.early=true;
          if(tick>=0&&tick<24)record.peak=Math.max(record.peak,m.travel);
          if(tick===23&&record.release){
             record.positionError=lip.distanceTo(record.release.point);
             record.angleError=dir.angleTo(record.release.axis);
             record.hot=m.jet.visible;
             record.projected=lip.project(g.camera).toArray();
             record.rifle=rig.root.worldToLocal(rig.guns[0].front.getWorldPosition(vec())).y;
             delete record.release
          }
          if(tick===30)record.stroke=m.slide.position.z;
          if(tick===35)record.seat=g.cockpit.seat.flash;
          if(tick<=40||tick%3===0)clearance()
       }
       record.docked=rig.rocketMount.travel===0&&Math.abs(rig.rocketMount.slide.position.z+1.669)<1e-7;
       record.gl=g.renderer.getContext().getError();
       results.push(record)
    }
    return results
 });
 for(const v of records){
    console.log(JSON.stringify(v));
    assert.ok(v.docked&&!v.gl&&!v.early&&v.jump<1.45&&v.rotation<15,v.mode);
    if(v.mode==='cancel'){
       assert.deepEqual(v.events,[]);assert.ok(v.peak>.45&&v.peak<.6);continue
    }
    assert.deepEqual(v.events,[23]);
    assert.ok(v.hot&&v.stroke<-.27&&v.positionError<.001&&v.angleError<.0001,v.mode);
    assert.ok(v.visible.includes('arsenal / Launcher')&&v.visible.includes('arsenal / LaunchSleeve'));
    if(v.mode==='cockpit'){
       const [x,y]=v.projected;
       assert.ok(x>.22&&x<.68&&Math.abs(y)<.75&&v.rifle<3&&v.seat>0)
    }
 }
 assert.deepEqual(errors,[]);
 console.log('Verified launcher pose, clearances and release across',records.length,'runs')
}finally{await browser.close()}
