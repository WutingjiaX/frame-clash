import {start} from './base.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
mkdirSync('shots/modehub',{recursive:true});
const {page:p,browser,path}=await start(1366,768),errors=[];
const click=act=>p.locator('button[data-act="'+act+'"]').first().click();
const capture=async n=>{await p.waitForTimeout(330);await p.screenshot({path:'shots/modehub/'+n+'.jpg',quality:94})};
p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
try{
 await p.addInitScript(()=>{
   localStorage.setItem('local-arena-v1-config',JSON.stringify({mode:2,slot:3}));
   localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:0,volume:0,music:0,intro:false}))
 });
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);
 assert.equal(await p.evaluate(()=>game.cfg.mode),0);
 await capture('home');await click('match:mode');await capture('menu');
 const names=await p.locator('.hub-nav button span').evaluateAll(labels=>labels.map(label=>label.firstChild.textContent.trim()));
 const readme=readFileSync(new URL('../README.md',import.meta.url),'utf8');
 const section=readme.split('## 模式选择')[1].split('\n## ')[0];
 const documented=[...section.matchAll(/^- \*\*(.+?)\*\*/gm)].map(m=>m[1]);
 assert.deepEqual(names.sort(),documented.sort(),'README.md 模式列表应与机库入口一致');
 assert.doesNotMatch(await p.innerText('.sortie-hub'),/生存|单机决斗|双机协同/);
 const checkLayout=async(scrollable=false)=>{for(const [width,height] of [[1024,640],[1280,720],[1920,1080],[1366,768],[1440,900]]){
   await p.setViewportSize({width,height});
   const dims=await p.evaluate(scrollable=>[...document.querySelectorAll('.hub-scroll,.hub-size,.hub-seat,.hub-main footer,.hub-nav button')].filter(el=>el.scrollWidth>el.clientWidth+2||(!(scrollable&&el.classList.contains('hub-scroll'))&&el.scrollHeight>el.clientHeight+2)).map(el=>[el.className,el.scrollHeight-el.clientHeight,el.scrollWidth-el.clientWidth]),scrollable);
   assert.deepEqual(dims,[],width+" × "+height+" 组件溢出")
 }
 };
 await checkLayout();
 await click('config:blue:4');await click('config:red:4');
 assert.equal(await p.locator('[data-fit^="ai_"]').count(),7);
 await click('config:diff:3');
 await p.selectOption('[data-fit="ai_ally"]','0');
 await p.selectOption('[data-fit="ai_red4"]','1');
 await p.selectOption('[data-fit="red4"]','3');await p.selectOption('[data-fit="fit_red4"]','2');
 await click('config:map:3');await capture('teams');await checkLayout();
 await click('launchMatch');await p.waitForFunction(()=>game.sim?.actors.length===8);await capture('battle');
 assert.deepEqual(await p.evaluate(()=>game.sim.actors.map(a=>a.aiLevel)),[undefined,3,0,3,3,3,3,1]);
 await p.evaluate(()=>{const g=game;const a=g.sim.actors[7];if(a.id!==3||!a.rack)throw Error('seat 8 wrong');g.home()});
 await click('match:enemy');await click('config:blue:1');await click('config:red:3');await click('launchMatch');
 await p.waitForFunction(()=>game.sim?.actors.length===4);await p.waitForTimeout(250);
 assert.deepEqual(await p.evaluate(()=>game.sim.actors.map(a=>a.team)),[0,1,1,1]);
 await p.evaluate(()=>game.home());await click('match:mode');await click('config:mode:3');await capture('practice');
 await click('config:mode:6');await capture('fleet');await checkLayout();
 assert.equal(await p.locator('.hub-seat').count(),4);
 await click('config:blue:8');await click('config:red:6');await checkLayout(true);
 await p.selectOption('[data-fit="blue8"]','10');
 await click('config:red:8');await capture('fleet-large');await checkLayout(true);
 await click('launchMatch');await p.waitForFunction(()=>game.sim?.armada&&game.sim.actors.length===16);
 assert.deepEqual(await p.evaluate(()=>[game.sim.actors[14].id,game.sim.cfg.kits.length,game.sim.player.target.team]),[10,16,1]);
 await p.evaluate(()=>game.home());await click('match:mode');
 assert.equal(await p.locator('.hub-seat').count(),16);
 await click('config:mode:0');assert.equal(await p.locator('.hub-seat').count(),4);
 await click('config:mode:6');assert.equal(await p.locator('.hub-seat').count(),16);
 await click('config:mode:7');await click('config:blue:4');await click('config:boss:1');await capture('raid');await checkLayout();
 assert.equal(await p.locator('.hub-seat').count(),4);
 await click('watch');await click('watch:raid');await click('watchSize:blue:4');await click('watchSize:boss:0');
 await click('watchDiff:3');
 await p.selectOption('[data-watch="bossRank"]','0');
 await p.selectOption('[data-watch="ai_blue4"]','1');
 await click('playWatch');await p.waitForFunction(()=>game.sim?.raid&&game.sim.watching);
 assert.deepEqual(await p.evaluate(()=>[game.sim.cfg.diff,...game.sim.actors.map(a=>a.aiLevel)]),[0,3,3,3,1]);
 assert.ok(await p.evaluate(()=>game.sim.bots.length===4&&game.sim.parts.length===5));
 await click('lineup');await click('watch:free');await click('watchSize:blue:3');await click('watchSize:red:4');await click('shuffle');await capture('watch');await checkLayout();
 await click('playWatch');await p.waitForFunction(()=>game.sim?.watching);await p.keyboard.press('7');await capture('cast');
 assert.ok(await p.evaluate(()=>game.sim.bots.length===7&&game.sim.player===game.sim.actors[6]));
 await click('lineup');await click('watch:ffa');await click('watch:campaign');await click('watch:training');await click('watch:fleet');
 await click('watchSize:blue:8');await click('watchSize:red:8');await click('shuffle');await checkLayout(true);
 await click('playWatch');await p.waitForFunction(()=>game.sim?.armada&&game.sim.watching&&game.sim.actors.length===16);
 assert.equal(await p.locator('.cast-seats button').count(),16);
 await click('camera:15');await capture('cast-fleet');
 assert.ok(await p.evaluate(()=>game.sim.bots.length===16&&game.sim.player.badge==='B8'));
 await p.keyboard.press('Tab');assert.ok(await p.evaluate(()=>game.sim.player.badge==='A1'));
 await click('lineup');await click('campaign');await p.waitForSelector('.op-panel');
 await p.keyboard.press('Escape');await click('match:mode');await click('online');await p.waitForFunction(()=>game.ui.modal==='online');
 assert.deepEqual(errors,[]);console.log('mode hub OK')
}finally{await browser.close()}
