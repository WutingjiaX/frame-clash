import assert from 'node:assert/strict';
import {start} from './base.mjs';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

const data=gunzipSync(readFileSync('assets/hi-nu.glb.gz'));
assert.equal(data.toString('ascii',0,4),'glTF');
assert.equal(data.readUInt32LE(8),data.length);
const gltf=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
const names=gltf.animations.map(x=>x.name);
assert.equal(new Set(names).size,15);
assert.equal(gltf.animations.find(x=>x.name==='Unfold').channels.length,12);
assert.equal(gltf.nodes.filter(n=>/^fin\d$/.test(n.name)).length,6);
assert.equal(gltf.nodes.filter(n=>/^leaf[AB]\d$/.test(n.name)).length,12);
assert.ok(gltf.meshes.every(m=>m.primitives.every(p=>Number.isInteger(p.attributes.COLOR_0))));
const head=gltf.meshes[gltf.nodes.find(n=>n.name==='head').mesh];
const finishes=head.primitives.map(p=>gltf.materials[p.material]);
for(const name of ['arctic','lazuli','electrum','emerald-light','sensor','receiver']){
  assert.ok(finishes.some(m=>m.name===name),'Missing helmet surface '+name)
}
const iris=finishes.find(m=>m.name==='emerald-light').emissiveFactor;
assert.ok(iris[1]>.5&&iris[1]>iris[0]+iris[2]);
console.log('GLB',gltf.nodes.length,'links',gltf.meshes.length,'meshes',gltf.materials.length,'materials',names.length,'clips');

