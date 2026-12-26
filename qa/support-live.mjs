import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(1280,720,'release');
const issues=[];
try{
 for(const mobile of [false,true]){
    const p=mobile?await browser.newPage({viewport:{width:390,height:675},isMobile:true,hasTouch:true,deviceScaleFactor:1}):page;
    p.on('pageerror',e=>issues.push(e.message));p.on('console',e=>{if(e.type()==='error')issues.push(e.text())});
    p.setDefaultTimeout(12000);
    await p.addInitScript(()=>{
       const draw=CanvasRenderingContext2D.prototype.fillText;
       window.labels=new Set();
       CanvasRenderingContext2D.prototype.fillText=function(s,...args){
         if(this.canvas.id==='hud')labels.add(String(s));
         return draw.call(this,s,...args)
       }
    });
    const click=id=>p.locator('button[data-act="'+id+'"]').first()[mobile?'tap':'click']();
    await p.goto((process.argv[2]||path)+'?unit=hinu');
    await p.waitForSelector('.slots');assert.equal(await p.locator('h2').first().innerText(),'海牛高达');
    await click('match:mode');await click('config:mode:3');await p.selectOption('[data-fit="enemy"]','1');await click('close');await click('start');
    await p.waitForSelector('button[data-act="pause"]');
    await p.waitForTimeout(3000);
    if(mobile)await p.tap('.touch-ult');else await p.keyboard.press('o');
    await p.waitForFunction(()=>labels.has('目标锁定  /  无敌蓄力'));
    await p.screenshot({path:'shots/support-'+(mobile?'touch':'key')+'.jpg'});
    await p.waitForFunction(()=>labels.has('超绝米加粒子炮  /  发射'));
    await p.waitForTimeout(1480);
    const seen=await p.evaluate(()=>[...labels].filter(v=>/打印|架炮|无敌蓄力|发射$|1752/.test(v)));
    console.log(p.url(),mobile?'touch':'keyboard',seen);
    assert.ok(seen.some(v=>v.includes('打印'))&&seen.some(v=>v.includes('架炮')));
    assert.deepEqual(issues,[]);
 }
}finally{await browser.close()}
