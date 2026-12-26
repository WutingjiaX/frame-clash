import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page,browser,path}=await start(1280,720);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
try{
 await page.goto(path+'?view=physics&frame=3');
 await page.waitForFunction(()=>window.game?.sim&&!game.restoring);
 await page.evaluate(()=>{
    const g=game;cancelAnimationFrame(g.raf);g.stepping=true;g.audio.stop();g.s.volume=g.s.music=0;
    g.paint=g.renderBattle.bind(g);g.renderBattle=()=>{};
    const events=g.battleEvents.bind(g);
    g.battleEvents=rows=>{g.seen.push(...rows.map(e=>e.type));events(rows)};
    g.setup=slot=>{
       g.seen=[];g.testDrive(slot,0);
       const s=g.sim;s.cd=g.acc=0;s.brain=()=>({});s.cover=[];
       const a=s.player,b=a.target;
       a.p.set(0,0,0);a.yaw=0;b.p.set(0,0,7);b.yaw=Math.PI;
       g.advance(12)
    };
    g.advance=n=>{
       for(let i=0;i<n;i++){g.t+=1/60;g.updateSim(1/60)}
    };
    g.setup(3)
 });
 await page.keyboard.down('s');await page.keyboard.press('k');
 await page.evaluate(()=>game.advance(10));
 await page.keyboard.up('s');await page.keyboard.press('Shift');
 const launch=await page.evaluate(()=>{
    const g=game;g.advance(17);g.paint(1/60);
    return {events:g.seen,y:g.sim.player.p.y,gl:g.renderer.getContext().getError()}
 });
 console.log('launch',launch);assert.ok(launch.events.includes('pursue')&&launch.y>3&&!launch.gl);
 await page.screenshot({path:'shots/action-launch.jpg'});
 for(const slot of [0,1,2,3,4,5,6]){
    await page.evaluate(slot=>{
       const g=game;g.setup(slot);
       const a=g.sim.player,v=a.p.clone();
       g.sim.shots.push({a:a.target,b:a,p:v.set(0,4.1,10),v:v.clone().set(0,0,-125),radius:.3,life:.9,age:0,dmg:150,type:'bolt'})
    },slot);
    await page.keyboard.down('d');await page.keyboard.press('Shift');
    const r=await page.evaluate(()=>{
       const g=game,t=g.sim.t;g.advance(9);g.paint(1/60);
       return {events:g.seen,elapsed:g.sim.t-t,links:g.fx.echoes.pool[0]?.root.children.length,gl:g.renderer.getContext().getError()}
    });
    console.log(slot,'evade',r);assert.ok(r.events.includes('evade')&&r.links>5&&r.elapsed<.128&&!r.gl);
    if(slot===3)await page.screenshot({path:'shots/action-evade.jpg'});
    await page.keyboard.up('d');await page.keyboard.press('k');
    const end=await page.evaluate(()=>{
       const g=game;g.advance(48);
       return [g.sim.player.riposte,g.evadeSlow,g.fx.echoes.pool[0].root.children.length,g.seen.includes('style'),g.seen.includes('damage')]
    });
    assert.deepEqual(end,[0,0,0,true,true])
 }
 await page.evaluate(()=>{game.setup(3);game.sim.player.target.p.z=10});
 await page.keyboard.down('w');await page.keyboard.down('a');await page.keyboard.press('Shift');
 const pass=await page.evaluate(()=>{
    const g=game;g.advance(10);g.paint(1/60);
    const a=g.sim.player,b=a.target,d=b.p.clone().sub(a.p);
    const angle=Math.atan2(d.x,d.z);
    return {events:g.seen,view:g.chase.yaw,turn:a.yaw,angle,gl:g.renderer.getContext().getError()}
 });
 console.log('pass',pass);assert.ok(pass.events.includes('cross')&&!pass.gl&&Math.abs(pass.view)>Math.abs(pass.turn));
 await page.screenshot({path:'shots/action-cross.jpg'});
 assert.deepEqual(errors,[])
}finally{await browser.close()}
