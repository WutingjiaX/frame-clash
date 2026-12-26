// The release contains no test API. Observe real instanced WebGL draws
// and displayed HUD strings without changing inputs, programs or buffers.
import assert from 'node:assert/strict';
import {start} from './base.mjs';

const {page,browser,path}=await start(1440,810,'release');
const base=process.argv[2]||path,errors=[],network=[];
const tag=process.argv[2]?new URL(base).port:'offline';
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,520))});
page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
page.setDefaultTimeout(16000);
try{
 if(!process.argv[2])await page.context().setOffline(true);
 await page.addInitScript(()=>{
    const hud=CanvasRenderingContext2D.prototype,write=hud.fillText,seen=window.seen=new Set();
    hud.fillText=function(label,...args){
       if(this.canvas.id==='hud')seen.add(String(label));
       return write.call(this,label,...args)
    };
    const gl=WebGL2RenderingContext.prototype,use=gl.useProgram,draw=gl.drawElementsInstanced;
    const known=new WeakMap(),active=new WeakMap();
    window.peak=0;
    gl.useProgram=function(program){
       const v=use.call(this,program);
       if(program&&!known.has(program))known.set(program,this.getAttribLocation(program,'startRadius')>=0);
       active.set(this,program&&known.get(program));
       return v
    };
    gl.drawElementsInstanced=function(...args){
       if(active.get(this))window.peak=Math.max(window.peak,args[4]);
       return draw.apply(this,args)
    }
 });
 const capture=name=>page.screenshot({path:'shots/beams-'+tag+'-'+name+'.jpg',quality:94});
 const check=async limit=>{
    await page.waitForFunction(n=>window.peak>=n,limit);
    return page.evaluate(()=>window.peak)
 };
 await page.goto(base+'?view=motion&unit=hinu&take=6&quality=high');
 const active=page.locator('.nu-demo nav button[aria-pressed=true]');
 await active.filter({hasText:'超绝米加粒子炮'}).waitFor();
 assert.equal(await page.evaluate(()=>typeof window.game),'undefined');
 const support=await check(480);
 await capture('cannon');
 await page.keyboard.press('3');
 await active.filter({hasText:'六炮围猎'}).waitFor();
 await page.evaluate(()=>window.peak=0);
 const fins=await check(90);
 await capture('fins');
 await page.keyboard.press('Escape');
 await page.goto(base+'?view=beam&unit=hinu');
 const ready=()=>page.waitForFunction(()=>window.seen.has('星环浮游炮'));
 await ready();
 await page.keyboard.down('j');
 const primary=await check(115);
 await page.keyboard.up('j');
 await page.keyboard.press('Escape');
 await page.locator('[data-act=restart]').first().click();
 await page.evaluate(()=>{window.peak=0;window.seen.clear()});
 await ready();
 await page.keyboard.down('e');
 await page.waitForFunction(()=>window.seen.has('6 炮围猎'));
 await page.keyboard.up('e');
 await check(65);
 await page.keyboard.press('x');
 await page.waitForFunction(()=>window.seen.has('目标锁定  /  无敌蓄力'));
 await page.waitForFunction(()=>window.seen.has('超绝米加粒子炮  /  发射'));
 const pilot=await check(480);
 await capture('combat');
 if(!process.argv[2])assert.deepEqual(network,[]);
 assert.deepEqual(errors,[]);
 console.log('PASS',base,'release demo and practice J/E/X, restart, peak instances',{support,fins,primary,pilot})
}finally{await browser.close()}
