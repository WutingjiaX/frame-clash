import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {browser,page,path}=await start(1366,768);
const errors=[];
page.on('pageerror',e=>errors.push(e.stack));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,650))});
const shot=name=>page.screenshot({path:'shots/flare-'+name+'.jpg',quality:92});
const run=n=>page.evaluate(n=>game.run(n),n);
try{
 await page.goto(path+'?view=beam&unit=hinu&quality=high');
 await page.waitForFunction(()=>window.game?.sim&&!game.restoring);
 await page.evaluate(()=>{
    const g=game;g.stepping=true;g.s.music=g.s.volume=0;g.audio.stop();cancelAnimationFrame(g.raf);
    const render=g.renderBattle.bind(g),events=g.battleEvents.bind(g);
    g.battleEvents=rows=>{g.trace.push(...rows.map(x=>x.type));events(rows)};
    g.resetTest=id=>{
       g.trace=[];g.start(null,null,false,false,id);
       const s=g.sim,a=s.player,b=a.target;s.cd=g.acc=0;
       a.p.set(0,0,-15);b.p.set(0,0,20);a.yaw=0;b.hp=b.max=30000;
       g.run(3)
    };
    g.run=n=>{
       for(let i=0;i<n;i++){
          g.renderBattle=i===n-1?render:()=>{};g.t+=1/60;g.updateSim(1/60)
       }
       const a=g.sim.player,fx=g.fx;
       return {events:g.trace,gl:g.renderer.getContext().getError(),field:a.field,awake:a.awake,
          gauge:a.gauge,links:g.ultimateView?.links.length,cone:!!fx.rigs.get(a.key).cone?.visible,cuts:fx.impacts3D.cuts.length,
          holes:fx.impacts3D.scars.length}
    }
 });
 for(const i of [3,6,5,0,1,2,4]){
    await page.evaluate(i=>game.resetTest(i),i);
    await page.keyboard.press(i%2?'ControlLeft':'ControlRight');
    const r=await run(24);console.log(i,r);
    assert.ok(!r.gl&&r.awake>11&&r.gauge===100);
    if(i===3){assert.ok(r.field&&r.events.includes('beam'));await shot('aura')}
    await page.keyboard.press('x');
    const q=await run(11);assert.ok(!q.gl&&q.links>4,JSON.stringify(q));await shot('x'+i);
    await page.screenshot({path:'shots/detail-'+i+'.jpg',clip:{x:34,y:210,width:486,height:198}});
    if(i===6){await run(35);await shot('deploy')}
 }
 await page.evaluate(()=>game.resetTest(0));
 await page.keyboard.down('w');await page.keyboard.down('Shift');
 const dash=await run(6);await shot('dash');assert.ok(dash.cone&&!dash.gl);
 await page.keyboard.up('Shift');await page.keyboard.up('w');
 await page.evaluate(()=>{
    const g=game;g.resetTest(3);
    const s=g.sim,a=s.player,b=a.target,w=s.cover[0];
    a.p.set(w.x,0,w.near-5);b.p.set(w.x,0,w.far+8);a.yaw=0;
    g.run(14)
 });
 await page.keyboard.down('k');
 const cut=await run(13);console.log('wall',cut);assert.ok(cut.cuts&&!cut.gl);await shot('slice');
 const broken=await run(52);await page.keyboard.up('k');console.log('collapse',broken);
 assert.ok(broken.events.includes('collapse')&&!broken.gl);await shot('split');
 await page.evaluate(()=>{
    const s=game.sim,a=s.player;
    s.blast(a,a.p.clone().add({x:0,y:.3,z:8}),260,9,'mortar');a.wear[4]=1000
 });
 const mark=await run(35);assert.ok(mark.holes&&!mark.gl);await shot('mark');
 await page.keyboard.press('F2');await run(10);
 await page.evaluate(()=>{
    const s=game.sim,a=s.player;a.wear[0]=1000;
    s.damage(a.target,a,530,'shell',a.p.clone().add({x:4,y:4,z:3}))
 });
 const cabin=await run(2);assert.ok(!cabin.gl&&await page.evaluate(()=>game.cockpit.active));await shot('cabin');
 assert.deepEqual(errors,[])
}finally{await browser.close()}
