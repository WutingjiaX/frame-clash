import {start} from './base.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {page:p,browser,path}=await start(1250,780);
const click=(v)=>p.locator('button[data-act="'+v+'"]').first().click({timeout:15000});
const send=files=>p.setInputFiles('#modelFiles',files.map(t=>'qa/fixtures/'+t));
const shot=async key=>{
 await p.evaluate(()=>{if(game.screen==='home'&&game.stepping)game.renderLobby(1/60)});
 return p.screenshot({path:'shots/'+key+'.png'})
};
let err=[],req=[];
p.on('pageerror',e=>err.push(e.message));p.on('request',r=>{if(/^https?:/i.test(r.url()))req.push(r.url())});
try{
 await p.context().setOffline(true);
 await p.addInitScript(()=>{localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:0,volume:0}))});
 const quietHangar=()=>p.evaluate(()=>{cancelAnimationFrame(game.raf);game.stepping=true});
 await p.goto(path+'?view=arsenal');await p.waitForSelector('.work-panel');
 await quietHangar();
 assert.ok(await p.locator('[data-act="workSection:space"]').isDisabled());
 await click('workView:back');await click('preview');assert.ok(await p.evaluate(()=>game.testing&&game.orbit.yaw===Math.PI));await click('preview');
 await click('tryModel');await p.waitForFunction(()=>game.draft?.src.name==='校准训练机');
 let last=null;
 for(const f of [['rigged.glb'],['compressed.glb'],['static.glb'],['solid.obj'],['packed.zip'],['scene.gltf','scene.bin']]){
     await send(f);let name=f[0].split('.')[0];
     await p.waitForFunction(n=>game.draft?.src.name===n,name,{timeout:4000});
     const r=await p.evaluate(()=>({faces:game.draft.src.faces,rig:game.draft.avatar.rigType,status:game.draft.src.warnings,items:game.draft.avatar.items.length,mount:game.rig.extMeshes?.length}));
     assert.equal(r.faces,180);assert.equal(r.items,r.mount);assert.equal(r.status.length,0);
     if(['rigged','compressed'].includes(name))assert.ok(r.rig.includes('源骨骼'));
     console.log(name,r);last=name;
 }
 await click('workSection:rig');await click('cal:binding:2');await p.waitForFunction(()=>game.draft.avatar.rigType==='整机跟随');
 await click('cal:rest:2');await click('toggleGuns');await click('workSection:space');await click('cal:up:1');await click('cal:turn:1');
 await click('compareModel');assert.ok(await p.locator('[data-act="saveModel"]').isDisabled());
 assert.ok(await p.evaluate(()=>!game.rig.custom&&game.draft.opts.turn===1));await click('compareModel');
 assert.ok(await p.evaluate(()=>!!game.rig.custom));
 await click('preview');await p.waitForTimeout(291);await shot('cal-group');
 const files=['rigged.glb','static.glb','compressed.glb'];
 await send(files);await click('assign:0:2');await p.waitForTimeout(320);await shot('group');
 assert.deepEqual(await p.evaluate(()=>game.batch.map(b=>b.slot)),[2,1,0]);
 await click('equipGroup');await p.waitForFunction(()=>game.models[0]&&game.models[1]&&game.models[2]&&!game.ui.modal);
 const check=async()=>assert.deepEqual(await p.evaluate(()=>[0,1,2].map(i=>game.models[i].name)),['compressed','static','rigged']);
 await check();await p.waitForTimeout(700);await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring&&game.models[0]&&game.models[1]&&game.models[2]);await quietHangar();await check();
 await click('slot:0');await click('model');await p.setViewportSize({width:390,height:740});await click('workSection:space');
 const panel=await p.locator('.work-panel').boundingBox(),tools=await p.locator('.work-tools').boundingBox();
 assert.ok(panel.y>250&&tools.y>0&&tools.y+tools.height<=panel.y&&tools.x>=0&&tools.x+tools.width<=390);
 await click('cal:turn:2');assert.equal(await p.locator('#work-status').innerText(),'1 项未保存');
 await shot('workshop-portrait');
 await click('workView:side');await click('compareModel');await click('compareModel');await p.keyboard.press('Escape');
 assert.equal(await p.evaluate(()=>game.models[0].options.turn),0);
 await p.setViewportSize({width:1250,height:780});await click('model');await click('workSection:space');await click('cal:turn:1');await click('saveModel');
 await p.waitForFunction(()=>!game.ui.modal&&game.models[0].options.turn===1);
 await click('model');await p.setInputFiles('#modelFiles',[{name:'invalid.glb',mimeType:'model/gltf-binary',buffer:Buffer.from('{"broken":true}')},{name:'test.glb',mimeType:'model/gltf-binary',buffer:fs.readFileSync('qa/fixtures/static.glb')}]);
 await click('equipGroup');await p.waitForFunction(()=>!game.applyingGroup&&document.querySelector('#toast').textContent.includes('无法导入'));
 await click('close');await check();
 await click('match:mode');await click('config:blue:2');await click('config:red:2');await click('close');
 // Exercise three unrelated imported meshes as well as a duplicate
 // chassis. Fitting a kit must not rewrite or displace a local model.
 await click('outfit');await p.fill('#mx-code','MX1-BIK');await click('mx:import');await click('mx:apply');
 await click('match:enemy');await p.selectOption('[data-fit="fit_enemy"]','2');
 await p.selectOption('[data-fit="fit_ally"]','2');await p.selectOption('[data-fit="fit_other"]','2');
 await click('close');
 await click('start');await p.evaluate(()=>{game.stepping=false;game.raf=requestAnimationFrame(now=>game.frame(now))});await p.keyboard.press('Enter');await p.waitForFunction(()=>game.sim.cd===0&&game.sim.t>0);await p.keyboard.press('7');await p.keyboard.down('j');await p.keyboard.down('Space');
 await p.waitForTimeout(740);await p.keyboard.up('Space');await p.keyboard.up('j');await shot('multi-battle');
 const count=await p.evaluate(()=>Array.from(game.fx.rigs.values()).filter(m=>m.rig.custom).length);assert.equal(count,4);
 const fitted=await p.evaluate(()=>[game.sim.player.rack.code,game.sim.player.rack.cells[0].cd>0,...Array.from(game.fx.rigs.values(),rec=>{
   const list=rec.pods.items.filter(Boolean);
   return list.length>0&&list.every(p=>p.hardware.visible&&p.link.visible&&p.link.position.toArray().every(Number.isFinite))
 })]);
 assert.deepEqual(fitted,['BIK',true,true,true,true,true]);
 await p.keyboard.press('Escape');await p.setViewportSize({width:1130,height:679});await p.waitForTimeout(213);await shot('paused-resize');
 await click('hangar');
 for(const i of [0,1,2]){await click('slot:'+i);await click('model');await click('detach')}
 await p.waitForTimeout(220);await p.reload();await p.waitForFunction(()=>window.ready);await p.waitForTimeout(445);
 assert.deepEqual(await p.evaluate(()=>Object.keys(game.models)),[]);
 console.log({err,req});assert.deepEqual(err,[]);assert.deepEqual(req,[]);
}finally{await browser.close()}
