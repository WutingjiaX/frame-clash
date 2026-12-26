// Production UI, without a debug game object, local accounts or modified state.
import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(1366,768,'release');
const url=process.argv[2]||path;
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.fillText;
    window.blade={steps:[],down:false,weapon:false,recovery:false,card:''};
    CanvasRenderingContext2D.prototype.fillText=function(s,...args){
       if(this.canvas.id==='hud'&&typeof s==='string'){
          if(/^([123]) \/ 3$/.test(s)&&blade.steps.at(-1)!==+s[0])blade.steps.push(+s[0]);
          if(s.includes('倒地保护')||s.includes('失控翻滚'))blade.down=true;
          if(s==='脉冲光剑')blade.weapon=true;
          if(s==='收招')blade.recovery=true;
          if(s==='22 m'||s==='接 2 段'||s==='接 3 段')blade.card=s
       }
       return draw.call(this,s,...args)
    }
 });
 for(const space of [false,true]){
    const view=space?'space':'ground';
    await page.goto(url+'?view=melee&unit=hinu'+(space?'&map=orbit':''));
    await page.locator('[data-act="pause"]').waitFor();
    await page.waitForFunction(()=>window.blade.weapon&&window.blade.card==='22 m');
    assert.equal(await page.evaluate(()=>typeof window.game),'undefined');
    await page.keyboard.down('k');
    await page.waitForFunction(()=>window.blade.steps.length>=5);
    await page.keyboard.up('k');
    const mark=await page.evaluate(()=>blade.steps.length);
    await page.waitForTimeout(1150);
    const status=await page.evaluate(()=>window.blade);
    assert.deepEqual(status.steps.slice(0,5),[1,2,3,1,2]);
    assert.equal(status.steps.length,mark);
    assert.equal(status.recovery,false);
    assert.ok(status.down,JSON.stringify(status));
    await page.screenshot({path:'shots/melee-live-'+view+'.jpg',quality:93});
    console.log('PASS',view,url,status);
    await page.keyboard.press('Escape');await page.locator('[data-act="restart"]').first().click();
    await page.evaluate(()=>{blade.steps=[]});
    await page.keyboard.press('k');
    await page.waitForFunction(()=>window.blade.steps.length>0);
    await page.waitForTimeout(1000);
    assert.deepEqual(await page.evaluate(()=>blade.steps),[1]);
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
