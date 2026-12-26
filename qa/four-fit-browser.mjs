import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(1100,780);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))});
try {
  page.setDefaultTimeout(95000);
  await page.goto(path+'?unit=hinu');
  await page.waitForFunction(()=>window.game?.rig&&!game.restoring);
  const metrics=await page.evaluate(()=>{
    const g=game;
    cancelAnimationFrame(g.raf);g.stepping=true;g.s.volume=g.s.music=0;
    g.s.intro=g.s.shake=g.s.cockpit=false;
    function check(rig,full=false){
      let tris=0,meshes=0;
      rig.root.updateMatrixWorld(true);
      rig.root.traverseVisible(o=>{
        if(!o.isMesh)return;
        if(!o.matrixWorld.elements.every(Number.isFinite))throw Error('Matrix '+o.name);
        const geo=o.geometry;
        if(full){
          for(const attr of ['position','normal']){
            const data=geo.getAttribute(attr);
            if(data&&!data.array.every(Number.isFinite))throw Error(attr+' '+o.name);
          }
        }
        meshes++;
        tris+=(geo.index?.count??geo.attributes.position.count)/3;
      });
      if(!meshes||!tris)throw Error('Empty rig');
      return [meshes,Math.round(tris)]
    }
    const result={};
    for(const id of [3,6,7,8]){
      g.cfg.slot=id;g.t=0;g.modelView();
      const metrics=check(g.rig,true);
      const sample=()=> {
        const values=[];
        g.rig.root.traverseVisible(o=>{
          if(!o.isMesh)return;
          const geom=o.geometry;geom.computeBoundingBox();
          values.push(o.name,...geom.boundingBox.min.toArray(),...geom.boundingBox.max.toArray(),...o.matrixWorld.elements)
        });
        return JSON.stringify(values)
      };
      const first=sample();g.modelView();check(g.rig);
      if(first!==sample())throw Error('Remount changed geometry for '+id);
      result[id]={metrics,poses:{}}
    }
    const render=g.renderBattle.bind(g);
    g.renderBattle=()=>{};
    for (const id of [3,6,7,8]){
      g.testDrive(id,3);
      const {sim,fx}=g;
      for (const [name,cmd] of Object.entries({fire:{fire:true,fireTap:true},blade:{melee:true,meleeTap:true},awaken:{awaken:true},ultimate:{ult:true}})){
        sim.reset(114);g.acc=sim.cd=0;sim.cover=[];
        const a=sim.player,b=a.target;
        a.p.set(0,0,-20);b.p.set(0,0,name==='blade'?-6:name==='ultimate'&&id===8?7:25);
        b.hp=b.max=40000;a.yaw=0;a.gauge=a.resolve=100;
        const states=new Set();let frame=0;
        g.input.read=()=>frame===0?cmd:{};
        for(;frame<(name==='ultimate'?158:42);frame++){
          g.t+=1/60;g.updateSim(1/60);
          const rig=fx.rigs.get(a.key).rig;
          if(rig.id!==id||!rig.authored)throw Error('Incorrect frame '+id);
          if(frame%10===0)check(rig);
          if(a.act)states.add(a.act.kind);
          if(name==='ultimate'&&a.gauge<99)states.add('spent');
          if(a.awake)states.add('awake');
          if(a.mag<a.st.mag)states.add('ammo');
          if(frame===(name==='ultimate'?90:9))render(1/60);
        }
        result[id].poses[name]=[...states]
      }
    }
    return result;
  });
  console.log(JSON.stringify(metrics));
  for (const u of Object.values(metrics)){
    assert.ok(u.poses.awaken.includes('awake'));
    assert.ok(u.poses.fire.includes('ammo'));
    assert.ok(u.poses.blade.includes('slash'));
    assert.ok(u.poses.ultimate.includes('spent')&&u.poses.ultimate.length>=2);
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close()}
