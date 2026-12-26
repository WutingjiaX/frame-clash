import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page:p,browser,path}=await start(1280,720,'release');
const issues=[];p.on('pageerror',e=>issues.push(e.message));
p.on('console',m=>{if(m.type()==='error')issues.push(m.text())});
const click=x=>p.locator('button[data-act="'+x+'"]').first().click({timeout:6000});
try{
 await p.addInitScript(()=>{
   const draw=CanvasRenderingContext2D.prototype.fillText;
   window.readout={};
   CanvasRenderingContext2D.prototype.fillText=function(label,...args){
     if(this.canvas.id==='hud'&&typeof label==='string'){
        // The right-aligned K row also shows metres. Track only the target marker.
        if(this.textAlign==='center'&&/^\d+ m$/.test(label))readout.distance=parseInt(label);
        if(label.includes('紧急脱身')&&label!=='紧急脱身')readout.canEscape=performance.now();
        if(label==='紧急脱身')readout.escaped=true;
        if(label==='高速后撤')readout.withdraw=true
     }
     return draw.call(this,label,...args)
   }
 });
 await p.goto(process.argv[2]||path);
 await click('help');assert.match(await p.locator('.control-grid').innerText(),/紧急脱身/);await click('close');
 await click('match:mode');await click('config:mode:3');await p.selectOption('[data-fit="enemy"]','2');await click('config:diff:2');await click('close');
 await click('start');await p.waitForFunction(()=>readout.distance>26);await p.keyboard.press('Enter');await p.waitForTimeout(390);
 await p.keyboard.down('w');await p.waitForFunction(()=>readout.distance<12,null,{timeout:5000});await p.keyboard.up('w');
 const from=await p.evaluate(()=>readout.distance);
 await p.keyboard.down('s');await p.keyboard.press('Shift');await p.keyboard.down('j');
 await p.waitForFunction(()=>readout.withdraw&&readout.distance>28,null,{timeout:1800});
 await p.keyboard.up('j');await p.keyboard.up('s');
 console.log('S+Shift / J',from,await p.evaluate(()=>readout.distance));
 await p.keyboard.down('w');await p.waitForFunction(()=>readout.distance<7);await p.keyboard.up('w');
 await p.keyboard.press('t');await p.waitForTimeout(120);await p.keyboard.press('t');
 await p.waitForFunction(()=>readout.canEscape&&performance.now()-readout.canEscape<70,null,{timeout:12500});
 await p.keyboard.press('Shift');await p.waitForFunction(()=>readout.escaped,null,{timeout:1300});
 await p.waitForTimeout(240);await p.screenshot({path:'shots/live-escape.png'});
 console.log('Shift after melee hit',await p.evaluate(()=>readout),issues);assert.deepEqual(issues,[]);
 await p.keyboard.press('Escape');await click('hangar')
}finally{await browser.close()}
