// Use production HTML and actual input. Read only visible HUD / console text.
import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(1440,810,'release');
const url=process.argv[2]||path,tag=process.argv[2]?new URL(url).port:'offline';
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,260))});
page.setDefaultTimeout(12000);
const shot=id=>page.screenshot({path:'shots/launcher-'+tag+'-'+id+'.jpg',quality:94});
try{
 if(!process.argv[2])await page.context().setOffline(true);
 await page.addInitScript(()=>{
    const p=CanvasRenderingContext2D.prototype,original=p.fillText;
    const log=window.obs={events:[],ready:0,now:0};
    p.fillText=function(value,...rest){
       const text=String(value),glass=this.canvas.id==='hud',deck=!this.canvas.id&&this.canvas.width===1040;
       if(glass||deck){
          if(text==='重型火箭筒')log.ready++;
          if(log.now&&['9 / 9','8 / 9','架肩','重型火箭筒','4459','231','四联导弹','盾载四联导弹'].includes(text)){
             if(!log.events.some(e=>e.label===text))log.events.push({label:text,deck,t:Math.round(performance.now()-log.now)})
          }
       }
       return original.call(this,value,...rest)
    }
 });
 await page.goto(url+'?view=cockpit&unit=hinu&quality=high');
 await page.waitForFunction(()=>obs.ready>=4);
 assert.equal(await page.evaluate(()=>typeof window.game),'undefined');
 const reset=()=>page.evaluate(()=>{obs.events=[];obs.now=performance.now()});
 const seen=label=>page.waitForFunction(q=>obs.events.some(e=>e.label===q),label);
 await reset();await page.keyboard.press('i');
 await seen('架肩');await shot('deck');
 await seen('4459');
 const deck=await page.evaluate(()=>obs.events);
 assert.ok(deck.find(e=>e.label==='架肩').deck);
 assert.ok(deck.find(e=>e.label==='4459').t>deck.find(e=>e.label==='架肩').t);
 assert.ok(!deck.some(e=>e.label==='8 / 9')&&deck.some(e=>e.label==='9 / 9'));
 await page.keyboard.press('F2');
 await page.waitForFunction(()=>document.querySelector('button.view-seat')?.getAttribute('aria-pressed')==='false');
 await reset();await page.keyboard.down('f');
 try{await seen('四联导弹');await page.keyboard.press('i');await seen('盾载四联导弹')}finally{await page.keyboard.up('f')}
 const missiles=await page.evaluate(()=>obs.events);
 assert.ok(!missiles.some(e=>e.label==='架肩'));
 await page.goto(url+'?view=motion&unit=hinu&take=5&quality=high');
 await page.waitForSelector('[data-act="nuDemo:4"][aria-pressed="true"]');
 await page.keyboard.press('Space');
 assert.equal(await page.locator('.nu-demo nav [aria-pressed="true"]').innerText().then(v=>v.includes('重型火箭筒')),true);
 assert.deepEqual(errors,[]);
 console.log(tag,JSON.stringify({deck,missiles,demo:true}))
}finally{await browser.close()}
