import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {browser,page,path}=await start(1024,640);
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
try{
 await page.context().setOffline(true);
 await page.goto(path);
 await page.waitForFunction(()=>window.game&&!game.restoring);
 await page.mouse.click(14,20);
 console.log(await page.evaluate(async()=>{
  let g=game,a=g.audio;
  cancelAnimationFrame(g.raf);g.stepping=true;g.s.intro=false;
  const {score,field}=a.beds;
  function check(x){if(!x)throw Error('netmix condition')}
  const cases=[]
  for(let [mode,map,seats] of [[0,0,2],[1,1,4],[6,3,4]]){
   g.start({...g.cfg,mode,map,online:true,fair:true,seats,blue:seats/2,red:seats/2,kits:Array(seats).fill('000')});
   await Promise.all([score.loading,field.loading]);
   check(g.sim.cfg.online&&score.voice&&field.voice);
   cases.push([mode,score.key,field.key]);
   let hidden=true;Object.defineProperty(document,'hidden',{get:()=>hidden,configurable:true});document.dispatchEvent(new Event('visibilitychange'));
   check(!score.voice&&!field.voice);
   hidden=false;document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;
   check(score.voice&&field.voice);
   a.event({type:'end',result:{win:true}},g.sim);check(!score.voice&&!field.voice);
   g.home()
  }
  return cases
 }))
 assert.deepEqual(errors,[])
}finally{await browser.close()}
