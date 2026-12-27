// Real controls and browser render path. The fast-forward loop only feeds
// player commands to the normal 120 Hz simulation. It never edits ship HP.
import assert from 'node:assert/strict';
import {start} from './base.mjs';
const {page:p,path,browser}=await start(1536,864);
const errors=[];
p.on('pageerror',e=>errors.push(e.stack));
p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,444))});
try{
 await p.addInitScript(()=>{
    localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:1,volume:0,music:0,intro:false,shake:false}));
    localStorage.setItem('local-arena-v1-config',JSON.stringify({slot:3,enemy:5,ally:4,other:0}));
 });
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(()=>{cancelAnimationFrame(game.raf);game.stepping=true;game.audio.stop()});
 const click=act=>p.locator('[data-act="'+act+'"]').first().click();
 await click('match:mode');await click('config:mode:6');await p.locator('.matcher').waitFor();
 assert.equal(await p.locator('.hub-intro h2').textContent(),'舰队决战');
 await p.locator('.matcher footer [data-act=close]').click();await click('start');
 const skies=await p.evaluate(()=>{
    const g=game;
    return [109,110,111,110].map(seed=>{
       g.sim.reset(seed);g.updateSim(.017);
       const u=g.land.sky.material.uniforms;
       return [u.uEarthOrbit.value,u.sunDir.value.z>0,g.sim.orbitName]
    })
 });
 assert.deepEqual(skies,Array(2).fill([[false,false,'巨行星轨道'],[true,true,'地球圈']]).flat());
 const first=await p.evaluate(()=>{
    const g=game,s=g.sim;s.reset(110);s.cd=0;g.updateSim(.0167);
    return [s.mode,s.cfg.map,s.fleet.ships.length,s.actors.length]
 });
 assert.deepEqual(first,[6,3,16,4]);
 const tick=async(key)=>{
    await p.keyboard.press(key);
    return p.evaluate(()=>{const g=game,s=g.sim;g.updateSim(.03334);
        return {key:s.player.target.key,section:s.player.target.section,ship:s.player.target.shipId}})
 };
 assert.equal((await tick('t')).ship,1);
 assert.equal((await tick('z')).section,1);
 await p.keyboard.down('Period');
 await p.evaluate(()=>game.updateSim(.0334));
 await p.keyboard.up('Period');
 await p.evaluate(()=>game.updateSim(.0334));
 assert.deepEqual(await p.evaluate(()=>[game.sim.player.target.shipId,game.sim.player.target.section]),[1,1]);
 assert.equal((await tick('n')).section,5);
 await tick('Tab');
 // A hit gives the pilot a choice without moving the sight. Turning the
 // camera away must keep both the ship and the selected device identified.
 const response=await p.evaluate(()=>{
    const {sim:s,hud:h,camera}=game,a=s.player,shot=s.actors[3],ship=s.fleet.flag(1);
    s.lock(a,ship.ports[1]);
    s.damage(shot,a,35,'bolt',a.p.clone());
    const text=h.text,labels=[];
    h.text=function(label,...args){labels.push(String(label));return text.call(this,label,...args)};
    try{
       h.draw(s,camera,0);
       const away=camera.clone();
       away.position.copy(a.p);away.lookAt(a.p.clone().multiplyScalar(2).sub(a.target.p));away.updateMatrixWorld();
       h.marker(a,a.target,s,away);
       const edge=labels.some(t=>t.includes('锁定')&&t.includes(ship.name)&&t.includes('主炮阵列'));
       const prompt=labels.some(t=>t.includes('反锁来袭敌机'));
       // During an aerial recovery the center row belongs to the tech input.
       labels.length=0;a.launch=.45;h.draw(s,camera,0);a.launch=0;
       const recovery=labels.some(t=>t.includes('受身'))&&!labels.some(t=>t.includes('反锁来袭敌机'));
       return {held:a.target===ship.ports[1],edge,prompt,recovery,shortcut:labels.includes('反锁'),key:shot.key}
    }finally{h.text=text}
 });
 assert.ok(response.held&&response.edge&&response.prompt&&response.recovery&&response.shortcut,JSON.stringify(response));
 await p.mouse.click(720,410,{button:'middle'});
 assert.equal(await p.evaluate(()=>{game.updateSim(.0334);return game.sim.player.target.key}),response.key);
 await p.evaluate(()=>{
    const g=game,s=g.sim;s.reset(110);s.cd=0;g.input.clear();g.acc=0;
    window.sortie=kind=>{
       const s=g.sim,a=s.player,home=s.fleet.flag(0);
       while(!s.result&&s.t<300){
          const b=a.target,d=a.p.distanceTo(b.p),dy=b.p.y-a.p.y,aboard=a.deck>=0;
          const enemy=s.fleet.flag(1),exposed=!s.fleet.guards(enemy);
          const board=!aboard&&b.shipId===enemy.index&&!enemy.ports[0].hp;
          const c={z:d>(aboard?6:board?7:15)?1:0,dashHeld:d>52&&!aboard,fire:d<a.st.range-4&&!board,
            sub:!aboard&&d<90&&!a.sub,ex:!aboard&&!a.ex&&!a.act&&d<110,
            awaken:!aboard&&a.resolve>=100&&!a.awake&&!a.fatigue&&!a.act,
            ult:!aboard&&!a.act&&a.gauge>=100&&d<115&&!b.port&&!b.down,
            up:!aboard&&dy>4,down:!aboard&&dy< -3,salvo:!aboard&&!home.salvo,board,melee:d<(aboard?12:b.port?15:21),
            lock:!aboard&&!exposed&&!!b.port&&!!s.counterTarget(a)&&!(a.breakthroughUntil>s.t),
            order:!aboard&&((exposed&&b.shipId!==enemy.index)||(a.breakthroughUntil>s.t&&!b.port))};
          s.step(1/120,c);g.lastCmd=c;
          const batch=s.drain();
          g.battleEvents(batch);
          const stop=kind==='combat'&&s.t>.86||kind==='deck'&&a.deck===1&&a.latch>=1;
          if(!s.result&&(stop||Math.round(120*s.t)%16===0)){
             g.chase.update(s,g.land,.105);g.fx.update(s,g.camera,.105);
          }
          if(stop)break
       }
       g.updateSim(0);
       return {deck:a.deck,ap:a.hp,weapon:a.weaponDamage,breaches:a.breaches,t:s.t,
          winner:s.result?.winner,sinking:s.result?.sinking,shot:g.finale?.duration}
    }
 });
 for(const k of ['combat','deck','finish']){
    const state=await p.evaluate(k=>window.sortie(k),k);console.log(k,state);
    if(k==='deck')assert.equal(state.deck,1);
    if(k==='finish'){assert.equal(state.winner,0);assert.equal(state.sinking,1);assert.ok(state.breaches>=1);assert.equal(state.shot,12.4)}
    await p.screenshot({path:'shots/armada-'+k+'.jpg',quality:95})
 }
 for(const time of [.54,3.77,6.79,8.71,11.75]){
    const data=await p.evaluate(t=>{
       const g=game;
       g.finishTime=t;g.updateSim(0);
       return [g.screen,g.finale.parts.length,g.finale.parts.every(q=>Number.isFinite(q.body.position.length())),g.renderer.info.render.calls];
    },time);
    assert.deepEqual(data.slice(0,3),['battle',8,true]);
    await p.screenshot({path:'shots/sinking-'+time+'.jpg',quality:94})
 }
 await p.evaluate(()=>{game.finishTime=12.36;game.updateSim(.067)});
 assert.equal(await p.locator('.winner').innerText(),'VICTORY');
 assert.ok((await p.locator('.armada-report').innerText()).includes('对舰输出'));
 await p.screenshot({path:'shots/armada-win.jpg',quality:94,animations:'disabled'});
 await click('restart');await p.evaluate(()=>game.updateSim(.034));
 assert.equal(await p.evaluate(()=>game.sim.fleet.count(1)),8);
 await p.evaluate(()=>{
    const g=game,s=g.sim;s.reset(110);s.cd=0;window.sortie('finish');
    if(!g.finale||!s.result)throw Error('No second ending');
 });
 await p.keyboard.press('Enter');await p.evaluate(()=>game.updateSim(.0334));
 assert.equal(await p.evaluate(()=>game.screen),'result');
 await click('hangar');
 assert.equal(await p.evaluate(()=>game.screen),'home');
 const memory=await p.evaluate(()=>{
    const rows=[],g=game;
    for(let i=0;i<6;i++){
       g.start();
       const s=g.sim,a=s.player,b=s.fleet.flag(1).ports[3];
       s.cd=0;g.updateSim(.0167);
       a.wear[1]=1000;g.updateSim(.0167);
       for(const ship of s.escortsFor(a))s.fleet.strike(s,ship.ports[3],120000,ship.p);
       s.damage(a,b,120000,'bolt',b.p.clone());s.checkResult();g.battleEvents(s.drain());
       for(const t of [.2,4.26,7.8,10.3]){g.finishTime=t;g.updateSim(0)}
       g.home();g.renderLobby(1/60);
       if(g.finale||g.fx)throw Error('stale combat state');
       const r=g.renderer.info;rows.push([r.memory.geometries,r.memory.textures,r.programs.length])
    }
    return rows
 });
 console.log('hangar resources',JSON.stringify(memory));
 for(const row of memory.slice(2))assert.deepEqual(row,memory[1]);
 assert.deepEqual(errors,[]);
 console.log('flight, reactor, verdict, replay, skip and GPU resource cleanup OK')
}finally{await browser.close()}
