// Exercise the shipped HTML in a clean browser, with actual keyboard and
// pointer events. No game object or accounts are needed on either host.
import {start} from './base.mjs';
import assert from 'node:assert/strict';

const {browser,page,path}=await start(1600,900,'release');
const host=process.argv[2]||path,tag=process.argv[2]?new URL(host).port:'offline';
const errors=[],requests=[];
const capture=label=>page.screenshot({path:'shots/sphere-'+tag+'-'+label+'.jpg',quality:96,animations:'disabled'});
page.on('pageerror',e=>errors.push(String(e)));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,420))});
page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push({url:r.url(),method:r.method()})});
page.setDefaultTimeout(20000);
try{
   if(!process.argv[2])await page.context().setOffline(true);
   await page.addInitScript(()=>{
      const p=CanvasRenderingContext2D.prototype,write=p.fillText,clear=p.clearRect;
      const track=window.visor={hud:[],panel:new Set(),centre:new Set(),frames:0,motion:0,load:0,alt:0};
      p.clearRect=function(...args){
         if(this.canvas.id==='hud')track.hud=[];
         return clear.apply(this,args)
      };
      p.fillText=function(s,x,y,...rest){
         const value=String(s);
         if(this.canvas.id==='hud')track.hud.push(value);
         if(!this.canvas.id&&this.canvas.width===928&&this.canvas.height===904){
            track.panel.add(value);
            if(x===22&&y===196){track.frames++;track.motion=Math.max(track.motion,Number(value))}
            if(x===78&&y===233)track.load=Math.max(track.load,parseFloat(value));
            if(x===198&&y===298)track.alt=Math.max(track.alt,parseFloat(value))
         }
         if(!this.canvas.id&&this.canvas.width===1040&&this.canvas.height===720)track.centre.add(value);
         return write.call(this,s,x,y,...rest)
      }
   });
   const ready=()=>page.waitForFunction(()=>visor.frames>7&&visor.hud.includes('TRAINING')&&visor.panel.has('武器管制'));
   const home=()=>page.waitForFunction(()=>visor.hud.includes('TRAINING')&&!visor.hud.some(v=>v.startsWith('机首 ')));
   await page.goto(host+'?view=cockpit&unit=hinu&map=orbit&quality=high');await ready();
   assert.equal(await page.evaluate(()=>typeof window.game),'undefined');
   assert.ok(await page.evaluate(()=>['轨道飞行','相对高度','方位雷达','推进','冲刺','载荷','升降','星环浮游炮','重型火箭筒']
      .every(x=>visor.panel.has(x))&&visor.centre.has('头部光学')&&visor.hud.includes('径向 0.0 m/s')));
   await capture('orbit');
   await page.mouse.move(810,450);await page.mouse.down({button:'middle'});await page.mouse.move(40,450,{steps:13});
   await page.waitForFunction(()=>visor.hud.some(t=>t.startsWith('后视  180°'))&&visor.hud.includes('松开回正'));
   assert.ok(await page.evaluate(()=>visor.hud.some(t=>t.startsWith('视野后方'))));
   await capture('aft');await page.mouse.up({button:'middle'});await home();
   await page.mouse.move(800,450);await page.keyboard.down('Alt');
   await page.mouse.move(800,847,{steps:12});await page.waitForFunction(()=>visor.hud.some(s=>s.startsWith('下视透显')&&s.includes('89°')));
   await capture('down');await page.mouse.move(800,38,{steps:20});
   await page.waitForFunction(()=>visor.hud.some(s=>s.includes('仰角  89°')));
   await capture('up');await page.keyboard.up('Alt');await home();
   await page.keyboard.down('w');
   await page.waitForFunction(()=>visor.motion>20&&visor.hud.some(s=>s.startsWith('接近 ')));
   await page.keyboard.up('w');await page.keyboard.down('s');
   await page.waitForFunction(()=>visor.hud.some(s=>s.startsWith('远离 ')));
   await page.keyboard.up('s');await page.waitForFunction(()=>visor.hud.includes('径向 0.0 m/s'));
   await page.keyboard.down('Space');await page.waitForFunction(()=>visor.alt>37&&visor.load>1);
   await page.keyboard.up('Space');await capture('climb');
   await page.keyboard.press('i');await page.waitForFunction(()=>visor.panel.has('架肩'));
   await page.waitForFunction(()=>[...visor.panel].some(t=>/^4\.\ds$/.test(t)));
   await capture('launch');
   await page.keyboard.press('F2');await page.waitForFunction(()=>visor.hud.includes('HP'));
   assert.equal(await page.locator('button.view-seat').getAttribute('aria-pressed'),'false');
   const duration=await page.evaluate(()=>({frames:visor.frames,peak:visor.motion,load:visor.load,alt:visor.alt}));
   await page.keyboard.press('F2');await page.waitForFunction(n=>visor.frames>n+4,duration.frames);await home();
   await page.goto(host+'?view=cockpit&unit=hinu');await ready();
   const click=key=>page.locator('button[data-act="'+key+'"]').first().click();
   await page.keyboard.press('Escape');await click('settings');await click('quality:0');
   await page.locator('button[data-act="quality:0"].chosen').waitFor();
   await click('close');await click('resume');await home();
   assert.ok(await page.evaluate(()=>visor.panel.has('地面')&&visor.panel.has('高度')));
   await capture('ground');
   await page.keyboard.down('u');await page.waitForFunction(()=>visor.panel.has('6 炮'));await page.keyboard.up('u');
   await capture('array');
   await page.setViewportSize({width:1280,height:800});await page.mouse.move(648,400);
   await page.mouse.down({button:'middle'});await page.mouse.move(28,400,{steps:9});
   await page.waitForFunction(()=>visor.hud.some(s=>s.startsWith('后视  180°')));
   await capture('aft-low');await page.mouse.up({button:'middle'});await home();
   assert.deepEqual(errors,[]);
   if(!process.argv[2])assert.deepEqual(requests,[]);
   else{
      // An optional static host reads the profile from the game server. A training run
      // must never submit flight or reward data, even to the game host.
      const source=new URL(host).origin;
      for(const {url,method} of requests){
         assert.equal(method,'GET');
         if(new URL(url).origin!==source){
            assert.equal(source,process.env.STATIC_ORIGIN);
            assert.equal(url,process.env.PUBLIC_ORIGIN+'/api/pilot')
         }
      }
   }
   console.log('PASS',tag,'sphere, panoramic tracking and recenter, bottom, top, lift, approach/reverse, R, F2, low, six fins, resize',duration)
}finally{await browser.close()}
