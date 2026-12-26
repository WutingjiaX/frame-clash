// Smoke-test only the shipped build. A fresh guest never registers or posts a score.
import assert from 'node:assert/strict';
import {start} from './base.mjs';

const {browser,path}=await start(1366,768,'release');
const urls=(process.env.CAMPAIGN_URLS||path).split(',');
const errors=[];
const second=process.argv.includes('--odessa');
const chapters=second?[
 [1600,900,'medea','米迪亚救援'],[1366,768,'trinity','黑色三连星'],[1280,720,'odessa-final','敖德萨激战']
]:[
 [1600,900,'luna2','月神二号脱出'],[1366,768,'reentry','大气层突入'],[1280,720,'north','北美包围网']
];
const click=(p,key)=>p.locator('button[data-act="'+key+'"]:visible').first().click();
async function shot(p,name){
  await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
  await p.screenshot({path:'shots/'+(second?'europa-':'field-')+name+'.jpg',quality:95})
}
async function check(p,header){
 await p.locator('.op-panel').waitFor();
 assert.equal(await p.locator('.op-row').count(),3);
 assert.equal(await p.locator('.op-brief h3').innerText(),header);
 const broken=await p.locator('.op-panel button,.op-point span,.op-brief,.op-panel,.op-save').evaluateAll(nodes=>nodes.filter(n=>{
    const r=n.getBoundingClientRect();
    return r.bottom>innerHeight+.5||r.top<-.5||r.left<-.5||r.right>innerWidth+.5||(!n.matches('.op-point')&&n.scrollWidth>n.clientWidth+2)
 }).map(n=>[n.className,n.getBoundingClientRect().toJSON(),n.scrollWidth]));
 assert.deepEqual(broken,[])
}
try{
 for(const source of urls){
    const url=new URL(source),id=url.port||'local';
    const p=await browser.newPage({viewport:{width:1600,height:900}});
    p.setDefaultTimeout(30000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,210))});
    p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,105))});
    if(url.protocol==='file:')await p.context().setOffline(true);
    await p.route('**/api/**',r=>{
       if(['GET','OPTIONS'].includes(r.request().method()))return r.continue();
       errors.push('Write attempted');return r.abort()
    });
    await p.goto(url.href+'?view='+(second?'odessa':'campaign')+'&unit=hinu');
    await check(p,chapters[0][3]);
    assert.equal(await p.evaluate(()=>typeof window.game),'undefined');
    await shot(p,id+'-map');
    await p.keyboard.press('Escape');await p.locator('[data-act="match:mode"]').waitFor();await shot(p,id+'-hangar');
    await click(p,'match:mode');const buttons=['campaign','config:mode:6','watch','online'];
    for(const cmd of buttons)assert.equal(await p.locator('button[data-act="'+cmd+'"]').count(),1);
    await click(p,'campaign');
    if(second){
       await p.keyboard.press('KeyQ');await check(p,'月神二号脱出');
       await click(p,'op:chapter:odessa')
    }
    await check(p,chapters[0][3]);
    await p.keyboard.press('ArrowDown');await check(p,chapters[1][3]);
    await p.keyboard.press('ArrowLeft');await p.keyboard.press('ArrowRight');
    assert.match(await p.locator('.op-machine').innerText(),/海牛/);
    await click(p,'op:diff:0');assert.equal(await p.locator('.op-diff .chosen').innerText(),'新手');
    await click(p,'op:diff:1');
    for(const [index,[width,height,m,title]] of chapters.entries()){
       await p.setViewportSize({width,height});
       if(index===1)await p.locator('.op-point[data-act="op:select:'+m+'"]').click();
       else await p.locator('.op-row[data-act="op:select:'+m+'"]').click();
       await check(p,title);await shot(p,id+'-'+m+'-brief');
       if(index===2)await p.keyboard.press('Enter');else await click(p,'op:launch');
       await p.locator('.battle-pause').waitFor();await p.keyboard.press('Enter');
       await p.waitForTimeout(720);
       await shot(p,id+'-'+m);
       if(index===1){await p.keyboard.press('F2');await p.waitForTimeout(245);await p.keyboard.press('F2')}
       await p.keyboard.press('Escape');await p.locator('[data-act="resume"]').waitFor();
       assert.match(await p.locator('#overlay').innerText(),new RegExp(title));
       await click(p,'campaign');await check(p,title)
    }
    await p.setViewportSize({width:1024,height:640});
    await p.keyboard.press('ArrowUp');await check(p,chapters[1][3]);await shot(p,id+'-compact');
    await p.goto(url.href+'?view=campaign&mission='+chapters[1][2]);await check(p,chapters[1][3]);
    await p.goto(url.href+(second?'?view=odessa&mission=odessa-final&launch=1':'?view=reentry'));
    await p.locator('.battle-pause').waitFor();await p.keyboard.press('Escape');
    assert.match(await p.locator('#overlay').innerText(),second?/敖德萨激战/:/大气层突入/);
    await click(p,'restart');await p.locator('.battle-pause').waitFor();
    await p.keyboard.press('Escape');await click(p,'hangar');await p.locator('[data-act="match:mode"]').waitFor();
    await p.close();console.log('PASS',id,second?'Odessa':'Re-entry','guest, navigation, four screen sizes, three sorties, cockpit, direct launch, pause and retry')
 }
 assert.deepEqual(errors,[])
}finally{
 if(errors.length)console.error(errors);
 await browser.close()
}
