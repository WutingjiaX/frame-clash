import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createArena} from '../server/http.mjs';

const hiNu=process.argv.includes('--hinu'),bird=process.argv.includes('--thirty'),finish=process.argv.includes('--finish');
const slot=bird?6:hiNu?3:null,primary=bird?'光子步枪':hiNu?'蓄能光束枪':'光束步枪';
const dataDir=await mkdtemp(join(tmpdir(),'mecha-browser-'));
const server=createArena({dataDir});await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url=`http://127.0.0.1:${server.address().port}`,errors=[];let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 async function pilot(name){
  const context=await browser.newContext({viewport:{width:720,height:520},deviceScaleFactor:.6});
  await context.addInitScript(()=>{
   localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:0,volume:0,music:0}));
   const frame=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=callback=>setTimeout(()=>frame(callback),100);
  });
  if(finish)await context.addInitScript(()=>{
     const text=CanvasRenderingContext2D.prototype.fillText;
     window.beats=[];window.titles=[];
     CanvasRenderingContext2D.prototype.fillText=function(s,...args){
        if(this.canvas.id==='hud'&&(s==='FINISH'||s==='DOWN')){
           window.titles.push(s);window.beats.push(performance.now())
        }
        if(this.canvas.id==='hud'&&typeof s==='string'&&s.includes('主机飞行员')&&s.includes('客机飞行员'))window.takedown=s;
        return text.call(this,s,...args)
     }
  });
  const page=await context.newPage();page.setDefaultTimeout(40000);
  page.on('pageerror',error=>{errors.push(error.message);console.error(error.message)});await page.goto(url);
  await page.locator('[data-act="match:mode"]').click();await page.locator('[data-act="online"]').click();await page.locator('#net-name').fill(name);
  await page.locator('#net-password').fill('password-123');await page.locator('[value="register"]').click();
  await page.locator('#net-unit').waitFor();return page;
 }
 const [host,peer]=await Promise.all([pilot('主机飞行员'),pilot('客机飞行员')]);
 console.log('两个账号已注册');
 const click=(page,action)=>page.locator(`[data-net="${action}"]`).first().click();
 assert.equal(await host.locator('#net-map option').count(),4);
 if(slot!=null)await Promise.all([host,peer].map(p=>p.locator('#net-unit').selectOption(String(slot))));
 await host.locator('#net-map').selectOption({label:'星海会战'});
 assert.equal(await host.locator('#net-rule').inputValue(),'rated');
 if(finish)await host.locator('#net-rule').selectOption('fair');
 await click(host,'create');
 await peer.locator('#net-rooms').getByText('星海会战',{exact:false}).waitFor();
 const code=await host.locator('.room-code').innerText();
 assert.match(await host.locator('.net-panel').innerText(),finish?/公平对战/:/成长 50%/);
 assert.match(await peer.locator('#net-rooms').innerText(),finish?/公平/:/成长/);
 await peer.locator('#net-code').fill(code);await peer.locator('button[value="join"]').click();
 await Promise.all([click(host,'ready'),click(peer,'ready')]);await click(host,'start');
 await Promise.all([host,peer].map(page=>page.locator('[data-act="pause"]').waitFor()));
 const fleet=page=>page.evaluate(async code=>{
   const packet=await (await fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})})).json();
   return {...packet.state.fleet,slots:packet.state.actors.map(a=>a.id)}
 },code);
 const [one,two]=await Promise.all([fleet(host),fleet(peer)]);
 assert.equal(one.seed,two.seed);assert.equal(one.hp.length,88);
 if(slot!=null){assert.deepEqual(one.slots,[slot,slot]);assert.deepEqual(two.slots,[slot,slot])}
 console.log('双方已进入星海会战，舰队种子一致');
 const hit=host.waitForResponse(async response=>{
   if(!response.url().endsWith('/api/sync')||!response.ok())return false;
   const {state}=await response.json();
   return state.t>0&&state.actors[0].dealt>0&&state.actors[1].received>0
 },{timeout:45000});
 await host.keyboard.down('j');await hit;
 if(finish){
    const observe=async (page,title,result)=>{
       await page.waitForFunction(()=>window.beats?.length>=15);
       await page.screenshot({path:'shots/finish-online-'+title+'.jpg',quality:92});
       await page.locator('.winner').waitFor();
       const trace=await page.evaluate(()=>({title:[...new Set(titles)],ms:beats.at(-1)-beats[0],takedown:window.takedown}));
       console.log(title,trace);assert.deepEqual(trace.title,[title]);assert.ok(trace.ms>2400);
       assert.ok(trace.takedown.includes(primary));
       assert.equal(await page.locator('.winner').innerText(),result);
       return trace.takedown
    };
    const [win,loss]=await Promise.all([observe(host,'FINISH','VICTORY'),observe(peer,'DOWN','DEFEAT')]);
    assert.equal(win,loss);await host.keyboard.up('j')
 }else{
    await host.keyboard.up('j');console.log('已验证命中');await peer.reload();await peer.locator('[data-act="match:mode"]').click();await peer.locator('[data-act="online"]').click();await peer.locator('[data-act="pause"]').click();
    await peer.locator('[data-act="netLeave"]').click();await host.locator('.winner').waitFor();assert.equal(await host.locator('.winner').innerText(),'VICTORY')
 }
 assert.equal(await host.locator('.weapon-name').first().innerText(),primary);
 assert.equal(await host.locator('.weapon-share').first().innerText(),'100.0%');
 const total=Number(await host.locator('.scores b').nth(1).innerText());
 assert.ok(total>0);assert.equal(await host.locator('.weapon-report li b').innerText(),total.toLocaleString('en-US'));
 for(const [page,expected] of [[host,165],[peer,finish?125:0]]){
    const p=await page.evaluate(async()=>(await (await fetch('/api/pilot')).json()).profile);
    assert.equal(p.xp,expected);assert.equal(p.battles,Number(expected>0));
    if(expected){
      assert.equal(await page.locator('.pt-gain strong').innerText(),'+'+expected+' EXP');
      await page.locator('[data-act="pilot"]').click();
      assert.match(await page.locator('.pt-budget').innerText(),/可分配\s*2\s*点/);
      await page.locator('.pt-panel button[data-act="close"]').click()
    }
 }
 console.log('驾驶员经验核对通过',finish?'公平房胜负双方':'成长房对手退出');
 await host.locator('[data-act="netLeave"]').click();await host.locator('#net-rooms').waitFor();assert.deepEqual(errors,[]);
 console.log(finish?'PASS 双端实战击破、烟花时长、武器与胜负结算':'PASS 双端建房、入房、开战、命中、刷新重连、认输及结算');
}finally{await browser?.close();await new Promise(ok=>server.close(ok));await rm(dataDir,{recursive:true,force:true})}
