import {start} from './base.mjs';
import {pilot} from './rogue-balance.mjs';
import assert from 'node:assert/strict';
const {browser,page,path}=await start(1280,800);
const errors=[];
const check=p=>p.on('pageerror',err=>{console.error(err.stack);errors.push(err.message)});
const act=(p,action)=>p.locator('[data-act="'+action+'"]').first();
const snap=async(p,name)=>{
 await p.waitForTimeout(225);
 await p.screenshot({path:'shots/rg-'+name+'.jpg',quality:90})
};
async function load(p,url=''){
 check(p);p.setDefaultTimeout(15000);p.setDefaultNavigationTimeout(45000);await p.goto(path+url);
 await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(()=>{game.stepping=true;cancelAnimationFrame(game.raf);game.s.intro=false;game.s.volume=0});
}
const step=p=>p.evaluate(()=>game.updateSim(.04));
const wipe=async p=>{
 await p.evaluate(()=>{
    const s=game.sim;
    for(const b of s.living(1))s.damage(s.player,b,1e6,'bolt',b.p.clone(),false,null,true);
    s.halt=0;game.updateSim(.04);
    if(s.phase!=='draft'||game.ui.modal)throw new Error('Missing final hit freeze');
    for(let i=0;i<11&&!game.ui.modal;i++)game.updateSim(.1)
 });
 assert.equal(await p.evaluate(()=>game.ui.modal),'draft');
 assert.equal(await p.locator('.rg-card').count(),3);
};
const wave=p=>p.evaluate(()=>game.sim.wave);
const click=async(p,action)=>act(p,action).click();
const fits=async(p,selectors)=>{
 const overflow=await p.evaluate(selectors=>[...document.querySelectorAll(selectors)].filter(e=>{
    const b=e.getBoundingClientRect();
    return b.width&&b.height&&(b.x<-.1||b.right>innerWidth+.1||e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2)
 }).map(e=>[e.className,e.textContent.slice(0,35),e.clientWidth,e.scrollWidth,e.clientHeight,e.scrollHeight]),selectors);
 assert.deepEqual(overflow,[])
};
try{
 await load(page,'?mode=rogue&run=7-3-3-1');
 assert.deepEqual(await page.evaluate(()=>[game.cfg.mode,game.cfg.slot,game.cfg.map,game.cfg.diff]),[5,3,3,1]);
 await snap(page,'home');
 await click(page,'rogue');
 assert.equal(await page.locator('.matcher .mode-grid .chosen').innerText().then(t=>t.includes('肉鸽')),true);
 await snap(page,'match');
 const input=page.locator('#rg-seed');
 assert.equal(await input.inputValue(),'7');
 await input.fill('51');await click(page,'config:diff:1');assert.equal(await input.inputValue(),'51');
 await input.fill('');assert.equal(await page.evaluate(()=>game.runSeed),undefined);
 await input.fill('7');await input.press('Enter');
 await click(page,'start');await step(page);
 assert.equal(await page.evaluate(()=>game.sim.seed),7);
 await wipe(page);await snap(page,'draft');await fits(page,'.rg-card,.rg-effect,.rg-head,.rg-controls');
 const initial=await page.locator('.rg-card').allInnerTexts();
 await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>game.ui.modal),'pause');
 await page.keyboard.press('Escape');assert.deepEqual(await page.locator('.rg-card').allInnerTexts(),initial);
 await page.keyboard.press('1');
 assert.equal(await wave(page),2);
 await page.evaluate(()=>{
   game.input.read=()=>({sub:true,subHeld:true});
   for(let i=0;i<12;i++)game.updateSim(.09);
   game.input.read=()=>({})
 });
 await snap(page,'fins');
 assert.equal(await page.evaluate(()=>game.sim.wings.length),10);
 await wipe(page);
 await page.keyboard.press('r');assert.equal(await page.evaluate(()=>game.sim.rerolls),1);
 await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');assert.equal(await wave(page),3);
 await page.evaluate(()=>{
   game.sim.boss.hp=Math.floor(game.sim.boss.max*.45);game.sim.elapsed=4;
   game.updateSim(.04);game.updateSim(.09);game.updateSim(.08)
 });
 await snap(page,'boss');
 assert.equal(await page.evaluate(()=>game.sim.fields.length),3);
 await wipe(page);await snap(page,'loot');
 assert.equal(await page.locator('.rg-gold.rg-card').count(),2);
 for(let i=4;i<=9;i++){
    await page.locator('.rg-card').first().click();await step(page);assert.equal(await wave(page),i);await wipe(page)
 }
 await snap(page,'clear');await click(page,'rgBank');await step(page);await snap(page,'result');
 assert.equal(await page.evaluate(()=>game.sim.result.win),true);
 await click(page,'rgReplay');await wipe(page);
 assert.deepEqual(await page.locator('.rg-card').allInnerTexts(),initial);
 await page.keyboard.press('Escape');await click(page,'hangar');
 await click(page,'match:mode');await click(page,'config:mode:0');await page.locator('.matcher .actions button').click();
 await click(page,'start');await step(page);
 assert.equal(await page.evaluate(()=>!!game.sim.rogue),false);
 console.log('Desktop wave, boss, draft, settlement, replay and mode switch passed.');
 await page.close();
 const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 await load(phone,'?mode=rogue&run=7-5-2-1');
 await snap(phone,'phone');await act(phone,'rogue').tap();
 await snap(phone,'phone-match');
 await phone.locator('.matcher .actions button').tap();await act(phone,'start').tap();
 assert.ok(await phone.evaluate(()=>game.input.touch));await step(phone);
 await wipe(phone);await snap(phone,'phone-draft');await fits(phone,'.rg-card,.rg-effect,.rg-controls');
 // The 295px in-app viewport still needs three legible choices and a clear pause button.
 await phone.setViewportSize({width:295,height:510});
 await snap(phone,'compact');
 await fits(phone,'.rg-card,.rg-effect,.rg-head,.rg-vitals span,.rg-controls');
 assert.ok(await phone.evaluate(()=>document.querySelector('.rg-head h2').clientHeight<25));
 await phone.setViewportSize({width:390,height:844});
 await act(phone,'rgPick:signature').tap();
 await phone.evaluate(()=>{
   game.input.read=()=>({sub:true});
   for(let i=0;i<9;i++)game.updateSim(.09);
   game.input.read=()=>({})
 });
 await snap(phone,'office');
 await wipe(phone);await phone.setViewportSize({width:844,height:390});await snap(phone,'landscape');
 await fits(phone,'.rg-card,.rg-effect,.rg-controls');
 await act(phone,'rgRoll').tap();await phone.locator('.rg-card').last().tap();
 await phone.evaluate(()=>{game.sim.elapsed=4;game.updateSim(.08);game.updateSim(.07)});
 await snap(phone,'phone-boss');await wipe(phone);
 for(let i=4;i<=9;i++){await phone.locator('.rg-card').first().tap();await wipe(phone)}
 await snap(phone,'landscape-clear');
 await phone.setViewportSize({width:375,height:667});await snap(phone,'phone-clear');
 await phone.locator('.rg-card').first().tap();assert.equal(await wave(phone),10);
 await wipe(phone);await act(phone,'rgBank').tap();await step(phone);await snap(phone,'phone-result');
 assert.equal(await phone.evaluate(()=>game.sim.result.cleared),10);
 assert.deepEqual(errors,[]);
 console.log('Touch portrait / landscape, office support and endless passed.');
 await phone.close();
 // No damage shortcuts in this run. The render loop receives normal battle commands.
 const full=await browser.newPage({viewport:{width:1152,height:720}});
 await load(full,'?mode=rogue&run=7-3-3-1');
 await full.addScriptTag({content:`window.roguePilot=${pilot.toString()}`});
 await click(full,'start');
 await full.evaluate(()=>{
   let i=0;game.input.read=()=>window.roguePilot(game.sim,i++);
   window.maxFins=0
 });
 for(let i=1;i<=9;i++){
   const state=await full.evaluate(()=>{
      const s=game.sim;
      for(let n=0;n<1400&&s.phase==='fight';n++){
         game.updateSim(.1);
         const deployed=s.wings.filter(w=>w.type==='fin').length+s.player.nodes.filter(w=>w.state==='hunt').length;
         window.maxFins=Math.max(window.maxFins,deployed)
      }
      for(let i=0;i<11&&s.phase==='draft'&&!game.ui.modal;i++)game.updateSim(.1);
      return {phase:s.phase,wave:s.wave,t:+s.t.toFixed(1),hp:s.player.hp,maxFins:window.maxFins,choices:s.offer.map(c=>c.id)}
   });
   console.log('Live simulation',state.wave,state.t,state.hp,state.maxFins,state.choices);
   assert.equal(state.wave,i);assert.equal(state.phase,'draft');
   if(i===3||i===9)await snap(full,'run-'+i);
   if(i===9){assert.equal(state.maxFins,36);await click(full,'rgBank');await step(full);break}
   const id=['signature','orbit','rage','recycle','blood','shield','lance','rocket','power'].find(id=>state.choices.includes(id))||state.choices[0];
   await click(full,'rgPick:'+id)
 }
 const outcome=await full.evaluate(()=>game.sim.result);
 assert.ok(outcome.win&&outcome.cleared===9&&outcome.weapons.some(w=>w.name==='星环扩列'&&w.damage>0));
 assert.equal(outcome.damage,outcome.weapons.reduce((v,w)=>v+w.damage,0));await snap(full,'run-result');
 assert.deepEqual(errors,[]);
 console.log('Nine command-driven waves and damage summary passed.',outcome.damage);
}finally{await browser.close()}
