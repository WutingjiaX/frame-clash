import {start} from './base.mjs'
import assert from 'node:assert/strict'
const {browser,page,path}=await start(1160,680);
try{
for(const mobile of [false,true]){
 const p=mobile?await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}):page;
 const errors=[];p.on('pageerror',e=>errors.push(e.stack));
 p.setDefaultTimeout(8000);
 const click=act=>p.locator('[data-act="'+act+'"]').first().click()
 const shot=async n=>{await p.waitForTimeout(310);await p.screenshot({path:'shots/spectator-'+(mobile?'mobile-':'desktop-')+n+'.jpg',quality:84})};
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring)
 await p.evaluate(()=>{game.stepping=true;cancelAnimationFrame(game.raf);game.s.intro=false;game.s.volume=0})
 await shot('home');await click('match:mode');await click('watch');await click('watch:free');await click('watchSize:blue:2');await click('watchSize:red:2');await shot('setup')
 await click('watch:ffa');await click('watchMap:3');await click('shuffle')
 for(const [k,i] of Object.entries({slot:6,enemy:3,ally:4,other:5}))await p.selectOption('[data-watch="'+k+'"]',String(i))
 await click('playWatch')
 const advance=(gap=.1)=>p.evaluate(gap=>{game.updateSim(gap);return game.sim.t},gap)
 await advance()
 await p.evaluate(()=>{for(let i=0;i<410;i++)game.sim.step(1/120);for(const e of game.sim.drain())game.battleEvent(e)})
 await advance()
 await shot('close')
 await click('camera:wide');await advance();await shot('wide')
 await click('rate');await click('camera:2');await advance();assert.equal(await p.evaluate(()=>game.sim.player.key),3)
 await click('pause');const t=await advance();assert.equal(await advance(),t);await click('resume')
 await p.evaluate(()=>{let b=game.sim;while(!b.result){b.step(1/120);b.drain()}for(let i=0;i<18&&game.screen==="battle";i++)game.updateSim(.1)})
 await p.locator('.cast-result summary').first().click();await shot('end')
 await click('restart');await advance();assert.equal(await p.evaluate(()=>game.sim.bots.length),4)
 await click('lineup');await click('watch:free');await click('watchSize:blue:2');await click('watchSize:red:2');await click('playWatch');await advance();
 assert.deepEqual(await p.evaluate(()=>game.sim.bots.map(a=>a.team)),[0,1,0,1])
 await click('lineup');await click('watch:free');await click('watchSize:blue:1');await click('watchSize:red:1');await click('playWatch');await advance();
 assert.equal(await p.evaluate(()=>game.sim.bots.length),2)
 await click('pause');await click('hangar');await click('start');await advance();
 assert.equal(await p.evaluate(()=>game.sim.player.isPlayer),true)
 assert.deepEqual(errors,[]);console.log('passed',mobile)
}
}finally{await browser.close()}
