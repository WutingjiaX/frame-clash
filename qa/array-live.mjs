import {units} from '../src/common.js';
import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page:p,browser,path}=await start(1280,720,'release');
const issues=[];p.on('pageerror',e=>issues.push(e.message));p.on('console',m=>{if(m.type()==='error')issues.push(m.text())});
const click=x=>p.locator('button[data-act="'+x+'"]').first().click({timeout:6000});
try{
 await p.addInitScript(()=>{
   const draw=CanvasRenderingContext2D.prototype.fillText;
   window.shown={};
   CanvasRenderingContext2D.prototype.fillText=function(label,...args){
     if(this.canvas.id==='hud'&&typeof label==='string')shown[label]=performance.now();
     return draw.call(this,label,...args)
   }
 });
 await p.goto((process.argv[2]||path)+'?unit=hinu');
 await p.waitForSelector('.slots');assert.equal(await p.locator('h2').first().innerText(),'海牛高达');
 assert.equal(await p.locator('.slots button').count(),units.length);
 await p.keyboard.press('1');await p.waitForSelector('.slots [data-act="slot:0"].active');
 await p.keyboard.press('4');await p.waitForSelector('.slots [data-act="slot:3"].active');
 await p.waitForTimeout(850);await p.screenshot({path:'shots/star-hangar.jpg',quality:95});
 await click('match:mode');await click('config:mode:3');await p.selectOption('[data-fit="enemy"]','3');await click('config:map:2');await click('close');await click('start');
 await p.waitForSelector('button[data-act="pause"]');await p.waitForTimeout(550);await p.keyboard.press('Enter');await p.waitForTimeout(430);
 await p.keyboard.down('e');await p.waitForFunction(()=>shown['6 炮围猎'],null,{timeout:4500});await p.keyboard.up('e');
 await p.waitForTimeout(511);await p.keyboard.down('f');await p.keyboard.press('e');await p.keyboard.up('f');
 await p.waitForFunction(()=>shown['E  收盾'],null,{timeout:4500});await p.waitForTimeout(215);
 await p.screenshot({path:'shots/star-field.jpg',quality:95});
 await p.keyboard.press('e');await p.waitForTimeout(920);await p.keyboard.press('e');
 await p.waitForFunction(()=>shown['2 炮围猎'],null,{timeout:4000});
 await p.keyboard.down('q');await p.keyboard.down('j');await p.waitForFunction(()=>shown['右臂机枪'],null,{timeout:1600});
 await p.keyboard.up('j');await p.keyboard.up('q');
 console.log('Live Hi-Nu, 6 / guard / 2 / gatling',p.url(),issues);assert.deepEqual(issues,[]);
}finally{await browser.close()}
