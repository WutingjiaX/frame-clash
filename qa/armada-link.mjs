// Isolated temporary server, two browser contexts, no accounts in the live lobby.
import assert from 'node:assert/strict';
import {start} from './base.mjs';
import {createArena} from '../server/http.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dataDir=await mkdtemp(join(tmpdir(),'armada-link-'));
const server=createArena({dataDir,htmlFile:'test.html'});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url=`http://127.0.0.1:${server.address().port}/?view=online`,errors=[];
const {browser}=await start(960,540);
try{
 async function pilot(name){
    const page=await browser.newPage({viewport:{width:1056,height:594}});
    page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,240))});
    page.setDefaultTimeout(50000);
    await page.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:0,volume:0,music:0})));
    await page.goto(url);
    await page.fill('#net-name',name);await page.fill('#net-password','test-passwd-191');
    await page.click('[value=register]');await page.locator('#net-unit').selectOption('3');
    return page
 }
 const [one,two]=await Promise.all([pilot('晨星号'),pilot('赤潮号')]);
 const click=(p,k)=>p.locator('[data-net="'+k+'"]').first().click();
 await one.selectOption('#net-format','fleet');
 await one.selectOption('#net-blue','1');
 assert.equal(await one.locator('#net-map').inputValue(),'3');
 assert.ok(await one.locator('#net-map').isDisabled());
 await click(one,'create');
 await two.locator('#net-rooms').getByText('舰队决战',{exact:false}).waitFor();
 await two.fill('#net-code',await one.locator('.room-code').innerText());await two.click('button[value="join"]');
 await Promise.all([click(one,'ready'),click(two,'ready')]);await click(one,'start');
 await Promise.all([one,two].map(p=>p.waitForFunction(()=>game.sim?.armada&&game.sim.t>0)));
 console.log('authoritative start');
 await one.keyboard.press('t');await one.waitForFunction(()=>game.sim.player.target?.shipId===1);
 await one.keyboard.press('y');
 await one.waitForFunction(()=>game.sim.t>1);
 assert.deepEqual(await one.evaluate(()=>[game.sim.fleet.guards(game.sim.fleet.flag(1)),game.sim.fleet.flag(0).salvo,game.sim.player.shipDamage]),[7,0,0]);
 await one.keyboard.press('t');await one.waitForFunction(()=>!game.sim.player.target?.port);
 await one.keyboard.press('t');await one.waitForFunction(()=>game.sim.player.target?.shipId>1);
 await one.keyboard.press('y');
 // Do not wait for a server round trip between a ship and device selection.
 await two.keyboard.press('t');await two.keyboard.press('z');
 await one.waitForFunction(()=>game.sim.player.target?.shipId>1&&game.sim.player.shipDamage>0);
 await two.waitForFunction(()=>game.sim.actors[0].shipDamage>0&&game.sim.player.target?.shipId===0&&game.sim.player.target.section===1);
 const get=p=>p.evaluate(()=>{
    const s=game.sim,a=s.player;
    return {armada:s.armada,ships:s.fleet.ships.length,seed:s.fleet.seed,hue:s.fleet.flag(0).index,
      earth:game.land.sky.material.uniforms.uEarthOrbit.value,
      player:a.key,home:a.team,target:a.target.shipId,enemy:a.target.team,sec:a.target.section,
      damage:s.actors[0].shipDamage,ping:s.t,position:a.target.p.toArray(),error:game.online.problem}
 });
 const [a,b]=await Promise.all([get(one),get(two)]);
 console.log({a,b});
 assert.equal(a.seed,b.seed);assert.equal(a.ships,16);assert.equal(b.ships,16);
 assert.equal(a.earth,a.seed%2===0);assert.equal(a.earth,b.earth);
 assert.deepEqual([a.home,b.home,a.enemy,b.enemy],[0,0,1,1]);
 assert.deepEqual([a.hue,b.hue,b.sec],[0,1,1]);assert.ok(a.target>1);assert.ok(a.damage&&b.damage);
 await one.screenshot({path:'shots/armada-host.jpg'});await two.screenshot({path:'shots/armada-guest.jpg'});
 await two.reload();await two.waitForFunction(()=>game.sim?.armada&&game.sim.player.key===2&&game.sim.player.target?.port);
 const recovered=await get(two);assert.ok(recovered.damage>=b.damage);assert.equal(recovered.seed,b.seed);assert.equal(recovered.hue,1);
 assert.equal(recovered.earth,a.earth);
 console.log('rejoined',recovered.ping);
 assert.deepEqual(errors,[])
}finally{
 await browser.close();server.closeAllConnections();await new Promise(ok=>server.close(ok));await rm(dataDir,{recursive:true,force:true})
}
