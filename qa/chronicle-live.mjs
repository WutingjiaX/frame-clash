// Verification against the public, minified build. A fresh guest only.
// Never post to the live score service. Use campaign-browser for account QA.
import assert from 'node:assert/strict';
import {start} from './base.mjs';
import {campaigns,operations} from '../src/campaigns.js';
import {mkdir} from 'node:fs/promises';

const {browser,path}=await start(1600,900,'release');
const sources=(process.env.CAMPAIGN_URLS||path).split(',');
const screenSizes=[[1024,640],[1280,720],[1366,768],[1920,1080],[1600,900]];
const errors=[];
const active=(p,key)=>p.locator('button[data-act="'+key+'"]:visible').first();
const click=(p,key)=>active(p,key).click();
async function shot(p,file){
 await p.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})))
 });
 await p.screenshot({path:'shots/boards/'+file+'.jpg',quality:94})
}
async function matrix(p,size){
 return p.evaluate(async list=>{
    const failures=[],sources=new Set();
    const click=key=>document.querySelector('button[data-act="'+key+'"]').click();
    const read=q=>document.querySelector(q).innerText;
    await document.fonts.ready;
    const q='.op-panel button,.op-point span,.op-brief,.op-panel,.op-save,.op-sky h2,.op-tip,.op-orders,.op-medals,.op-machine,.op-save span,.op-chapters button span,.op-brief header';
    for(const ch of list){
       click('op:chapter:'+ch.id);
       for(const m of ch.missions){
          click('op:select:'+m.id);
          if(read('.op-brief h3')!==m.name||read('.op-sky h2')!==ch.name)failures.push(m.id+' wrong chapter');
          const src=document.querySelector('.op-sky').style.backgroundImage;
          sources.add(src.slice(-116));
          const img=new Image();img.src=src.slice(5,-2);await img.decode();
          if(img.naturalWidth<800)failures.push(m.id+' banner');
          for(const n of document.querySelectorAll(q)){
             const r=n.getBoundingClientRect();
             if(r.bottom>innerHeight+.6||r.top<-.6||r.left<-.6||r.right>innerWidth+.6||
             (!n.matches('.op-point')&&n.scrollWidth>n.clientWidth+2)){
                failures.push([m.id,n.className||n.parentNode.className,n.innerText.slice(0,31),n.scrollWidth,n.clientWidth,Math.round(r.left),Math.round(r.right),Math.round(r.bottom)])
             }
          }
          const points=Array.from(document.querySelectorAll('.op-point span'),n=>n.getBoundingClientRect());
          for(let i=0;i<2;i++)if(points[i].right>=points[i+1].left-3&&Math.abs(points[i].top-points[i+1].top)<14)failures.push([m.id,'labels overlap'])
       }
    }
    return {size:[innerWidth,innerHeight],pictures:sources.size,failures}
 },campaigns)
}
await mkdir('shots/boards',{recursive:true});
try{
 for(const source of sources){
    const url=new URL(source),tag=url.port||'offline';
    const p=await browser.newPage({viewport:{width:1600,height:900}});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,210))});
    p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,89))});
    if(url.protocol==='file:')await p.context().setOffline(true);
    await p.route('**/api/**',r=>{
       if(['GET','OPTIONS'].includes(r.request().method()))return r.continue();
       errors.push('Write attempted');return r.abort()
    });
    const go=q=>p.goto(url.href+'?view='+q+'&unit=hinu');
    await go('jaburo');await p.locator('.op-panel').waitFor();
    assert.equal(await p.evaluate(()=>typeof window.game),'undefined');
    assert.equal(await p.locator('.op-chapters button').count(),10);
    assert.match(await p.locator('.op-total').innerText(),/0 \/ 30/);
    await p.keyboard.press('KeyQ');assert.equal(await p.locator('.op-sky h2').innerText(),'敖德萨作战');
    await p.keyboard.press('KeyE');
    await p.keyboard.press('ArrowDown');assert.equal(await p.locator('.op-brief h3').innerText(),'水道潜影');
    await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowLeft');
    await click(p,'op:diff:0');assert.equal(await p.locator('.op-diff .chosen').innerText(),'新手');
    await click(p,'op:diff:3');assert.equal(await p.locator('.op-diff .chosen').innerText(),'王牌');
    await click(p,'op:chapter:solomon');await click(p,'op:select:sunpoint');
    assert.match(await p.locator('.op-tip').innerText(),/45 米/);
    assert.match(await p.locator('.op-brief header').innerText(),/1:15/);
    await click(p,'op:diff:1');
    assert.match(await p.locator('.op-machine').innerText(),/海牛/);
    for(const [width,height] of screenSizes){
       await p.setViewportSize({width,height});
       const report=await matrix(p,[width,height]);
       console.log(tag,width,report.pictures,'panoramas',report.failures.length,'errors',JSON.stringify(report.failures.slice(0,5)));
       if(report.failures.length)errors.push([tag,width,...report.failures.slice(0,4)]);
       assert.equal(report.pictures,28);
       if(width===1024||width===1600)await shot(p,tag+'-'+width)
    }
    if(process.argv.includes('--layout')){await p.close();continue}
    await p.keyboard.press('KeyE');assert.equal(await p.locator('.op-sky h2').innerText(),campaigns[0].name);
    await p.keyboard.press('KeyQ');assert.equal(await p.locator('.op-sky h2').innerText(),campaigns[9].name);
    for(const [index,c] of campaigns.slice(2).entries()){
       await click(p,'op:chapter:'+c.id);
       for(const [j,m] of c.missions.entries()){
          const which=j===0?'.op-row':'.op-point';
          await p.locator(which+'[data-act="op:select:'+m.id+'"]').click();
          assert.equal(await p.locator('.op-brief h3').innerText(),m.name);
          if(j===0||j===2&&index>5)await shot(p,tag+'-'+m.id);
          if(j===0)await p.keyboard.press('Enter');else await click(p,'op:launch');
          await p.locator('.battle-pause').waitFor();await p.keyboard.press('Enter');
          await p.waitForTimeout(460);
          if(j===1){await p.keyboard.press('F2');await p.waitForTimeout(180);await p.keyboard.press('F2')}
          await p.keyboard.press('Escape');await active(p,'resume').waitFor();
          assert.ok((await p.locator('#overlay').innerText()).includes(m.name),m.id);
          if(index===0&&j===0){
             await click(p,'restart');await p.locator('.battle-pause').waitFor();
             await p.keyboard.press('Escape');await active(p,'resume').waitFor()
          }
          await click(p,'campaign');await p.locator('.op-panel').waitFor();
          assert.equal(await p.locator('.op-brief h3').innerText(),m.name)
       }
       console.log('PASS',tag,c.id,'select, launch, cockpit, pause and return')
    }
    for(const q of ['axis&mission=miracle&launch=1','laplace&mission=rainbow&launch=1','jaburo&launch=1']){
       const id=q.split('mission=')[1]?.split('&')[0]||'canopy';
       await go(q);await p.locator('.battle-pause').waitFor();await p.keyboard.press('Escape');
       await active(p,'resume').waitFor();
       assert.ok((await p.locator('#overlay').innerText()).includes(operations.find(m=>m.id===id).name));
       await click(p,'hangar');await p.locator('[data-act="match:mode"]').waitFor()
    }
    await p.close(); console.log('PASS',tag,'24 playable operations and 3 direct links')
 }
 assert.deepEqual(errors,[])
}finally{if(errors.length)console.error(errors);await browser.close()}
