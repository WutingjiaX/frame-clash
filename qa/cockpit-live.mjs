// Exercise the shipped single page, never the test API. Observe what is
// actually drawn to the instruments and HUD, and use only normal controls.
import {start} from './base.mjs';
import assert from 'node:assert/strict';

const {page,browser,path}=await start(1600,900,'release');
const url=process.argv[2]||path,tag=process.argv[2]?new URL(url).port:'offline';
const errors=[],requests=[];
const shot=name=>page.screenshot({path:'shots/seat-'+tag+'-'+name+'.jpg',quality:95,animations:'disabled'});
page.setDefaultTimeout(20000);
page.on('pageerror',e=>errors.push(String(e)));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,380))});
page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
try{
   if(!process.argv[2])await page.context().setOffline(true);
   await page.addInitScript(()=>{
      const p=CanvasRenderingContext2D.prototype,write=p.fillText;
      const log=window.pilot={turning:false,labels:new Set(),glass:new Set(),speed:0,height:0,count:0,peak:0};
      p.fillText=function(value,x,y,...args){
         if(this.canvas.id==='hud'){
            if(value==='TRAINING')log.turning=false;
            if(String(value).startsWith('机首 '))log.turning=true;
            log.glass.add(String(value))
         }
         if(!this.canvas.id&&this.canvas.width===1040&&this.canvas.height===720){
            log.labels.add(String(value));
            if(x===11&&y===48){log.speed=+value;log.peak=Math.max(log.speed,log.peak);log.count++}
            if(x===389&&y===48)log.height=+value
         }
         return write.call(this,value,x,y,...args)
      }
   });
   const go=s=>page.goto(url+'?'+s);
   const ready=()=>page.waitForFunction(()=>pilot.labels.has('V/S')&&pilot.labels.has('AP')&&pilot.count>3);
   await go('view=cockpit&unit=hinu&quality=high');await ready();
   assert.equal(await page.evaluate(()=>typeof window.game),'undefined');
   assert.ok(await page.evaluate(()=>pilot.glass.has('TRAINING')&&pilot.labels.has('星环浮游炮')));
   const button=page.locator('button.view-seat');
   assert.equal(await button.getAttribute('aria-pressed'),'true');
   await shot('deck');
   await page.mouse.move(815,400);await page.mouse.down({button:'middle'});
   await page.mouse.move(465,568,{steps:8});await page.waitForFunction(()=>pilot.glass.has('松开回正'));
   await page.waitForTimeout(210);await shot('turn');
   await page.mouse.up({button:'middle'});await page.evaluate(()=>pilot.glass.clear());
   await page.waitForFunction(()=>pilot.glass.has('TRAINING')&&!pilot.turning);
   await page.mouse.move(802,410);await page.keyboard.down('Alt');
   await page.mouse.move(804,554,{steps:9});await page.waitForFunction(()=>pilot.glass.has('松开回正'));
   await page.waitForTimeout(240);await shot('hands');
   await page.keyboard.up('Alt');await page.evaluate(()=>pilot.glass.clear());
   await page.waitForFunction(()=>pilot.glass.has('TRAINING')&&!pilot.turning);
   await page.keyboard.down('w');await page.waitForFunction(()=>pilot.speed>=20);await page.keyboard.up('w');
   await page.waitForFunction(()=>pilot.speed===0);
   await page.keyboard.down('Space');await page.waitForFunction(()=>pilot.height>5);
   await page.keyboard.up('Space');await shot('flight');
   await page.keyboard.down('c');await page.waitForFunction(()=>pilot.height===0);await page.keyboard.up('c');
   await page.keyboard.press('F2');await page.waitForFunction(()=>pilot.glass.has('HP'));
   assert.equal(await button.getAttribute('aria-pressed'),'false');
   await shot('chase');
   await button.click();await page.evaluate(()=>pilot.labels.clear());await ready();
   await page.keyboard.down('j');await page.waitForFunction(()=>pilot.labels.has('8 / 9'));await page.keyboard.up('j');
   await page.keyboard.down('u');await page.waitForFunction(()=>pilot.labels.has('6 炮'));
   await page.keyboard.up('u');await shot('array');
   await page.keyboard.press('o');
   await page.waitForFunction(()=>pilot.glass.has('超绝米加粒子炮  /  发射'));
   await shot('salvo');
   const first=await page.evaluate(()=>({speed:pilot.peak,draws:pilot.count,choice:JSON.parse(localStorage.getItem('local-arena-v1-options')).cockpit}));
   assert.ok(first.choice&&first.draws>15&&first.speed>=20);
   await go('view=physics&unit=hinu&map=orbit');
   await ready();await page.waitForFunction(()=>pilot.glass.has('头部位移'));
   await page.keyboard.down('d');await page.keyboard.down('Shift');
   await page.waitForFunction(()=>pilot.peak>44);
   await shot('thrust');await page.keyboard.up('Shift');await page.keyboard.up('d');
   const orbitalSpeed=await page.evaluate(()=>pilot.peak);
   await page.keyboard.press('Backquote');
   await page.waitForFunction(()=>pilot.glass.has('HP'));
   await go('view=beam');
   await page.waitForFunction(()=>pilot.glass.has('HP'));
   assert.equal(await button.getAttribute('aria-pressed'),'false');
   await go('view=armada&cockpit=1&unit=hinu');
   await ready();await page.keyboard.press('Enter');await page.waitForFunction(()=>pilot.glass.has('切换任务'));
   await shot('fleet');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('local-arena-v1-options')).cockpit),false);
   if(!process.argv[2])assert.deepEqual(requests,[]);
   assert.deepEqual(errors,[]);
   console.log('PASS',tag,'release cockpit, free look, hands, walk, lift, descend, shots, switch, memory, thrust and fleet',{first,orbitalSpeed})
}finally{await browser.close()}
