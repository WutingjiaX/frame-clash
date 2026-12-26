import {PT30,SF} from '../src/common.js';
import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {page:p,browser,path}=await start(1280,800),errors=[];
p.on('pageerror',e=>errors.push(e.message));
const click=act=>p.locator('[data-act="'+act+'"]').first().click();
try{
 await p.context().setOffline(true);
 await p.addInitScript(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false})),axes=[0,0,0,0];
    const mock={id:'Xbox Wireless Controller',mapping:'standard',connected:true,buttons,axes};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[mock]});
    window.mock=mock;window.press=(...args)=>buttons.forEach((b,i)=>b.pressed=args.includes(i))
 });
 await p.goto(path+'?unit=huckebein');await p.waitForFunction(()=>window.game&&!game.restoring);
 await click('settings');await click('padmap');
 await p.locator('[data-bind=fire]').click();
 await p.evaluate(()=>press(0));await p.waitForFunction(()=>document.querySelector('[data-pick=fire]').value==='0');
 await p.evaluate(()=>press());
 assert.equal(await p.locator('[data-pick=melee]').inputValue(),'2');
 await p.locator('#gpZone').fill('25');
 await p.waitForTimeout(410);await p.screenshot({path:'shots/xbox.png'});
 await p.reload();await p.waitForFunction(()=>window.game&&!game.restoring);
 const data=await p.evaluate(()=>{
    const g=game,i=g.input;
    cancelAnimationFrame(g.raf);g.stepping=true;g.s.volume=g.s.music=0;
    g.testDrive(6,3);g.sim.cd=0;
    function get(...buttons){press(...buttons);i.poll();return i.read()}
    mock.axes[0]=.22;const idle=get();mock.axes[0]=.8;
    const shot=get(0),hold=get(0),strike=get(2),dash=get(10),ult=get(4,5),release=get(5);
    get();const sub=get(3);mock.connected=false;const offline=get();
    mock.connected=true;const again=get(3);get();get(9);const pause=g.ui.modal;
    get();get(0);const resumed=!g.ui.modal;get();
    return {idle,shot,hold,strike,dash,ult,release,sub,offline,again,pause,resumed,rows:g.hud.weaponRows(g.sim.player).map(r=>r[0])}
 });
 assert.equal(data.idle.x,0);
 assert.ok(data.shot.fireTap&&data.shot.x===.8&&data.hold.fire&&!data.hold.fireTap&&data.strike.meleeTap);
 assert.ok(data.dash.dashHeld&&data.ult.ult&&!data.ult.dashHeld&&!data.ult.sub&&!data.release.up&&data.sub.sub);
 assert.ok(!data.offline.subHeld&&data.offline.x===0&&data.again.sub);
 assert.ok(data.pause==='pause'&&data.resumed);
 assert.deepEqual(data.rows,['A','X','Y','B','LB+RB','RT+A']);
 await p.evaluate(()=>game.command('padmap'));await p.locator('#gpReset').click();
 assert.equal(await p.locator('[data-pick=fire]').inputValue(),'2');
 assert.equal(await p.locator('#gpZone').inputValue(),'18');
 await p.locator('[data-bind=gatling]').click();
 await p.evaluate(()=>{press(7);game.input.poll();press(7,2);game.input.poll();press();game.input.poll()});
 assert.equal(await p.locator('[data-pick=gatling]').inputValue(),'19');
 assert.equal(await p.locator('[data-pick=shieldBeam]').inputValue(),'18');
 await p.locator('#gpReset').click();
 await p.locator('[data-act=close]').last().click();
 const result=await p.evaluate(({PT30,SF})=>{
    const g=game,i=g.input;
    mock.axes[0]=0;
    const get=(...buttons)=>{press(...buttons);i.poll();return i.read()};
    const check=(v,msg)=>{if(!v)throw Error(msg)};
    get();
    const rows=[];
    for(const id of [0,1,2,4,5,PT30,SF,3]){
       g.testDrive(id,3);get();
       const s=g.sim,a=s.player;
       check(a.id===id,'start '+id+' vs '+a.id);
       s.cd=0;a.resolve=100;
       get(7);const cmd=get(7,6);
       check(cmd.awaken&&!cmd.block&&!cmd.fire&&!get(7,6).awaken&&!get(6).block,'awaken edge '+id);
       get();s.step(1/120,cmd);check(a.awake>0,'awaken '+id);
       a.awake=0;
       rows[id]=g.hud.weaponRows(a).map(r=>r[0]);
       check(get(2).fireTap&&get(0).meleeTap&&get(3).sub&&get(1).ex&&get(4,5).ult,'primary '+id);
       get();
       if(id===PT30){
          a.cutGauge=a.gauge=100;s.cover=[];a.target.p.copy(a.p);a.target.p.z+=16;
          get(7);const cut=get(7,0);
          check(cut.rail&&!cut.melee&&!cut.block&&!cut.ult&&!cut.vulcan,'RT+A only');
          check(!get(7,0).rail&&!get(0).melee&&!get().melee,'no repeat or release swing');
          s.step(1/120,cut);
          check(a.act?.kind==='overdriveCut'&&a.gauge===100&&a.cutGauge===0,'independent second ultimate');
          const rows=g.hud.weaponRows(a);
          check(rows[4][3]===1&&rows[5][3]===0,'separate meters')
       }
       if(a.st.sf){
          get(4);check(get().rail,'rail');
          check(get(7,0).vulcan&&!get(0).melee,'head cannon');get()
       }
    }
    const s=g.sim;
    function reset(){
       get();s.reset(114);s.cd=0;s.cover=[];s.brain=()=>({});
       const a=s.player,b=a.target;
       a.p.set(0,0,-10);b.p.set(0,0,5);a.yaw=0;a.resolve=a.gauge=100;
       return a
    }
    function tick(...buttons){const cmd=get(...buttons);s.step(1/120,cmd);return cmd}
    const clean=c=>!c.sub&&!c.subHeld&&!c.melee&&!c.ex&&!c.fire&&!c.lock&&!c.up&&!c.down;
    for(const [idx,name] of ['headGun','gatling','guardBeam','silo'].entries()){
       const a=reset(),mag=a.mag;
       check(clean(tick(7)),'RT');
       const c=tick(7,idx);
       check(a[name]>0&&a.mag===mag&&!a.act&&!c.melee&&!c.sub&&!c.lock,name+' '+JSON.stringify(c));
       if(idx===3)check(s.shots.filter(q=>q.type==='missile').length===4,'missiles');
       check(clean(tick(idx))&&clean(tick()),'RT release '+name);
       tick(7,idx);check(clean(tick(7))&&clean(tick()),'face release '+name)
    }
    let a=reset();tick(4);tick();check(a.nodes[0].state==='guard','barrier');
    a=reset();tick(4);tick(4,5);check(a.act?.support&&!tick(4).sub,'ultimate');
    a=reset();tick(3);check(a.nodes.some(n=>n.state==='hunt'),'funnels');
    a=reset();tick(1);check(a.act?.kind==='bazooka','rocket');
    a=reset();tick(0);check(a.act?.kind==='slash','sword');
    a=reset();const mag=a.mag;tick(2);tick();check(a.mag<mag,'rifle');
    a=reset();a.recovery=.05;tick(7,3);for(let n=0;n<16;n++)tick();
    check(!a.act&&!a.ex&&!a.silo,'queued rocket');
    a=reset();a.guardLock=.5;tick(7,2);tick();check(a.mag===mag,'guard rifle');
    g.ui.langPad=true;g.ui.guide();
    const tips=g.ui.layer.textContent;
    for(const k of ['LT+RT','RT+A','RT+B','RT+X','RT+Y','LB+RB','星环屏障'])check(tips.includes(k),'guide '+k);
    return rows
 },{PT30,SF});
 assert.deepEqual(result[3],['X','A','Y','LB','B','LB+RB','RT+A','RT+B','RT+X','RT+Y']);
 assert.deepEqual(result[SF],['X','A','LB','Y','B','LB+RB','RT+A']);
 assert.deepEqual(result[PT30],['X','A','Y','B','LB+RB','RT+A']);
 assert.deepEqual(errors,[]);console.log('PASS Xbox remap, persistence, deadzone, pause, reconnect, guide, 8 units, Hi-Nu attacks, chord release and guard safety')
}finally{await browser.close()}
