import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {browser,path}=await start(390,676);
const url=process.argv[2]||path,debug=url===path;
const p=await browser.newPage({viewport:{width:390,height:676},hasTouch:true,isMobile:true,deviceScaleFactor:1});
const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
p.setDefaultTimeout(7500);
const shot=async name=>p.screenshot({path:'shots/mobile-'+name+'.png'});
const cdp=await p.context().newCDPSession(p);
const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
const center=async (sel,id=1)=>{const b=await p.locator(sel).boundingBox();return {id,x:b.x+b.width*.5,y:b.y+b.height*.5}};
const click=act=>p.locator('button[data-act="'+act+'"]').first().tap();
try{
 await p.goto(url+'?unit=hinu');await p.waitForSelector('.slots');
 await p.waitForTimeout(800);await shot('lobby');
 await click('match:mode');await p.waitForTimeout(400);await shot('match');await click('config:mode:3');await click('close');await click('start');await p.waitForSelector('.touch-fire');await p.waitForTimeout(2700);
 for(const [width,height] of [[390,676],[295,510],[320,568],[375,812],[430,932],[412,646],[390,545],[768,1024],[1024,768],[844,390],[667,375],[568,320],[740,360],[390,675]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(175);
    const result=await p.evaluate(()=>{
      const rects=Array.from(document.querySelectorAll('.touch button,.stick-zone,.battle-pause'),b=>{
         const {width:w,height:h,x,y}=b.getBoundingClientRect();
         return {w,h,x,y,k:b.className,hit:b.contains(document.elementFromPoint(x+w/2,y+h/2)),clip:b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1}
      });
      return {count:rects.length,bad:rects.filter(({w,h,x,y,k,hit,clip})=>clip||!hit||x<0||y<0||w<39||h<39||x+w>innerWidth||y+h>innerHeight||
        rects.some(b=>b.k!==k&&b.x<x+w+3&&b.x+b.w>x-3&&b.y<y+h+3&&b.y+b.h>y-3))}
    });
    console.log(width,height,result.count,result.bad);assert.equal(result.count,12);assert.deepEqual(result.bad,[]);
    if([390,295,320,844,568,768].includes(width))await shot(width+'x'+height)
 }
 const stick=await center('.stick-zone'),fire=await center('.touch-fire',2),shield=await center('.touch-block'),sub=await center('.touch-sub',2);
 stick.x+=25;
 await send('touchStart',stick);await send('touchStart',stick,fire);await p.waitForTimeout(140);
 await p.waitForSelector('.touch-fire.pressed');
 if(debug)assert.ok(await p.evaluate(()=>game.input.ax>.45&&game.lastCmd.fire));
 await send('touchEnd',fire);await p.waitForTimeout(120);
 assert.equal(await p.locator('.pressed').count(),0);
 if(debug)assert.ok(await p.evaluate(()=>game.input.ax>.45&&!game.lastCmd.fire));
 await send('touchEnd');await p.waitForTimeout(120);
 if(debug)assert.ok(await p.evaluate(()=>game.input.ax===0&&game.input.az===0));
 await send('touchStart',shield);await p.waitForTimeout(140);await send('touchStart',shield,sub);
 await p.waitForTimeout(140);await send('touchEnd');await p.waitForSelector('.touch-sub:has-text("收盾")');await shot('guard');
 await p.tap('.touch-lock');
 if(debug)await p.waitForFunction(()=>game.sim.dummy===1);
 await click('pause');await p.waitForTimeout(350);await shot('pause');
 await click('help');await p.waitForSelector('.help');await click('close');await click('resume');
 assert.equal(await p.locator('.pressed').count(),0);assert.deepEqual(errors,[]);
 console.log('touch OK',url)
}finally{await browser.close()}
