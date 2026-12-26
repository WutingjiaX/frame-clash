import {start} from './base.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
mkdirSync('shots/mgex',{recursive:true});
const [tag='new',url]=process.argv.slice(2);
const {browser,page:p,path}=await start(1728,1188,url?'release':'test'),errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,220))});
const shot=async key=>p.screenshot({path:'shots/mgex/'+tag+key+'.jpg',quality:96});
const click=async key=>{await p.click('[data-act="'+key+'"]');await p.waitForTimeout(520)};
try{
 await p.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({intro:false,music:0,volume:0,quality:1})));
 await p.goto((url&&url!=='file'?url:path)+'?view=detail&unit=freedom');
 await p.waitForSelector('[data-tris]',{timeout:20000});
 const counts={};
 for(const key of ['full','burst','torso','legs','pack','visor']){
    await click('study:'+key);
    const count=Number((await p.locator('[data-tris]').innerText()).replaceAll(',',''));
    counts[key]=count;console.log(key,count);
    assert.ok(count>(key==='full'||key==='burst'?615000:36000));await shot(key);
    if(key==='full'){
       await click('workView:back');await shot('back');
       await click('workView:front');await shot('front');
    }
 }
 assert.ok(counts.burst>counts.full);
 assert.ok(counts.pack>counts.torso && counts.torso>counts.visor);
 await click('workView:wire');await shot('wire');await click('workView:wire');
 await p.click('.nu-return'); await p.waitForTimeout(520);await shot('lobby');
 assert.deepEqual(errors,[]);console.log('PASS',tag)
}finally{await browser.close()}
