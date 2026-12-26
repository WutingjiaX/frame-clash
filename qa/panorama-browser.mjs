// Freeze the animation clock and advance the real simulation at 120 Hz.
// Observe each frame, including the WebGL state before/after a failed pass.
import {start} from './base.mjs';
import assert from 'node:assert/strict';

const {browser,page,path}=await start(1600,900);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))});
const capture=name=>page.screenshot({path:'shots/panorama-'+name+'.jpg',quality:95});
const turn=(x,y,tag)=>page.evaluate(([x,y,tag])=>snap(x,y,tag),[x,y,tag]);
try{
   await page.context().setOffline(true);
   await page.goto(path+'?view=cockpit&unit=hinu&map=orbit&quality=high');
   await page.waitForFunction(()=>window.game?.cockpit.active);
   await page.evaluate(async()=>{
      const g=game;cancelAnimationFrame(g.raf);g.stepping=true;
      await document.fonts.ready;
      g.s.volume=g.s.music=0;g.s.shake=true;g.s.intro=false;
      const q=g.cockpit,sim=g.sim;
      sim.reset(71);sim.cd=0;
      g.input.read=()=>({});
      const warnings=[];
      const watch=ctx=>{
         const texts=[],fill=ctx.fillText;
         ctx.fillText=function(s,...args){
            if(ctx===g.hud.ctx&&/受击$|炮弹 +0\./.test(s))warnings.push({s,x:args[0]/g.hud.w,y:args[1]/g.hud.h});
            texts.push(String(s));return fill.call(this,s,...args)
         };
         return texts
      };
      const hud=watch(g.hud.ctx),data=watch(q.instruments.c),physical=watch(q.avionics.c);
      window.advance=(count=1,cmd={})=>{
         g.input.read=()=>cmd;
         for(let i=0;i<count;i++){
            for(const group of [hud,data,physical,warnings])group.length=0;
            g.t+=1/120;g.updateSim(1/120)
         }
         const a=sim.player,cam=g.camera,u=q.panel.material.uniforms;
         const sensor=q.outside[0],pt=cam.getWorldDirection(q.path.clone());
         const frame=g.s.quality&&g.optics.enabled?g.optics.color:g.optics.simple;
         return {warnings:[...warnings],hud:[...hud],data:[...data],physical:[...physical],yaw:q.yaw,body:a.yaw,key:a.target?.key,distance:a.p.distanceTo(a.target.p),ventral:q.ventral,
            dir:pt.toArray(),speed:(a.motion?.velocity||a.v).length(),hp:a.hp,
            view:q.lookX,elevation:q.lookY,pass:u.src.value===frame.texture&&u.telemetry.value===q.instruments.texture,
            outside:sensor.distanceToPoint(pt.multiplyScalar(1.6).add(cam.position)),
            inside:sensor.distanceToPoint(cam.position),
            gl:g.renderer.getContext().getError(),restored:g.renderer.getRenderTarget()===null&&!q.masked.length&&!q.fins.length}
      };
      window.snap=(x,y,quality)=>{
         g.input.headDrag={alt:true};g.input.look={x,y};
         g.s.quality=quality;g.resize();return advance(75)
      };
      advance(5);q.hint=0
   });
   const check=frame=>{
      assert.ok(frame.pass&&frame.restored&&frame.gl===0);
      assert.ok(Math.abs(frame.outside-.88)<1e-5&&Math.abs(frame.inside+.72)<1e-5);
      for(const word of ['AP','速度','载荷','相对高度','升降','冲刺','推进','方位雷达','武器管制','星环浮游炮','重型火箭筒']){
         assert.ok(frame.data.includes(word),word)
      }
      for(const label of ['头部光学','左臂护盾','右臂火控','腿部液压','背部推进','浮游挂架'])assert.ok(frame.physical.includes(label),label);
      assert.ok(frame.hud.some(s=>s.includes('径向')));
      assert.ok(![...frame.data,...frame.hud,...frame.physical].some(s=>/NaN|undefined|Infinity/.test(s)))
   };
   const home=await turn(0,0,2);check(home);assert.ok(home.dir[2]>.99);await capture('forward');
   for(const [x,y,quality,key,axis,value] of [
      [1,0,2,'aft',2,-1],[-1,0,0,'aft-low',2,-1],[0,1,1,'sky',1,1],
      [0,-1,2,'ventral',1,-1],[.5,0,0,'left',0,1],[-.5,0,2,'right',0,-1]
   ]){
      const q=await turn(x,y,quality);check(q);
      assert.equal(q.key,home.key);assert.ok(Math.abs(q.body-home.body)<.001);
      assert.ok(Math.abs(q.dir[axis]-value)<.003,key+' '+q.dir);
      assert.ok(q.hud.some(t=>t.startsWith('机首 ')));
      if(key.startsWith('aft'))assert.ok(q.hud.some(t=>t.startsWith('后视')));
      if(key==='ventral')assert.ok(q.hud.some(t=>t.startsWith('下视透显'))&&q.ventral===1);
      else assert.equal(q.ventral,0);
      await capture(key)
   }
   const natural=await page.evaluate(()=>{
      const g=game,a=g.sim.player,s=g.sim;
      g.input.centerHead();advance(90);g.s.quality=2;
      const run=advance(23,{z:1}),brake=advance(56,{z:-1});
      s.reset(71);s.cd=0;g.hud.reset();advance(6);
      return {run,brake}
   });
   console.log('Velocity and distance',...[natural.run,natural.brake].map(r=>[r.speed,r.distance,r.hud.find(t=>/^(接近|远离|径向)/.test(t))]));
   assert.ok(natural.run.distance<home.distance&&natural.brake.distance>natural.run.distance);
   assert.ok(natural.run.hud.some(t=>t.startsWith('接近'))&&natural.brake.hud.some(t=>t.startsWith('远离')));
   for(const r of Object.values(natural))assert.ok(r.data.includes(String(Math.round(r.speed)).padStart(3,'0')));
   const warning=await page.evaluate(()=>{
      const g=game,s=g.sim,a=s.player,b=a.target;
      s.cover=[];s.cd=0;a.inv=0;
      const shell={key:++s.lastID,a:b,b:a,p:a.p.clone().add(a.p.clone().set(0,4,-38)),v:a.p.clone().set(0,0,98),type:'shell',radius:.53,dmg:300,life:2,age:0};
      s.shots.push(shell);
      const behind=advance(5);
      g.input.headDrag={alt:true};g.input.look={x:1,y:0};
      const front=advance(19);
      let impact;
      for(let k=0;k<40;k++){
         const f=advance();
         if(f.hp<behind.hp&&f.hud.some(t=>t.includes('受击'))){impact=f;break}
      }
      return {behind,front,impact}
   });
   const warn=q=>q.hud.find(t=>t.includes('炮弹 '));
   console.log('Cues',warn(warning.behind),warn(warning.front),warning.impact?.hud.filter(t=>t.includes('受击')));
   assert.match(warn(warning.behind),/^后方 炮弹\s+0\.\d{2} s$/);
   assert.match(warn(warning.front),/^前方 炮弹\s+0\.\d{2} s$/);
   assert.ok(warning.impact&&warning.impact.hp<warning.behind.hp);
   assert.ok(warning.impact.data.includes(String(warning.impact.hp)));
   assert.ok(warning.impact.hud.includes('前方受击'));
   assert.equal(warn(warning.impact),undefined,'resolved shell still forecast');
   for(const frame of Object.values(warning)){
      assert.ok(frame.warnings.length&&frame.warnings.every(({x,y})=>x>.75&&y<.145),'warning on top of recovery controls')
   }
   assert.ok(warning.impact.hud.includes('−'+(warning.behind.hp-warning.impact.hp)));
   await capture('impact');
   const mixed=await page.evaluate(()=>{
      const g=game,q=g.cockpit,s=g.sim;
      g.input.centerHead();s.reset(71);s.cd=0;advance(40);
      const a=s.player,rig=g.fx.rigs.get(a.key).rig,groups=rig.motion.batches;
      // Mixed deployed and stowed links including a gap in the index list.
      a.nodes[1].state=a.nodes[4].state='hunt';a.nodes[1].time=a.nodes[4].time=.31;
      const before=groups.map(({mesh})=>[mesh.count,mesh.layers.mask,mesh.instanceMatrix.array.slice()]);
      const draw=g.optics.draw;let visible=[];
      try{
         g.optics.draw=()=>{
            visible=groups.map(({mesh,links},j)=>{
               const source=before[j][2],m=mesh.instanceMatrix.array;
               const indices=links.flatMap((o,k)=>['1','4'].includes(o.name.at(-1))?[k]:[]);
               const same=indices.every((k,i)=>m.subarray(i*16,i*16+16).every((v,l)=>v===source[k*16+l]));
               return mesh.count===indices.length&&same&&!!mesh.layers.mask
            });
            throw Error('interrupted')
         };
         g.renderBattle(0)
      }catch(e){if(e.message!=='interrupted')throw e}
      finally{g.optics.draw=draw}
      const restored=groups.every(({mesh},j)=>mesh.count===before[j][0]&&mesh.layers.mask===before[j][1]&&
         mesh.instanceMatrix.array.every((v,i)=>v===before[j][2][i]));
      return {visible,restored:restored&&!q.masked.length&&!q.fins.length&&g.renderer.getRenderTarget()===null}
   });
   assert.ok(mixed.restored&&mixed.visible.length&&mixed.visible.every(Boolean),JSON.stringify(mixed));
   assert.deepEqual(errors,[]);
   console.log('PASS full sphere, six axes across three qualities, live radial speed, damage, threat and fin visibility',
      warn(warning.behind),warn(warning.front),warning.impact.hp)
}finally{await browser.close()}
