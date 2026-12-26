import {start} from './base.mjs';
import {modules,inventory,stock,recommendations,used,kitLabel} from '../src/modules.js';
import {units} from '../src/common.js';
import assert from 'node:assert/strict';
const {browser,page,path}=await start(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(30000);
const wait=async fn=>page.waitForFunction(fn);
const act=action=>page.locator('[data-act="'+action+'"]').first().click();
const click=k=>act('mx:'+k);
const set=async code=>{await page.locator('#mx-code').fill(code);await click('import')};
const get=()=>page.inputValue('#mx-code');
const shoot=async key=>page.keyboard.press(String(key+6));
const shot=async name=>page.screenshot({path:'shots/mx-'+name+'.jpg',type:'jpeg',quality:94,animations:'disabled'});
const ready=async()=>wait(()=>window.game&&!game.restoring);
try{
 await page.addInitScript(()=>{
   localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:1,volume:0,music:0,shake:0,intro:false}))
 });
 await page.goto(path+'?unit=hinu');
 await ready();await page.keyboard.press('b');await page.locator('#mx-frame').waitFor();
 assert.equal(await get(),'MX1-'+stock);
 assert.equal(await page.locator('[data-item]').count(),inventory.filter(d=>d.auto).length);
 for(const [width,height] of [[1920,1080],[1280,800],[1280,720],[1024,640],[1366,768],[1600,900]]){
    await page.setViewportSize({width,height});
    const overflow=await page.evaluate(()=>{
       const all=[...document.querySelectorAll('.mx-card,.mx-sock,.mx-head,.mx-code,#mx-spec,.mx-view footer,.mx-tabs,.mx-bench,.mx-row')];
       return all.filter(node=>{
          const r=node.getBoundingClientRect();
          return node.scrollWidth>node.clientWidth+2||r.right>innerWidth+.5||r.bottom>innerHeight+1||r.left<-.5||r.height<20
       }).map(el=>[el.className,el.scrollWidth,el.clientWidth,el.getBoundingClientRect().toJSON()])
    });
    assert.deepEqual(overflow,[],width+' × '+height+' '+JSON.stringify(overflow))
 }
 await click('filter:manual');
 assert.equal(await page.locator('[data-item]').count(),inventory.filter(d=>!d.auto).length);
 for(const id of ['A','B','G'])await click('equip:'+id);
 assert.equal(await get(),'MX1-AB0');assert.match(await page.locator('#mx-notice').innerText(),/超过预算/);
 await click('equip:H');assert.equal(await get(),'MX1-ABH');
 await click('slot:1');await click('equip:A');assert.equal(await get(),'MX1-BAH');
 await click('remove:1');assert.equal(await get(),'MX1-B0H');
 await set('AA0');assert.match(await page.locator('#mx-notice').innerText(),/一次/);
 await set('MX1-JAM');await click('plan:1');await click('preset:0');assert.equal(await get(),'MX1-BIK');
 await wait(()=>game.pods?.code==='BIK');await page.mouse.move(0,0);await shot('hangar');
 await click('inspect');
 for(const {id,name} of inventory){
   if(id==='M')await click('filter:free');
   await page.locator('[data-item="'+id+'"]').hover();
   await page.waitForFunction(id=>game.loadout.inspection?.id===id,id);
   assert.match(await page.innerText('#mx-spec'),new RegExp(name));
   if(id==='C')await shot('inspect')
 }
 await click('inspect');await click('plan:2');await set('mx1-dce');
 assert.equal(await get(),'MX1-DCE');await click('trial');
 await wait(()=>game.sim?.training&&game.fx?.rigs?.get(1)?.pods);
 assert.equal(await page.evaluate(()=>game.sim.player.rack.code),'DCE');
 await click('drill:3');await wait(()=>game.sim.actors.length===4&&game.sim.t>.15);
 await shoot(1);await wait(()=>game.sim.actors.slice(1).every(a=>a.received>0));await shot('chain');
 await click('drill:0');await wait(()=>game.sim.actors.length===2&&game.sim.t>.15);
 await shoot(3);await wait(()=>game.sim.player.weaponDamage['伏击雷']>0);
 await click('drill:2');await wait(()=>game.sim.t>.07&&game.sim.actors[1].received===0);
 await shoot(2);await wait(()=>game.sim.player.weaponDamage['熔穿重矛']>0);
 await click('drill:1');await wait(()=>game.sim.t>.1);
 await page.keyboard.press('j');await wait(()=>game.sim.player.shots>0);
 await page.keyboard.press('k');await wait(()=>game.sim.player.attackNum>0||game.sim.player.act?.kind==='slash');
 await page.keyboard.press('Escape');await page.locator('#mx-spec').waitFor();
 assert.equal(await get(),'MX1-DCE');
 assert.equal(await page.evaluate(()=>game.loadout.code(3)),'000');
 assert.equal(await page.evaluate(()=>game.cfg.mode),0);
 await click('apply');await wait(()=>!game.ui.modal&&game.pods?.code==='DCE');
 await page.reload();await ready();
 assert.deepEqual(await page.evaluate(()=>game.loadout.data[3]),{index:2,codes:['JAM','BIK','DCE']});
 await act('outfit');await set('EAF');
 await click('trial');await wait(()=>game.sim?.training&&game.sim.t>.2);
 await shoot(1);await shoot(2);await wait(()=>game.sim.player.weaponDamage['伏击雷']>0);
 await shoot(3);await wait(()=>game.sim.player.weaponDamage['潮汐井']>0);await shot('trap');
 await page.keyboard.press('Escape');await page.keyboard.press('Escape');
 await act('slot:1');assert.equal(await page.evaluate(()=>game.loadout.code(1)),'000');
 await act('outfit');await click('filter:manual');await click('preset:0');await page.keyboard.press('Escape');
 assert.equal(await page.evaluate(()=>game.loadout.code(1)),'000');
 await act('slot:3');await act('start');
 await wait(()=>game.sim?.player?.rack?.code==='DCE'&&game.fx.rigs.get(1)?.pods);
 await page.keyboard.press('Escape');await act('hangar');await wait(()=>game.screen==='home');
 await act('match:enemy');await act('config:blue:2');await act('config:red:2');
 for(const key of ['enemy','ally','other']){
   await page.selectOption('[data-fit="'+key+'"]','3');await page.locator('[data-fit="fit_'+key+'"]').selectOption(key==='enemy'?'3':key==='ally'?'4':'2')
 }
 await shot('cpu');
 await page.locator('.matcher footer [data-act="close"]').click();await act('start');
 await wait(()=>game.sim?.t>.1&&game.sim.actors.length===4);
 assert.deepEqual(await page.evaluate(()=>game.sim.actors.map(a=>a.rack?.code)),['DCE','JAM','BIK','BIK']);
 await page.keyboard.press('Escape');await act('hangar');await wait(()=>game.screen==='home');
 await act('match:mode');await act('watch');await act('watch:ffa');
 const seats=['slot','enemy','ally','other'];
 for(const [j,seat] of seats.entries()){
   await page.locator('select[data-watch="'+seat+'"]').selectOption('3');
   await page.locator('select[data-watch="fit_'+seat+'"]').selectOption(String([3,4,5,0][j]))
 }
 await shot('watch');
 await act('playWatch');await wait(()=>game.sim?.watching&&game.sim.t>.4);
 assert.deepEqual(await page.evaluate(()=>game.sim.actors.map(a=>a.rack?.code||'000')),['JAM','BIK','DCE','000']);
 await wait(()=>game.sim.actors.some(a=>a.rack?.cells.some(m=>m?.cd>0)));
 await page.keyboard.press('2');await shot('ffa');
 await act('pause');await act('hangar');await wait(()=>game.screen==='home');
 await page.goto(path+'?view=loadout&frame=5&kit=MX1-MNO');await ready();
 assert.equal(await get(),'MX1-MNO');assert.equal(await page.inputValue('#mx-frame'),'5');
 assert.equal(await page.evaluate(()=>game.loadout.code(5)),'000');
 for(const i of units.keys()){
   await page.locator('#mx-frame').selectOption(String(i));await click('filter:manual');await click('preset:0');
   await page.waitForFunction(code=>game.pods?.code===code,recommendations[i][1]);
   await click('rear');await page.mouse.move(0,0);await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
   assert.equal(await page.evaluate(()=>game.pods.items.filter(p=>p?.link.visible).length),recommendations[i][1].replaceAll('0','').length);
   if(i===3||i===6)await shot('rear'+i);
   await click('reset')
 }
 // Keep a manual weapon in socket 1 regardless of the last frame's default.
 // Some default loadouts consist entirely of passive equipment.
 await set('MX1-JAM');
 await click('apply');
 for(const mode of [0,1,3,6]){
    await page.evaluate(mode=>{game.cfg.mode=mode;game.start()},mode);
    await wait(()=>game.sim?.t>.15&&game.fx?.rigs?.get(1)?.pods);
    assert.equal(await page.evaluate(()=>game.sim.player.rack.code),'JAM');
    await page.keyboard.press('7');await wait(()=>game.sim.player.rack.cells[0].cd>0);
    await page.evaluate(()=>game.home())
 }
 await page.goto(path+'?view=loadout&frame=3&kit=MX1-QTU');await ready();
 assert.equal(await get(),'MX1-QTU');
 await click('trial');await wait(()=>game.sim?.training&&game.sim?.player?.rack?.code==='QTU');
 await click('drill:2');await wait(()=>game.sim.t>.1);
 await page.keyboard.press('j');await wait(()=>game.sim.player.weaponDamage['伴射翼炮']>0);
 await shot('handsfree');
 assert.deepEqual(errors,[]);
 console.log('PASS MX browser: layouts, budgets, three presets, 3D inspection, drills, swapping, trial return, persistence, CPU, local modes and hands-free follow-up')
}catch(e){
 await shot('error');console.error(await page.evaluate(()=>[window.game?.screen,window.game?.ui?.modal,window.game?.sim?.t,window.game?.sim?.player?.rack?.code,document.body.innerText.slice(0,416)]).catch(()=>null));throw e
}finally{await browser.close()}
