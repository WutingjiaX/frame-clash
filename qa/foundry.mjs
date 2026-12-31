import {start} from './base.mjs';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {inventory} from '../src/modules.js';
import {makeCover} from '../src/layout.js';

const table=new Map(),dir='assets/foundry/';
let meshCount=0,triangles=0,clips=0;
const bytes=path=>readFileSync(path);
function inspect(kit,path){
 const data=gunzipSync(bytes(path));
 assert.equal(data.toString('ascii',0,4),'glTF');
 assert.equal(data.readUInt32LE(8),data.length);
 const doc=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
 const startTriangles=triangles;
 const meshes=new Set(doc.nodes.filter(n=>n.mesh!==undefined).map(n=>n.name));
 for(const mesh of doc.meshes)for(const p of mesh.primitives){
    for(const field of ['POSITION','NORMAL','COLOR_0'])assert.ok(Number.isInteger(p.attributes[field]),kit+' '+field);
    const pos=doc.accessors[p.attributes.POSITION];
    assert.ok(pos.min.every(Number.isFinite)&&pos.max.every(Number.isFinite),kit+' bad extent');
    triangles+=doc.accessors[p.indices].count/3
 }
 const actions=doc.animations||[];
 assert.equal(new Set(actions.map(a=>a.name)).size,actions.length);
 if(kit==='zeta'){
    const roots=doc.scenes[doc.scene??0].nodes.map(i=>doc.nodes[i]);
    for(const [form,core,pairs] of [
       ['MS',['Head','Neck','Cockpit','Hip','Stabilizer'],['Pauldron','Bicep','Forearm','Fist','Thigh','Shin','Foot','Binder']],
       ['WR',['FoldedHull','Nose','DorsalFin'],['Airfoil','Pod','Nozzle']]
    ]){
       const root=roots.find(n=>n.name===form);
       assert.ok(root?.children?.length,'Missing Zeta '+form);
       const parts=new Set(root.children.map(i=>doc.nodes[i]).filter(n=>n.mesh!=null).map(n=>n.name));
       for(const key of [...core,...pairs.flatMap(k=>[k+'.L',k+'.R'])])
          assert.ok(parts.has(key),form+' missing '+key);
    }
 }
 if(kit==='freedom'){
    assert.ok(triangles-startTriangles>=500000);
    const head=doc.nodes.findIndex(n=>n.name==='head');
    assert.ok(head>=0&&doc.nodes.find(n=>n.name==='chest').children.includes(head));
    const parts=doc.meshes[doc.nodes[head].mesh].primitives;
    const finishes=new Set(parts.map(p=>doc.materials[p.material].name));
    for(const paint of ['porcelain','poppy','sun','honey','glass','gap'])assert.ok(finishes.has(paint),'Missing X20A helmet finish '+paint);
    assert.ok(parts.reduce((count,p)=>count+doc.accessors[p.indices].count/3,0)>=40000);
    for(const side of ['R','L']){
       for(const k of ['rail','extension','rifle','slide','forearm','shin'])assert.ok(meshes.has(k+side));
       for(let i=0;i<4;i++)assert.ok(meshes.has('dragoon'+side+i)&&meshes.has('wing'+side+i))
    }
 }
 if(kit==='pilot_30th'){
    assert.ok(triangles-startTriangles>=10*45868,'30th mesh density regressed');
    for(const key of ['cannon','chamber','secondaryL','secondaryR','head','handR','handL'])
       assert.ok(meshes.has(key),'Missing 30th link '+key);
    for(const end of ['L','R'])for(const blade of ['High','Outer','Low'])
       assert.ok(meshes.has('petal'+blade+end),'Missing 30th wheel plate')
 }
 if(kit==='cockpit'){
    const sockets=new Map(doc.nodes.map(n=>[n.name,n]));
    for(const mesh of ['FlightDeck','Release','Suit','Sleeve','StickL','StickR','Panorama']){
       assert.ok(meshes.has(mesh),mesh)
    }
    for(const name of ['WristL','WristR','ElbowL','ElbowR','Power','Navigation','Ordnance','Climb','Charge']){
       assert.ok(sockets.has(name),name)
    }
    const labels=doc.nodes.filter(o=>o.name.startsWith('Print'));
    assert.equal(labels.length,6);
    const sphere=doc.meshes[sockets.get('Panorama').mesh].primitives[0];
    const extent=doc.accessors[sphere.attributes.POSITION];
    for(const i of [0,1,2]){
       assert.ok(Math.abs(extent.max[i]-2.18)<.001&&Math.abs(extent.min[i]+2.18)<.001,'incomplete sphere axis '+i)
    }
    assert.ok(labels.every(o=>o.scale[0]>0&&o.scale[1]>0))
 }
 if(kit==='chronicle'){
    for(const name of ['Forest','Palm','Chute','Sluice','Gantry','Signal','Highrise','Assembly','Battery','Remote',
       'Inductor','Repeater','Lifeboat','Bastille','Pontoon','Mirror','Habitat','Emitter','Mantle','Shrapnel','Bridge','Aerial','Bulkhead','Rails'])
       assert.ok(meshes.has(name),'Missing chronicle mesh '+name)
 }
 if(kit==='odessa'){
    for(const part of ['Freighter','Raft','Command','Courier','Booster','Cap','Refinery','Barrier','Derrick','Stacks'])
       assert.ok(meshes.has(part),'Missing Odessa asset '+part)
 }
 if(kit==='modules'){
    for(const {id} of inventory){
       const root='MX'+id;
       assert.ok(meshes.has(root)&&meshes.has(root+'Slide'));
       assert.ok(doc.nodes.some(o=>o.name===root+'Muzzle'));
       for(const name of ['Deploy'+id,'Kick'+id])assert.ok(actions.some(a=>a.name===name),name)
    }
    for(const name of ['Damper','Coupler','Flux','Clevis'])assert.ok(meshes.has(name));
    assert.ok(bytes(dir+'modules.webp').length>12000)
 }
 const expected=kit.startsWith('pilot_')?13:kit==='clerk'?5:kit==='hi-nu'?15:0;
 assert.ok(actions.length>=expected);
 for(const a of actions)for(const v of a.samplers){
    const input=doc.accessors[v.input];
    assert.ok(input.count>=2&&input.min[0]>=0&&input.max[0]>0,kit+' '+a.name)
 }
 table.set(kit,meshes);meshCount+=doc.meshes.length;clips+=actions.length
}
const coating=gunzipSync(bytes(dir+'coating.rgba.gz'));
const probes=gunzipSync(bytes(dir+'light.rgbm.gz'));
assert.equal(coating.length,512*512*4);
assert.ok(bytes('art/foundry/scenes/coating.blend').length>10000);
const span=384*192*4;
assert.equal(probes.length,6*span);
for(let i=0;i<6;i++){
 const view=probes.subarray(i*span,(i+1)*span);
 assert.ok(view.some((v,j)=>j%4===3&&v>32),'Missing environment '+i)
}
inspect('hi-nu','assets/hi-nu.glb.gz');
for(const file of readdirSync(dir).filter(s=>s.endsWith('.glb.gz'))){
 const kit=file.slice(0,-7);
 assert.ok(bytes('art/foundry/scenes/'+kit+'.blend').length>10000);
 inspect(kit,dir+file)
}
const worlds=JSON.parse(bytes(dir+'sites.json'));
for(const [i,site] of ['tidal','ember','relay','orbital','defense'].entries()){
 const data=worlds[site];assert.ok(bytes('art/foundry/scenes/'+site+'.blend').length>10000);
 assert.equal(data.cover.length,i===4?0:makeCover(i).length);
 for(const [kit,key] of data.cover)assert.ok(table.get(kit)?.has(key),site+' '+key);
 for(const [kit,key,parent,,poses] of data.batches){
    assert.ok(table.get(kit)?.has(key),site+' '+key);
    if(parent)assert.ok(data.pivots[parent]);
    for(const vec of poses){
      assert.equal(vec.length,10);assert.ok(vec.every(Number.isFinite));
      assert.ok(Math.abs(Math.hypot(...vec.slice(3,7))-1)<.00001);
      assert.ok(Math.min(...vec.slice(7))>0)
    }
 }
}
console.log('Libraries',{kits:table.size,meshCount,triangles,clips,sites:Object.keys(worlds).length});
if(process.argv.includes('--data'))process.exit(0);

