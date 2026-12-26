import assert from 'node:assert/strict';
import {start} from './base.mjs';
const {page,path,browser}=await start(1376,774);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,312))});
try{
 await page.goto(path+'?view=damage&unit=hinu');await page.waitForFunction(()=>window.game?.sim?.training);
 const rows=await page.evaluate(()=>{
    const g=game;
    cancelAnimationFrame(g.raf);g.stepping=true;g.s.shake=false;g.s.intro=false;g.audio.stop();
    const rows=[];
    for(let id=0;id<7;id++){
       Object.assign(g.cfg,{mode:3,slot:id,enemy:id});
       g.start();const sim=g.sim,[a,b]=sim.actors;
       g.updateSim(1/60);g.audio.stop();
       const first=g.fx.bind(a),second=g.fx.bind(b),expected=[];
       second.rig.root.traverse(m=>{if(m.isMesh&&m.name.endsWith('-plating'))expected.push([m,m.material])});
       const row={id,hits:[],clean:true,other:true,stale:0};
       for(let i=0;i<a.wear.length;i++){
          a.wear.fill(0);a.wear[i]=1000;
          g.updateSim(1/60);
          const scar=first.scars.get(i);
          row.hits.push([i,scar.plates.length,scar.source.getWorldPosition(a.p.clone()).distanceTo(a.p)]);
          row.other&&=expected.every(([m,v])=>m.material===v);
          if(i===1&&first.rig.buckler&&first.rig.buckler.visible)throw Error('shield visible');
          if(i===5&&first.rig.satellites?.[0].g.scale.x>.01)throw Error('damaged rack active');
          a.wear.fill(0);g.updateSim(1/60);
          row.clean&&=!first.scars.size&&first.rig.buckler?.visible!==false;
          first.rig.root.traverse(m=>{if(m.name==='armada / Actuator')row.stale++});
       }
       rows.push(row)
    }
    return rows;
 });
 for(const row of rows){
    console.log(JSON.stringify(row));assert.ok(row.clean&&row.other);assert.equal(row.stale,0);
    for(const [i,n,d] of row.hits){assert.ok(n||row.id===5,'insert '+row.id+' / '+i);assert.ok(d>0&&d<12)}
 }
 assert.deepEqual(errors,[]);
 await page.evaluate(()=>{
    const g=game;Object.assign(g.cfg,{mode:3,slot:3,enemy:3});g.start();g.sim.cd=0;
    const s=g.sim,[a,b]=s.actors;a.p.set(0,0,-38);b.p.set(0,0,0);b.wear[1]=b.wear[2]=1000;
    const cam=g.camera;cam.position.set(-5.98,6.7,-10.4);cam.fov=34;cam.lookAt(0,5.73,0);cam.updateProjectionMatrix();cam.updateMatrixWorld();
    g.hud.clear();
    for(let i=0;i<43;i++)g.fx.update(s,cam,1/60);
    g.land.update(cam,b.p,2);g.renderBattle(1/60)
 });
 await page.screenshot({path:'shots/armor-inspection.jpg',quality:96});
 assert.deepEqual(errors,[])
} finally {await browser.close()}
