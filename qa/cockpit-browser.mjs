import assert from 'node:assert/strict';
import {start} from './base.mjs';

const {page,browser,path}=await start(1440,810);
const errors=[],requests=[];
page.on('pageerror',e=>errors.push(String(e)));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,600))});
page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
const shot=tag=>page.screenshot({path:'shots/seat-'+tag+'.jpg',quality:93,animations:'disabled'});
const step=(n=1,cmd)=>page.evaluate(([n,c])=>advance(n,c),[n,cmd]);
const click=item=>page.locator('button[data-act="'+item+'"]').first().click();
page.setDefaultTimeout(18000);
try{
   await page.context().setOffline(true);
   await page.goto(path+'?view=beam&unit=hinu');
   await page.waitForFunction(()=>window.game?.sim&&!game.restoring);
   await page.evaluate(async()=>{
      const g=game;cancelAnimationFrame(g.raf);g.stepping=true;
      await document.fonts.ready;g.s.music=g.s.volume=0;g.s.intro=false;g.ui.toast('',0);
      const read=g.input.read.bind(g.input);
      window.advance=(n=1,c)=>{
         g.input.read=c?()=>c:read;
         for(let i=0;i<n;i++){g.t+=1/60;g.updateSim(1/60)}
         const a=g.sim.player,q=g.cockpit;
         return {t:g.sim.t,on:q.active,id:a.id,seat:q.seat.actor?.key,player:a.key,offset:q.shift.toArray(),
            angle:q.twist.toArray(),pilot:q.pilot===a,eye:g.camera.position.distanceTo(a.p),
            fov:g.camera.fov,restored:q.masked.length===0&&g.renderer.autoClear,
            frames:g.renderer.info.render.calls,gl:g.renderer.getContext().getError()}
      }
   });
   assert.equal((await step()).on,false);await shot('chase');
   await page.keyboard.down('F2');await page.keyboard.down('F2');await page.keyboard.up('F2');
   let state=await step();assert.ok(state.on&&state.eye<7&&state.pilot&&state.restored);
   await shot('ground');
   // Observe both WebGL passes. The exterior is captured from the same
   // eye. Only the interior has the shell, lettering and its own depth.
   const physical=await page.evaluate(()=>{
      const g=game,deck=g.cockpit,r=g.renderer,original=r.render,passes=[];
      const tip=deck.shift.clone();
      window.samplePose=()=>{
         const d=g.cockpit,cam=g.camera,a=g.sim.player;
         return {
            x:d.lookX,y:d.lookY,look:d.looking,
            chassis:a.yaw,target:a.target?.key,
            head:d.eye.getWorldPosition(tip).distanceTo(cam.position),
            datum:d.panel.localToWorld(tip.set(0,.14,-2.17)).project(cam).toArray(),
            grips:d.hands.map(({grip,wrist,sleeve})=>{
               const socket=grip.localToWorld(wrist.clone());
               return socket.distanceTo(sleeve.localToWorld(tip.set(0,.296,0)))
            }),
            rail:d.rail.position.length(),neck:d.eye.position.length(),
            stick:d.hands[0].grip.rotation.x,hinge:d.release.rotation.x
         }
      };
      r.render=function(scene,cam){
         if(cam===g.camera&&scene===g.land.scene){
            const rt=this.getRenderTarget();
            passes.push([!!rt,!scene.getObjectByName('FlightDeck'),!scene.getObjectByName('Panorama'),
               rt===g.optics.color||rt===g.optics.simple])
         }
         if(scene===deck.interior){
            const u=deck.panel.material.uniforms;
            passes.push([cam===g.camera,deck.hull.parent===scene,!!scene.getObjectByName('FlightDeck'),
               !!scene.getObjectByName('Panel legends'),deck.eye.parent===deck.rail,deck.rail.parent===deck.cell,
               scene.getObjectByName('Panorama')===deck.panel,this.getRenderTarget()===null,
               u.src.value===g.optics.color?.texture||u.src.value===g.optics.simple?.texture,
               u.telemetry.value===deck.instruments.texture])
         }
         return original.call(this,scene,cam)
      };
      try{advance(1)}finally{r.render=original}
      return {passes,...samplePose()}
   });
   assert.ok(physical.passes.length===2&&physical.passes.every(pass=>pass.every(Boolean)),JSON.stringify(physical.passes));
   assert.ok(physical.head<1e-6&&physical.grips.every(d=>d<1e-6));
   await page.mouse.move(751,350);await page.mouse.down({button:'middle'});
   await page.mouse.move(445,487,{steps:6});await step(17);
   const left=await page.evaluate(()=>samplePose());
   assert.ok(left.x>.7&&left.y<-.45&&left.head<1e-6&&left.datum[0]>.45);
   assert.ok(Math.abs(left.chassis-physical.chassis)<.01);
   assert.equal(left.target,physical.target);await shot('side');
   await page.mouse.up({button:'middle'});
   assert.equal(await page.evaluate(()=>!!game.input.pulse.lock),false);
   await step(32);assert.ok(await page.evaluate(()=>samplePose().look<.004));
   await page.mouse.click(735,360,{button:'middle'});
   assert.equal(await page.evaluate(()=>game.input.read().lock),true);
   await page.keyboard.down('Alt');await page.mouse.move(768,591,{steps:4});await step(15);
   assert.ok(await page.evaluate(()=>samplePose().y<-.8));
   await shot('instruments');await page.keyboard.up('Alt');await step(32);
   assert.ok(await page.evaluate(()=>samplePose().look<.004));
   console.log('Cockpit and world use shared camera. Look travel',left.x,left.y);
   await page.keyboard.press('Backquote');assert.equal((await step()).on,false);
   await click('cockpit');assert.equal((await step()).on,true);
   await page.keyboard.down('w');state=await step(6);await page.keyboard.up('w');
   assert.ok(state.offset[2]>.009&&state.angle[0]>0);await shot('launch');
   const launch=await page.evaluate(()=>samplePose());
   assert.ok(launch.rail>.001&&launch.neck>.001&&launch.stick<-.1&&launch.hinge<-.03);
   assert.ok(launch.grips.every(d=>d<1e-6)&&launch.head<1e-6);
   assert.ok(Math.abs(launch.datum[1]-physical.datum[1])>.006);
   state=await step(7);assert.ok(state.offset[2]<0);await shot('brake');
   await page.keyboard.press('Escape');const paused=await step();
   assert.equal(paused.t,state.t);assert.deepEqual(paused.offset,state.offset);
   await page.keyboard.press('F2');assert.equal((await step()).on,true);
   await click('settings');await shot('settings');
   const setMotion=value=>page.locator('#cabinMotion').evaluate((el,v)=>{
      el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))
   },value);
   await setMotion(0);await click('close');
   assert.equal(await page.evaluate(()=>game.ui.modal),'pause');await click('resume');
   state=await step(9,{up:true,x:1});assert.deepEqual(state.offset.map(Math.abs),[0,0,0]);assert.deepEqual(state.angle.map(Math.abs),[0,0,0]);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('local-arena-v1-options')).cabinMotion),0);
   await page.evaluate(()=>{game.option('cabinMotion',100);game.option('shake',false)});
   assert.deepEqual((await step(9,{x:-1})).angle.map(Math.abs),[0,0,0]);
   await page.evaluate(()=>game.option('shake',true));
   const gamepad=await page.evaluate(()=>{
      const g=game,axes=[0,0,0,0],buttons=Array.from({length:17},()=>({pressed:false}));
      Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{buttons,axes,connected:true}]});
      const toggles=[];
      for(const on of [true,true,false,true,false]){
         buttons[8].pressed=on;g.input.poll();toggles.push(advance().on)
      }
      axes[2]=.9;axes[3]=.55;g.input.poll();advance(16);
      if(!(g.cockpit.lookX<-.75&&g.cockpit.lookY<-.4))throw Error('gamepad look');
      delete navigator.getGamepads;g.input.poll();advance(32);
      if(g.cockpit.looking>.005)throw Error('recentre');
      return toggles
   });
   assert.deepEqual(gamepad,[false,false,false,true,true]);
   // Render every chassis with its real rig. A second render, perspective
   // swap or an interrupted render must never leave objects on layer zero.
   const fleet=await page.evaluate(()=>{
      const g=game,results=[],ensure=(b,m)=>{if(!b)throw Error(m)};
      for(let id=0;id<7;id++){
         g.testDrive(id,id%2?0:3);
         g.sim.reset(401);g.sim.cd=0;
         let stat=advance(6,{z:1});
         const a=g.sim.player,rec=g.fx.rigs.get(a.key);
         ensure(stat.on&&stat.id===id&&stat.offset[2]>.008&&stat.eye<7&&stat.gl===0,'launch '+id);
         const masks=new Map();rec.rig.root.traverse(o=>masks.set(o,o.layers.mask));
         const draw=g.optics.draw,planes=g.renderer.clippingPlanes;
         g.optics.draw=()=>{
            const plane=g.renderer.clippingPlanes[0];
            ensure(plane&&Math.abs(plane.distanceToPoint(g.camera.position)+.72)<1e-5,'sensor plane');
            const outside=g.camera.localToWorld(g.camera.position.clone().set(0,0,-2));
            ensure(plane.distanceToPoint(outside)>0,'exterior plane');
            throw Error('simulated interrupted draw')
         };
         try{g.renderBattle(0)}catch(e){ensure(e.message==='simulated interrupted draw','unexpected render error')}
         finally{g.optics.draw=draw}
         for(const [o,m] of masks)ensure(o.layers.mask===m,'mask leak '+o.name);
         ensure(g.renderer.autoClear&&!g.cockpit.masked.length&&g.renderer.clippingPlanes===planes,'state leak');
         advance(8,{fire:true,fireTap:true});advance(6,{melee:true});
         g.command('cockpit');let chase=advance(2,{});
         ensure(!chase.on&&chase.gl===0&&chase.eye>7,'exit '+id);
         ensure(g.chase.punch.length()<.001,'stale camera impulse');
         g.command('cockpit');stat=advance(3,{block:true});
         ensure(stat.on&&stat.pilot&&stat.restored&&stat.gl===0,'enter '+id);
         results.push([id,stat.frames,masks.size]);
      }
      return results
   });
   console.log('Rig checks [pilot, draws, restored nodes]',JSON.stringify(fleet));
   const travel=await page.evaluate(()=>{
      const g=game;
      return [30,60,120].map(fps=>{
         g.testDrive(3,0);g.sim.reset(71);g.sim.cd=0;g.acc=0;
         g.input.read=()=>({z:1,x:.27});for(let i=0;i<fps/10;i++)g.updateSim(1/fps);
         const q=g.cockpit.seat;return [...q.offset.toArray(),...q.angle.toArray(),...g.sim.player.p.toArray()]
      })
   });
   assert.deepEqual(travel[0],travel[1]);assert.deepEqual(travel[0],travel[2]);
   const limits=await page.evaluate(()=>{
      const g=game,a=g.sim.player,b=a.target;
      b.p.copy(a.p);b.p.z-=24;a.yaw=0;a.spin=0;
      const t=advance(1,{});return [Math.abs(g.cockpit.yaw),a.yaw,t]
   });
   assert.ok(limits[0]<.17&&Math.abs(limits[1])<.17);await shot('behind');
   await page.evaluate(()=>{const g=game;g.start(null,{...g.cfg,map:3,watch:'ffa',slot:0,ally:2,other:6,enemy:3});advance(4,{})});
   await click('camera:2');state=await step();assert.equal(state.seat,state.player);assert.equal(state.id,2);
   await shot('watch');await click('camera:wide');assert.equal((await step()).on,false);
   await click('cockpit');assert.equal((await step()).on,true);
   for(const [mode,map] of [[1,0],[2,1],[4,2],[5,3],[6,3]]){
      const status=await page.evaluate(({mode,map})=>{
         const g=game;Object.assign(g.cfg,{slot:3,enemy:1,ally:2,other:6,mode,map});
         g.start();return advance(4,{fire:true})
      },{mode,map});
      assert.ok(status.on&&status.restored&&status.gl===0);await shot('mode-'+mode)
   }
   const lifecycle=await page.evaluate(()=>{
      const g=game;
      g.start(null,null,false,true);
      let started=advance(1,{}).on;
      for(let i=0;i<145&&!g.finale;i++)advance(1,{});
      const finale=!!g.finale,active=g.cockpit.active;g.home();
      return {started,finale,active,closed:!g.cockpit.pilot&&!g.cockpit.rig&&!g.cockpit.active&&g.camera.fov===34}
   });
   assert.deepEqual(lifecycle,{started:true,finale:true,active:false,closed:true});
   assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
   console.log('Cockpit camera, F2/backquote, gamepad View, settings, 30/60/120 Hz, seven pilots, modes, spectator and finish passed.')
}finally{await browser.close()}
