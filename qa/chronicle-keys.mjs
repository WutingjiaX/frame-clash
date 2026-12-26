// Exercise the shipped keyboard path at wall-clock speed. This spectator
// listens to actual HUD lettering. It has no access to the game object.
import {start} from './base.mjs';
import {campaignOf,missionById} from '../src/campaigns.js';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {browser,page:p,path}=await start(1366,768,'release');
const base=process.env.CAMPAIGN_URLS||path,tag=new URL(base).port||'offline',problems=[];
const operations=process.argv.slice(2);
const diff=+(process.env.DIFFICULTY||0);
const held=new Set();
const shot=k=>p.screenshot({path:'shots/keys/'+tag+'-'+k+'.jpg',quality:95});
async function steer(list){
 const keep=new Set(list.filter(Boolean));
 for(const k of held)if(!keep.has(k)){await p.keyboard.up(k);held.delete(k)}
 for(const k of keep)if(!held.has(k)){await p.keyboard.down(k);held.add(k)}
}
try{
 await mkdir('shots/keys',{recursive:true});
 p.on('pageerror',e=>problems.push(e.message));
 p.on('console',m=>{if(m.type()==='error')problems.push(m.text().slice(0,180))});
 await p.route('**/api/**',r=>{
    if(['GET','OPTIONS'].includes(r.request().method()))return r.continue();
    problems.push('unexpected write');return r.abort()
 });
 await p.addInitScript(()=>{
    const orig=CanvasRenderingContext2D.prototype.fillText;
    window.calls=new Map();
    CanvasRenderingContext2D.prototype.fillText=function(text,...rest){
       calls.set(String(text),performance.now());return orig.call(this,text,...rest)
    }
 });
 if(tag==='offline')await p.context().setOffline(true);
 for(const id of operations.length?operations:['canopy','sonar','lifeline','nightmare','miracle','rainbow']){
    const chapter=campaignOf(id),m=missionById(id),url=base+'?view='+chapter.id+'&mission='+id+'&unit=hinu&quality=high';
    await p.goto(url);await p.locator('.op-panel').waitFor();
    await p.locator('[data-act="op:diff:'+diff+'"]').click();
    await p.locator('.op-launch').click();await p.waitForSelector('.battle-pause');
    assert.equal(await p.evaluate(()=>typeof window.game),'undefined');
    await p.keyboard.press('Enter');
    let prev='',at=0,last=0,f=0;
    const shots=new Set();
    const start=Date.now();
    while(Date.now()-start<175000){
       const cues=await p.evaluate(()=>{
          if(document.querySelector('.op-results'))return null;
          return [...calls].filter(([,t])=>performance.now()-t<210).map(([s])=>s)
       });
       if(!cues)break;
       const has=re=>cues.some(s=>re.test(s)),now=Date.now();
       const mode=has(/顶推修正/)?'push':has(/屏障同步/)?'shield':has(/声呐扫描/)?'scan':
          has(/防护阴影|保持 F.*冲击|冲入残骸阴影/)?'cover':
          has(/W.*Shift.*接近|W.*Shift.*抵达|保持 F.*%|按住 F.*引信|引信.*m|起飞信标|剩余气压|已拆|顶推位置|最后防线/)?'nav':'fight';
       if(mode!==prev){
          at=now;console.log(id,mode,(at-start)/1000,cues.filter(t=>m.steps.includes(t)).join(' '));prev=mode
       }
       const elapsed=now-at;
       if(mode==='push'||mode==='shield'){
          const dir=has(/← 左移/)?'a':has(/右移 →/)?'d':null;
          if(mode==='shield')await steer(['f',dir]);
          else await steer(['w',dir,(elapsed%4200<2100&&!has(/松开 Shift|过热/))&&'Shift'])
       }else if(mode==='scan')await steer(['f','a']);
       else if(mode==='nav'||mode==='cover')await steer(['w','f','Shift']);
       else{
          const keys=['e',f%7!==6&&'j'];
          if(f%41<4)keys.push('w');
          if(id==='canopy'&&f<9)keys.push('Space');
          if(id!=='canopy'&&f%39>28)keys.push('k');
          if(f%18===0)await p.keyboard.press('r');
          if(f%22===4)await p.keyboard.press('x');
          if(f%32===19)keys.splice(0,1);
          if(has(/Tab.*打断炮击/)&&now-last>2200){await p.keyboard.press('Tab');last=now}
          await steer(keys);f++
       }
       if(!shots.has(mode)&&elapsed>780){
          await shot(id+'-'+mode);shots.add(mode)
       }
       await p.waitForTimeout(mode==='push'||mode==='shield'?77:137)
    }
    await steer([]);
    await p.locator('.op-results').waitFor({timeout:10000});
    await p.waitForTimeout(420);await shot(id+'-result');
    const text=await p.locator('.op-debrief').innerText();
    const title=await p.locator('.result-title').innerText();
    const stars=await p.locator('.op-debrief .op-medals span:not(.unmet)').count();
    console.log(id,title,stars,text.slice(-132));
    if(!stars){problems.push(id+' did not clear '+text.slice(0,94));continue}
    await p.goto(url);
    const saved=await p.locator('.op-row[data-act="op:select:'+id+'"] .op-stars').getAttribute('aria-label');
    assert.equal(saved,stars+' 星');console.log('PASS',tag,id,'release keyboard, guest persisted',saved)
 }
 assert.deepEqual(problems,[])
}finally{if(problems.length)console.error(problems);await browser.close()}
