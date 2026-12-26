import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(1440,900,'release');
const base=process.argv[2]||path;
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.addInitScript(()=>{
    // Read the exact labels painted on the production HUD. No game debug API.
    const draw=CanvasRenderingContext2D.prototype.fillText;
    window.cues=[];
    CanvasRenderingContext2D.prototype.fillText=function(value,...args){
      if(typeof value==='string'&&/受身|倒地|滑行|起身|失控翻滚|姿态恢复|升空|切换靶机|侧翻/.test(value)&&!window.cues.includes(value))window.cues.push(value);
      return draw.call(this,value,...args)
    }
 });
 const wait=label=>page.waitForFunction(label=>window.cues.some(s=>s.includes(label)),label,{timeout:28000});
 for(const space of [false,true]){
    const url=base+'?view=recovery&unit=hinu'+(space?'&map=orbit':'');
    await page.goto(url);await page.locator('[data-act="pause"]').waitFor();
    await page.keyboard.press('Enter');await wait('受身  −16');
    await wait(space?'失控翻滚':'倒地保护');
    await page.screenshot({path:'shots/live-prone-'+Number(space)+'.jpg',quality:93});
    await page.keyboard.down('a');
    await wait(space?'姿态恢复':'左翻起身');await page.keyboard.up('a');
    await page.keyboard.press('t');await wait('切换靶机 · 静止');
    await page.evaluate(()=>{window.cues=[]});await page.keyboard.press('t');
    await wait('近战连段');await wait('受身  −16');
    await page.keyboard.down('d');await page.keyboard.press('Shift');await page.keyboard.up('d');
    await wait('空中受身');
    console.log('PASS',space?'space':'ground',await page.evaluate(()=>window.cues.slice(-6)));
    assert.deepEqual(errors,[])
 }
} catch(err){
 console.log('HUD',await page.evaluate(()=>window.cues?.slice(-25)));await page.screenshot({path:'shots/live-fail.jpg'});throw err
} finally{await browser.close()}
