// Exercise the renderer using real training inputs, then put an opaque plane
// between a known ray and the camera to measure occlusion in the HDR buffer.
import {start} from './base.mjs';
import assert from 'node:assert/strict';

const {page,browser,path}=await start(1280,720);
const issues=[],requests=[];
page.on('pageerror',e=>issues.push(e.message));
page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,520))});
page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
try{
 await page.context().setOffline(true);
 await page.goto(path+'?view=motion&unit=hinu&take=6&quality=high');
 await page.waitForFunction(()=>window.game?.demo);
 assert.equal(await page.evaluate(()=>{
    cancelAnimationFrame(game.raf);game.stepping=true;
    return game.demo.index
 }),5);
 const observations=await page.evaluate(()=>{
    const g=game,d=g.demo;
    const trials=[];
    for(const [take,count] of [[5,230],[0,170],[2,184],[3,145]]){
       d.select(take);d.rate=1;
       const a=g.sim.player,fx=g.fx,b=fx.lightPaths;
       const peaks={channels:0,rays:0,sparks:0,flares:0,dropped:0};
       const triggers={},modes=new Set(),casts=new Set();
       let residue=0,charge=0,offset=0,measures=0;
       const old=fx.event.bind(fx);
       fx.event=(e,...args)=>{
          if(e.type==='beam'||e.type==='shoot'||e.type==='intercept'){
             const id=e.kind||e.type;triggers[id]=(triggers[id]||0)+1
          }
          return old(e,...args)
       };
       for(let j=1;j<=count;j++){
          d.frame(1/60);
          for(const k in peaks)peaks[k]=Math.max(peaks[k],b.stats[k]);
          for(const k of ['rays','sparks','flares']){
             const batch=b[k],n=b.stats[k];
             if(n!==batch.mesh.geometry.instanceCount)throw Error('bad instance count');
             if(j%6===0&&!batch.data.subarray(0,n*16).every(Number.isFinite))throw Error('invalid '+k);
          }
          if(take===5&&j===118)charge=b.stats.sparks;
          if(take===5&&b.channels.length&&j<180){
             const x=a.target.p.clone().project(g.camera).x;
             if(x<-.88||x>.88)throw Error('contact left the demo frame')
          }
          for(const r of b.channels)if(r.kind==='node')casts.add(r.index);
          for(const burst of b.bursts){
             modes.add(burst.mode);
             if(take===0&&burst.anchor?.a===a&&burst.tip&&burst.t<.12){
                const rig=fx.rigs.get(a.key).rig;
                const p=rig.guns[0].front.getWorldPosition(a.p.clone());
                offset=Math.max(offset,p.distanceTo(burst.tip));measures++
             }
          }
          if(b.drift.length&&b.stats.channels===0&&!g.sim.shots.length)residue=Math.max(residue,b.stats.sparks);
          if(take===5&&j===153){
             const state=()=>[d.tick,b.time,b.stats.sparks,b.rays.data[0],b.sparks.data[9],a.dealt].join('/');
             const before=state();d.resume(false);d.frame(.09);d.frame(.09);
             if(state()!==before)throw Error('pause advanced the emission');
             d.resume(true);
          }
       }
       trials.push({take,peaks,charge,residue,offset,measures,triggers,modes:[...modes],nodes:[...casts],end:{...b.stats}})
    }
    return trials
 });
 console.log('inputs',JSON.stringify(observations));
 const [mega,rifle,array,screen]=observations;
 assert.equal(mega.triggers.ult,11);
 assert.equal(mega.peaks.channels,1);
 assert.ok(mega.modes.includes('nova')&&mega.charge>120&&mega.peaks.sparks>450);
 assert.ok(mega.residue>10&&mega.end.sparks===0&&mega.end.channels===0);
 assert.ok(rifle.triggers.shoot&&rifle.triggers.charged&&rifle.residue>0);
 assert.ok(rifle.measures>3&&rifle.offset<.02);
 assert.deepEqual(array.nodes.sort(),[0,1,2,3,4,5]);
 assert.ok(array.peaks.channels>=4&&array.peaks.sparks>110&&array.modes.includes('metal'));
 assert.ok(screen.triggers.intercept>=3&&screen.modes.includes('guard'));
 assert.ok(observations.every(r=>r.peaks.dropped===0));
 const depth=await page.evaluate(()=>{
    const g=game,b=g.fx.lightPaths,r=g.renderer,c=g.camera,o=g.optics,gl=r.getContext();
    if(!o.enabled)return {direct:true};
    const wall=o.quad.clone();
    wall.geometry=new o.quad.geometry.constructor(1.4,1.4);
    wall.material=new o.quad.material.constructor({
       vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
       fragmentShader:'void main(){gl_FragColor=vec4(.01,.01,.01,1.);}'
    });
    const v=c.position.clone(),forward=c.getWorldDirection(v.clone()),right=v.clone().set(1,0,0).applyQuaternion(c.quaternion);
    wall.position.copy(v).addScaledVector(forward,4);
    wall.quaternion.copy(c.quaternion);
    g.land.scene.add(wall);
    function run(z,type){
       b.begin(0,c);
       const at=v.clone().addScaledVector(forward,z),p=at.clone().addScaledVector(right,-2),q=at.clone().addScaledVector(right,2);
       if(type===0)b.guide(p,q,.101,0x56bdff);
       if(type===1)b.sparks.put(p,q,.033,0,b.light.color,1.8);
       if(type===2)b.flares.put(at,forward,.85,0,b.light.color,2.2);
       b.finish();g.renderBattle(0);
       const target=o.emission;
       r.setRenderTarget(target);
       function sample(x){
          const buf=new Float32Array(4);
          gl.readPixels(Math.floor(x*target.width),Math.floor(.5*target.height),1,1,gl.RGBA,gl.FLOAT,buf);
          return +Math.max(buf[0],buf[1],buf[2]).toFixed(4)
       }
       const result={middle:sample(.5),left:sample(.307)};
       r.setRenderTarget(null);
       return result
    }
    const occluded=[],front=[];
    b.light.color.set(0x20beff);
    for(let j=0;j<3;j++){occluded.push(run(7,j));front.push(run(2,j))}
    wall.removeFromParent();wall.geometry.dispose();wall.material.dispose();
    b.begin(0,c);b.finish();g.renderBattle(0);
    return {occluded,front,cleared:o.mix.uniforms.hasEmission.value,glError:gl.getError()}
 });
 console.log('depth',JSON.stringify(depth));
 if(!depth.direct){
    assert.equal(depth.glError,0);
    assert.equal(depth.cleared,0);
    assert.ok(depth.occluded[0].left>0);
    assert.ok(depth.occluded.every(d=>d.middle===0)&&depth.front.every(d=>d.middle>.3))
 }
 // The direct path also runs without floating-point color attachments.
 const modes=await page.evaluate(()=>{
    const g=game,d=g.demo,o=g.optics,enabled=o.enabled,rows=[];
    for(const [quality,off] of [[0,false],[1,true],[1,false],[2,false]]){
       o.enabled=off?false:enabled;g.s.quality=quality;g.resize();d.select(0);
       for(let i=0;i<46;i++)d.frame(1/30);
       const b=g.fx.lightPaths;
       rows.push([quality,off,b.stats.rays,b.stats.sparks,g.renderer.getContext().getError(),b.rays.mesh.material.uniforms.sceneDepth.value===null])
    }
    return rows
 });
 console.log('quality / force direct / rays / sparks / GL / unbound',modes);
 for(const [,,r,s,err,reset] of modes)assert.ok(r>0&&s>0&&!err&&reset);
 const instant=await page.evaluate(()=>{
    const g=game;
    g.demo.control('exit');
    g.cfg={mode:3,slot:3,enemy:1,map:2,diff:1,drill:0};g.start();g.sim.cd=0;
    let n=0;
    g.input.read=()=>({fire:n===0,fireTap:n++===0});
    g.updateSim(.1);
    const b=g.fx.lightPaths,s=g.sim;
    return {pending:s.shots.length,hits:s.player.dealt,rays:b.stats.rays,drift:b.drift.length}
 });
 console.log('short-range shot',instant);
 assert.ok(instant.pending===0&&instant.hits>0&&instant.rays>0&&instant.drift>0);
 assert.deepEqual(issues,[]);assert.deepEqual(requests,[]);
 console.log('PASS shots, emitters, capacity, pause, depth, quality and fallback')
}finally{await browser.close()}