const {browser,page,path}=await start(1180,670),issues=[];
page.on('console',m=>{if(m.type()==='error'||/shader error|备用机体|NaN/i.test(m.text()))issues.push(m.text())});
page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url())});
page.on('pageerror',e=>issues.push(e.message));
try{
 await page.context().setOffline(true);
 await page.goto(path);await page.waitForFunction(()=>window.game&&!game.restoring);
 await page.evaluate(()=>{cancelAnimationFrame(game.raf);game.stepping=true;game.s.intro=false;game.s.volume=0;game.input.read=()=>({})});
 let covers=0;
 for(const [map,slot] of [[0,0],[1,1],[2,2],[3,3],[0,4],[1,5],[2,6],[3,6],[0,7],[3,8],[1,9],[2,10]]){
   const result=await page.evaluate(([map,slot])=>{
      const g=game;
      g.cfg={slot,mode:3,map,enemy:(slot+1)%11,diff:1};g.start();g.sim.cd=0;
      const sim=g.sim,a=sim.player,gl=g.renderer.getContext();
      for(let j=0;j<3;j++)g.updateSim(1/60);
      const rig=g.fx.rigs.get(a.key).rig;
      const directPose=rig.viewfinder||rig.shell;
      if(!directPose&&!(rig.motion||rig.studio||rig.clips))throw Error('Missing animation controller '+slot);
      const links=[];
      rig.root.traverse(o=>{
         if(o.isMesh&&o.geometry?.attributes.finish)links.push(o.name);
         if(!o.matrixWorld.elements.every(Number.isFinite))throw Error('Invalid link '+o.name)
      });
      if(links.length<12)throw Error('Incomplete rig '+slot+' '+links);
      let error=0;
      if(map<3)for(const c of sim.cover){
         const root=g.land.objects[c.id],shell=root.children[0];
         const box=shell.geometry.boundingBox.clone().applyMatrix4(shell.matrixWorld);
         error=Math.max(error,Math.abs(box.min.x-c.left),Math.abs(box.max.x-c.right),Math.abs(box.min.y),
           Math.abs(box.max.y-c.h),Math.abs(box.min.z-c.near),Math.abs(box.max.z-c.far))
      }
      if(error>.002)throw Error('Server cover mismatch '+error);
      const out={map,slot,links:links.length,error,covers:map<3?sim.cover.length:0};
      if(map<3&&slot===map){
         const c=sim.cover.filter(c=>c.breakable).sort((a,b)=>a.h-b.h)[0];
         sim.damageCover(c,c.hp+1,a.p,a);
         for(const event of sim.drain())g.battleEvent(event);
         const fx=g.fx;
         for(let j=0;j<20;j++)fx.update(sim,g.camera,1/60);
         out.shrapnel=fx.salvage.scraps.length;
         if(g.land.objects[c.id].visible||out.shrapnel<7)throw Error('Missing breakaway');
         const cam=g.camera;
         cam.position.set(c.x+13,9,c.z+23);cam.lookAt(c.x,4,c.z);
         cam.updateMatrixWorld();g.land.update(cam,a.p,1.7);g.renderBattle(.016);
         if(map===0)out.shot=g.renderer.domElement.toDataURL('image/jpeg',.94).split(',')[1];
         for(let j=0;j<120;j++)fx.salvage.draw(fx,1/60);
         out.bounces=fx.salvage.scraps.filter(a=>a.steps>0).length;
         if(!out.bounces)throw Error('No ground response')
      }else if(map===3){
         const ship=sim.fleet.units[0],fx=g.fx;
         fx.event({type:'fleetKill',ship:true,pos:ship.p,velocity:ship.v});
         const chunk=fx.salvage.scraps.at(-1),v=chunk.velocity.clone(),p=chunk.p.clone();
         for(let j=0;j<30;j++)fx.salvage.draw(fx,1/60);
         out.drift=chunk.p.distanceTo(p.addScaledVector(v,.5));
         if(out.drift>.001||chunk.steps)throw Error('Invalid orbital momentum')
      }
      if(gl.getError()!==gl.NO_ERROR)throw Error('Invalid WebGL state');
      return out
   },[map,slot]);
   covers+=slot===map&&map<3?result.covers:0;
   if(result.shot){writeFileSync('shots/foundry-collapse.jpg',Buffer.from(result.shot,'base64'));delete result.shot}
   console.log(JSON.stringify(result))
 }
 assert.equal(covers,36);assert.deepEqual(issues,[]);
 console.log('All eleven rigs, four arenas, 36 collision volumes, fracture and orbit passed offline.')
}finally{await browser.close()}
