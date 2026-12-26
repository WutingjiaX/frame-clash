// Exercise the embedded GLB, including actual render geometry and attachment points.
import {start} from './base.mjs';
import assert from 'node:assert/strict';

const {page,browser,path}=await start(1280,800);
const errors=[],click=act=>page.locator('[data-act="'+act+'"]').click();
page.on('pageerror',e=>errors.push(e.message));
page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
page.on('console',m=>{if(m.type()==='error'||/shader error|备用机体|NaN/i.test(m.text()))errors.push(m.text())});
try{
 await page.context().setOffline(true);
 await page.goto(path+'?unit=huckebein&view=detail&quality=high');
 await page.waitForFunction(()=>window.game?.rig?.study&&!game.restoring);
 const counts={};
 for(const part of ['full','visor','torso','pack','legs','gun']){
   await click('study:'+part);
   const count=Number((await page.locator('[data-tris]').innerText()).replaceAll(',',''));
   // Read back WebGL draw calls, not just the studio counter.
   await page.waitForFunction(n=>game.renderer.info.render.triangles===n,count,{timeout:4000});
   counts[part]=count;
 }
 assert.ok(counts.full>=45868*10&&counts.visor>=2000*10);
 assert.ok(counts.torso>counts.visor&&counts.pack>counts.gun&&counts.legs>0);
 await click('workView:wire');
 await page.waitForFunction(()=>game.renderer.info.render.lines>0);
 await click('close');
 await click('model');await click('workView:detail');
 await page.waitForFunction(n=>game.renderer.info.render.triangles===n,counts.full);
 assert.equal(await page.locator('[data-act="workView:wire"]').getAttribute('aria-pressed'),'false');
 await click('close');
 console.log('Studio',counts);

 const results=await page.evaluate(()=>{
    const g=game,{T}=mxTest,wp=o=>o.getWorldPosition(new T.Vector3());
    cancelAnimationFrame(g.raf);g.stepping=true;g.s.volume=g.s.music=0;
    g.s.intro=g.s.shake=g.s.cockpit=false;g.renderBattle=g.hud.draw=()=>{};
    const cases={idle:{},dash:{dash:true,x:1},fire:{fire:true},blade:{melee:true,meleeTap:true},
      wheel:{sub:true},gravity:{ex:true},cannon:{ult:true},rush:{block:true,ult:true}};
    const result={};
    for(const [move,cmd] of Object.entries(cases)){
       g.testDrive(6,3);
       const {sim,fx}=g;
       sim.reset(114);g.acc=sim.cd=0;sim.cover=[];
       const a=sim.player,b=a.target;
       a.p.set(0,0,-20);b.p.set(0,0,move==='rush'||move==='blade'?-2:25);
       b.hp=b.max=40000;a.yaw=0;a.gauge=a.cutGauge=100;
       const bores=new Set();
       let frame=0,error=0,wheel=0,grips=0,least=Infinity,sockets=null,rig;
       g.input.read=()=>frame===0||move==='blade'?cmd:{};
       for(;frame<164;frame++){
          g.t+=1/60;g.updateSim(1/60);
          rig=fx.rigs.get(a.key).rig;
          const pt=rig.pt;
          let n=0;
          rig.root.traverseVisible(o=>{
             if(o.isMesh&&o.material===rig.studio.material)n+=o.geometry.index.count/3
          });
          least=Math.min(n,least);
          const check=(x,y)=>error=Math.max(error,x.distanceTo(y));
          for(const gun of [pt.main,...pt.guns]){
             if(!gun.travel)check(wp(gun.barrelRoot),rig.body.localToWorld(gun.offset.clone()))
          }
          for(const beam of fx.lightPaths.channels){
             if(beam.bore==null||beam.age>=.02)continue;
             const gun=beam.bore?pt.guns.find(k=>k.s===beam.bore):pt.main;
             check(beam.attachment,wp(gun.tip));bores.add(beam.bore);
          }
          for(const {s,wrist} of rig.arms){
             if(pt.main.travel>.999){
                check(wp(wrist),pt.cannon.localToWorld(new T.Vector3(.705*s,-1.66,0)));grips++
             }
             if(a.act?.kind==='gravity'&&pt.guns[0].travel>.999){
                const gun=pt.guns.find(k=>k.s===s);
                check(wp(wrist),gun.barrelRoot.localToWorld(new T.Vector3(-s*.237,-1.04,-.232)));grips++
             }
          }
          if(move==='wheel'&&frame===16){
             const pair=sim.drones.filter(d=>d.kind==='wheel');
             if(pair.length!==2||pair[0].p.distanceTo(pair[1].p)<4||pt.away?.length!==6)throw Error('Missing flanking disc')
          }
          if(move==='gravity'&&frame===67&&fx.lightPaths.stats.umbra<2)throw Error('Missing black cores');
          if(move==='cannon'&&frame===58){
             const gun=rig.root.worldToLocal(wp(pt.main.tip)),chest=rig.root.worldToLocal(wp(rig.body));
             if(gun.z<chest.z+4||gun.y>chest.y+1.5)throw Error('Cannon not in front of chest')
          }
          if(pt.away){
             sockets=pt.away;
             const plates=[...fx.bits.values()].flatMap(m=>m.plates||[]);
             if(plates.length!==sockets.length||new Set(sockets).size!==plates.length||!plates.every(p=>p.mesh.visible&&!p.source.visible))
                throw Error('Wheel and backpack disagree');
             wheel++
          }
       }
       result[move]={least,error,bores:[...bores].sort(),grips,wheel,
          returned:!rig.pt.away&&(!sockets||sockets.every(p=>p.visible))&&
             ![rig.pt.main,...rig.pt.guns].some(k=>k.travel)}
    }
    return result
 });
 for(const [name,r] of Object.entries(results)){
    assert.ok(r.least>=45868*10,name+' simplified unexpectedly');
    assert.ok(r.returned&&r.error<1e-4,name+' attachment error '+JSON.stringify(r));
 }
 for(const key of ['rush','gravity'])assert.deepEqual(results[key].bores,[-1,1]);
 assert.deepEqual(results.cannon.bores,[-1,0,1]);
 assert.ok(results.gravity.grips>0&&results.cannon.grips>0&&results.wheel.wheel>0);
 assert.deepEqual(errors,[]);
 console.log('Combat',results)
}finally{await browser.close()}