const {page:p,browser,path}=await start(1280,720);
const errors=[],requests=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error'||/备用机体|THREE\.PropertyBinding|Shader Error/.test(m.text()))errors.push(m.text())});
p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
try{
  await p.context().setOffline(true);
  await p.goto(path+'?unit=hinu');
  await p.waitForFunction(()=>window.game&&!game.restoring);
  const original=await p.evaluate(async()=>{
    await document.fonts.ready;
    cancelAnimationFrame(game.raf);game.stepping=true;game.s.volume=0;
    const m=game.rig.motion;
    if(!m||m.hinges.length!==6||m.batches.length)throw Error('Workshop rig incomplete');
    return JSON.stringify(game.cfg)
  });
  await p.locator('[data-act="model"]').click();
  await p.locator('[data-act="workView:head"]').click();
  const study=await p.evaluate(()=>{
    const g=game,r=g.rig,head=r.head,controller=r.motion;
    const saved=head.quaternion.clone(),at=head.position.clone();
    const originalClipping=g.renderer.clippingPlanes;
    const probe=(pitch,yaw,roll)=>{
       head.rotation.set(pitch,yaw,roll,'YXZ');
       controller.seatHelmet();controller.seatHelmet();
       return head.position.y-controller.rest.get('head').position.y
    };
    const offsets=[probe(-.42,.2,0),probe(.39,.31,-.11),probe(0,.77,0)];
    head.quaternion.copy(saved);head.position.copy(at);
    g.renderLobby(.1);
    return {section:g.ui.workSection,offsets,samePlanes:originalClipping===g.renderer.clippingPlanes,
            calls:g.renderer.info.render.calls,triangles:g.renderer.info.render.triangles}
  });
  assert.equal(study.section,'head');assert.equal(study.samePlanes,true);
  assert.equal(study.calls,1);
  const baked=head.primitives.reduce((n,p)=>n+gltf.accessors[p.indices].count/3,0);
  assert.equal(baked,19480);
  // Per side, two four-quad eye strips and three five-quad jaw strips.
  assert.equal(study.triangles,baked+2*(2*4+3*5)*2);
  assert.ok(study.offsets.slice(0,2).every(y=>y>.06&&y<.23));
  assert.ok(Math.abs(study.offsets[2])<1e-6);
  for(const [name,yaw] of [['front',0],['side',-Math.PI/2],['back',Math.PI],['quarter',-.58]]){
    await p.locator('[data-act="workView:'+name+'"]').click();
    const diff=await p.evaluate(yaw=>{
      game.renderLobby(.1);return Math.cos(game.orbit.yaw-yaw)
    },yaw);
    assert.ok(diff>.99999)
  }
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>JSON.stringify(game.cfg)),original);
  console.log('Helmet',study);
  const enter=p.locator('[data-act="nuDemo:start"]');
  await enter.click();
  assert.equal(await p.locator('.nu-demo nav button').count(),10);
  await p.evaluate(()=>game.demo.frame(.02));
  await p.keyboard.press('Space');
  await p.mouse.move(520,300);await p.mouse.down();await p.mouse.move(585,322,{steps:5});await p.mouse.up();await p.mouse.wheel(0,135);
  await p.waitForFunction(()=>game.orbit.zoom!==1);
  const paused=await p.evaluate(()=>{
     const d=game.demo,t=d.tick,angle=game.camera.position.clone();d.frame(.05);
     return d.paused&&t===d.tick&&angle.distanceTo(game.camera.position)>1
  });
  assert.equal(paused,true);
  await p.locator('[data-act="nuDemo:rate"]').click();
  assert.equal(await p.evaluate(()=>game.demo.rate),1);
  await p.locator('[data-act="nuDemo:rate"]').click();
  assert.equal(await p.evaluate(()=>game.demo.rate),.25);
  await p.locator('[data-act="nuDemo:reset"]').click();
  assert.equal(await p.evaluate(()=>game.orbit.yaw===0&&game.orbit.pitch===0&&game.orbit.zoom===1),true);
  const results=[];
  for(let i=0;i<6;i++){
    await p.keyboard.press(String(i+1));
    results.push(await p.evaluate(i=>{
       const g=game,d=g.demo,a=g.sim.player;
       if(d.index!==i||d.paused)throw Error('Take did not start');
       d.rate=1;
       let maxGripError=0,gripSamples=0,minY=Infinity,peak=0,hits=0,open=0,folded=false,skew=0,barrel=0;
       const active=new Set(),drain=g.sim.drain.bind(g.sim);
       g.sim.drain=()=>{const es=drain();for(const e of es)if(e.type==='damage'&&e.a===a)hits++;return es};
       // Reconstruct the lowest point from real GPU instance matrices.
       const v=a.p.clone(),matrix=g.rig.root.matrix.clone();
       const sample=()=>{
          const r=g.fx.rigs.get(a.key).rig,m=r.motion;
          for(const [name,action] of Object.entries(m.layers))if(action.getEffectiveWeight()>.02)active.add(name);
          if(!r.root.matrixWorld.elements.every(Number.isFinite))throw Error('NaN transform');
          if(!m.batches.some(b=>b.links.length===6)||!m.batches.some(b=>b.links.length===12))throw Error('Stale fin geometry');
          const disp=m.nodes.barrel.position.distanceTo(m.rest.get('barrel').position);
          barrel=Math.max(disp,barrel);
          const away=a.nodes.filter(n=>n.state!=='dock'&&n.time>=0).length;
          peak=Math.max(peak,away);
          open=Math.max(open,m.nodes.leafA0.quaternion.angleTo(m.rest.get('leafA0').quaternion));
          if(peak===6&&away===0&&m.nodes.leafA0.quaternion.angleTo(m.rest.get('leafA0').quaternion)<.001)folded=true;
          if(i===3&&a.field>0){
             for(const {mesh,links} of m.batches){
                for(let j=0;j<links.length;j++){
                   const p=mesh.geometry.attributes.position;
                   mesh.getMatrixAt(j,matrix);matrix.premultiply(mesh.matrixWorld);
                   links[j].updateWorldMatrix(true,false);
                   for(let k=0;k<16;k++)skew=Math.max(skew,Math.abs(links[j].matrixWorld.elements[k]-matrix.elements[k]));
                   if(matrix.elements[13]>4)continue;
                   for(let k=0;k<p.count;k++)minY=Math.min(minY,v.fromBufferAttribute(p,k).applyMatrix4(matrix).y)
                }
             }
          }
          if(i===5&&a.act?.support&&a.act.t>1.46&&a.act.t<2){
             maxGripError=Math.max(maxGripError,r.grip.getWorldPosition(v).distanceTo(r.arms[0].wrist.getWorldPosition(a.p.clone())));gripSamples++
          }
       };
       while(d.index===i&&d.tick<d.takes[i].frames+5){d.frame(1/30+1e-8);if(d.index===i)sample()}
       if(d.index!==(i+1)%d.takes.length)throw Error('Loop failed');
       return {active:[...active],hits,damage:a.dealt,deflects:a.deflects,peak,open,folded,barrel,minY:Number.isFinite(minY)?minY:null,skew,maxGripError,gripSamples}
    },i))
  }
  console.log('replays',JSON.stringify(results));
  assert.ok(results[0].barrel>.01&&results[0].hits>=1);
  assert.equal(results[1].hits,3);
  assert.equal(results[2].peak,6);assert.ok(results[2].open>.14&&results[2].hits>=6);
  assert.ok(results[3].minY!==null&&results[3].minY>-.025&&results[3].skew<.0001);
  assert.equal(results[3].deflects,4);assert.equal(results[3].folded,true);
  assert.ok(results[4].damage>0);
  assert.ok(results[5].hits>=10&&results[5].gripSamples>=10&&results[5].maxGripError<.04);
  await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>JSON.stringify(game.cfg)),original);
  await p.waitForSelector('[data-act="nuDemo:start"]');
  const extra=await p.evaluate(()=>{
    const g=game;
    g.s.intro=false;
    const active=new Set();
    const advance=(n,input)=>{
       g.input.read=()=>input;
       for(let j=0;j<n;j++){
          g.updateSim(1/60);
          const m=g.fx.rigs.get(g.sim.player.key).rig.motion;
          for(const [name,action] of Object.entries(m.layers))if(action.getEffectiveWeight()>.02)active.add(name)
       }
    };
    g.cfg={mode:3,slot:3,enemy:1,map:2,diff:1};
    for(const z of [-1,1]){
       g.start();g.sim.cd=0;
       const a=g.sim.player;a.target.p.z=-9;
       advance(18,{melee:true,z})
    }
    g.start();g.sim.cd=0;
    advance(18,{up:true});advance(60,{down:true});advance(8,{block:true});advance(23,{});
    const a=g.sim.player;g.sim.shoot(a.target,a,36,a.target.st);advance(36,{});
    g.cfg={mode:1,slot:3,enemy:3,ally:3,other:3,map:2,diff:1};g.start();g.sim.cd=0;
    advance(2,{});
    const rigs=g.sim.actors.map(a=>g.fx.rigs.get(a.key).rig);
    const count=key=>new Set(rigs.map(key)).size;
    return {active:[...active],mixers:count(r=>r.motion.mixer),flash:count(r=>r.motion.material),
        buffers:count(r=>r.motion.batches[0].mesh.geometry),matrices:count(r=>r.motion.batches[0].mesh.instanceMatrix)}
  });
  console.log('actions + 2v2',extra);
  assert.equal(extra.mixers,4);assert.equal(extra.flash,4);assert.equal(extra.buffers,1);assert.equal(extra.matrices,4);
  const exercised=new Set([...extra.active,...results.flatMap(r=>r.active),'Unfold']);
  assert.deepEqual(names.filter(name=>!exercised.has(name)),[]);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log('Hi-ν offline WebGL verification passed')
}finally{await browser.close()}
