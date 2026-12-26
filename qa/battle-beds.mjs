import {start} from './base.mjs';
import assert from 'node:assert/strict';
const {browser,page,path}=await start(1100,680);
const errors=[];
page.on('pageerror',e=>errors.push(String(e)));
try{
 await page.context().setOffline(true);
 await page.goto(path+'?view=beam&frame=3');
 await page.waitForFunction(()=>window.game?.sim&&!game.restoring);
 // A direct URL may start the battle before the first browser gesture.
 await page.keyboard.press('j');
 await page.waitForFunction(()=>game.audio.beds?.field.voice&&game.audio.beds.score.voice);
 const report=await page.evaluate(async()=>{
   const g=game,a=g.audio,{score,field}=a.beds,delay=ms=>new Promise(r=>setTimeout(r,ms));
   cancelAnimationFrame(g.raf);g.stepping=true;g.s.intro=false;
   const check=(ok,label)=>{if(!ok)throw Error(label)};
   const active=async()=>{
      await Promise.all([score.loading,field.loading]);await delay(30);
      for(const l of [score,field])check(l.voice?.node.loop&&l.voice.node.loopStart>0&&l.voice.node.loopEnd<l.buffer.duration,'missing loop '+l.key)
   };
   const silent=()=>check(!score.voice&&!field.voice,'leaked background');
   let rows=[];
   await active();await delay(250);
   g.command('pause');silent();const pos=score.offset;check(pos>.1,'pause offset');
   g.command('resume');await active();check(score.offset===pos,'resume rewound');
   g.option('music',0);check(!score.voice&&field.voice,'mute music');
   g.option('ambience',0);silent();
   g.option('music',30);g.option('ambience',26);await active();
   g.option('volume',0);silent();g.option('volume',54);await active();
   a.drive(g.sim,true);check(field.level<.2,'cockpit');a.drive(g.sim,false);
   for(const [mode,map,watch] of [[0,0],[1,1],[3,2],[6,3],[0,1,'free'],[0,2,'ffa'],[3,1,'training'],[0,3,'campaign'],[6,3,'fleet']]){
      g.home();silent();Object.assign(g.cfg,{mode,map,blue:mode===1?2:1,red:mode===1?2:1});
      if(watch){g.command('watch',watch);g.command('playWatch')}else g.start();
      await active();check(g.screen==='battle'&&(!watch||g.sim.watching),'launch '+watch);
      check(score.key===(mode===6||watch==='campaign'?'fleet':'sortie'),'score '+watch);
      check(field.key===['dock','canyon','relay','orbit'][g.land.idx],'field '+field.key+' map '+g.land.idx);
      rows.push([watch||mode,score.key,field.key])
   }
   g.home();g.board.launch('luna2');await active();check(g.sim.mission&&score.key==='fleet','campaign');rows.push(['mission',score.key,field.key]);
   g.home();g.command('nuDemo','start');await active();g.demo.resume(false);silent();g.demo.resume(true);await active();
   g.home();silent();
   g.start();g.home();await delay(400);silent();
   return rows
 });
 console.log('Offline, pause, mix, loop limits, sorties, demo & teardown OK',report);
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
