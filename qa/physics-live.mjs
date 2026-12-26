// Release HTML / live static service. Read what a player sees on the HUD.
// No debug globals or live accounts. Switching frames must reset the trace.
import {start} from './base.mjs';
import assert from 'node:assert/strict';

const {page,browser,path}=await start(1520,855,'release');
const url=process.argv[2]||path,errors=[],requests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
try{
   if(!process.argv[2])await page.context().setOffline(true);
   await page.addInitScript(()=>{
      const draw=CanvasRenderingContext2D.prototype.fillText;
      window.meter={};
      CanvasRenderingContext2D.prototype.fillText=function(s,...args){
         if(this.canvas.id==='hud'){
            if(s==='动力试驾')meter.range=true;
            if(typeof s==='string'&&s.endsWith(' t'))meter.mass=s;
            if(typeof s==='string'&&/^\d+ ms /.test(s))meter.stop=s;
            if(s==='32.8')meter.cruise=true;
            if(s==='待机'||s==='悬停')meter.state=s;
            if(s==='W 加速后松开')meter.stop=''
         }
         return draw.call(this,s,...args)
      }
   });
   await page.goto(url+'?view=physics&unit=hinu&map=orbit');
   await page.waitForFunction(()=>window.meter.range&&meter.state==='悬停'&&meter.mass==='65.0 t');
   assert.equal(await page.evaluate(()=>typeof window.game),'undefined');
   await page.keyboard.down('w');await page.waitForFunction(()=>meter.cruise);await page.keyboard.up('w');
   await page.waitForFunction(()=>meter.stop);
   const stop=await page.evaluate(()=>meter.stop);
   assert.match(stop,/^58 ms +0\.79 m$/);
   await page.screenshot({path:'shots/physics-coast.jpg',quality:93});
   await page.keyboard.press('BracketLeft');await page.waitForFunction(()=>meter.mass==='38.0 t'&&!meter.stop);
   await page.keyboard.press('BracketLeft');await page.waitForFunction(()=>meter.mass==='92.0 t');
   await page.keyboard.press('Backslash');await page.waitForFunction(()=>meter.state==='待机');
   await page.keyboard.press('0');await page.keyboard.press('Escape');
   await page.locator('[data-act="restart"]').first().click();
   await page.waitForFunction(()=>meter.mass==='92.0 t'&&meter.state==='待机');
   await page.goto(url+'?view=melee&unit=hinu');
   await page.locator('[data-act="pause"]').waitFor();
   await page.keyboard.press('Backslash');
   await page.waitForFunction(()=>meter.range&&meter.mass==='65.0 t');
   if(!process.argv[2])assert.deepEqual(requests,[]);
   assert.deepEqual(errors,[]);
   console.log('PASS',url,'release drive, braking, unit swap, map and restart',stop)
}finally{await browser.close()}
