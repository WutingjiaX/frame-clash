// Read-only smoke check for the shipped game. Use a new browser profile,
// no credentials, no public test accounts, no room creation or payouts.
import {start} from './base.mjs';
import assert from 'node:assert/strict';

const {browser}=await start(1366,768,'release');
const staticURL=process.env.STATIC_ORIGIN,serviceURL=process.env.PUBLIC_ORIGIN||'http://127.0.0.1:8081';
const errors=[];
try{
 for(const [base,width,height] of [[staticURL,1600,900],[serviceURL,1280,720]].filter(([origin])=>origin)){
    const p=await browser.newPage({viewport:{width,height}});
    const port=new URL(base).port;
    p.setDefaultTimeout(30000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
    const responses=[];
    p.on('response',r=>{if(r.url().includes('/api/'))responses.push(r)});
    await p.route('**/api/**',route=>{
       if(['GET','OPTIONS'].includes(route.request().method()))return route.continue();
       errors.push('Unexpected write');return route.abort()
    });
    await p.goto(base+'/?view=login&unit=hinu');
    await p.locator('#pt-name').waitFor();
    await p.screenshot({path:'shots/live-login-'+port+'.jpg',quality:94});
    assert.equal(await p.locator('#pt-password').getAttribute('type'),'password');
    assert.match(await p.locator('.pt-auth').innerText(),/游戏专用密码/);
    const response=responses.find(r=>r.url()===serviceURL+'/api/pilot');
    assert.ok(response?.ok(),'missing profile response');
    assert.deepEqual(await response.json(),{name:null});
    if(base===staticURL)assert.equal(await response.headerValue('access-control-allow-origin'),base);
    await p.locator('[data-pt="register"]').click();await p.locator('#pt-repeat').waitFor();
    await p.locator('[data-pt="build"]').click();await p.locator('.pt-chart').waitFor();
    assert.equal(await p.locator('.pt-stat').count(),6);
    assert.match(await p.locator('.pt-tip').innerText(),/每级 2 点/);
    assert.equal(await p.locator('.pt-step:enabled').count(),0);
    await p.locator('[data-pt="select:2"]').click();
    assert.match(await p.locator('.pt-test').innerText(),/5\.4 秒/);
    await p.screenshot({path:'shots/live-guest-'+port+'.jpg',quality:94});
    await p.keyboard.press('Escape');
    await p.locator('#pilot-hub .pt-hub').focus();await p.keyboard.press('Enter');
    await p.locator('.pt-chart').waitFor();
    await p.keyboard.press('Escape');await p.locator('#pilot-hub .pt-access').waitFor();
    await p.goto(base+'/?view=pilot&unit=hinu');await p.locator('.pt-chart').waitFor();
    assert.match(await p.locator('.pt-test').innerText(),/近战首段威力/);
    await p.locator('.pt-panel button[data-act="close"]').click();
    await p.locator('[data-act="match:mode"]').click();await p.locator('button[data-act="online"]').click();
    await p.locator('#net-name').waitFor();
    assert.equal(new URL(p.url()).origin,serviceURL);
    assert.match(await p.locator('.net-panel').innerText(),/驾驶员/);
    await p.close();
    console.log('PASS anonymous account, register and pilot panels, keyboard navigation and lobby',port)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
