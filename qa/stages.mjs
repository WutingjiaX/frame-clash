import {start} from './base.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {browser,page:p,path}=await start(880,460);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
try{
 await p.goto(path);await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(()=>{cancelAnimationFrame(game.raf);game.stepping=true;game.s.volume=0;game.s.intro=false});
 for(let map=0;map<4;map++){
  const pixels=await p.evaluate(map=>{
    const g=game;
    g.cfg={mode:3,slot:0,enemy:1,map,diff:1};g.start();g.sim.reset(1723);g.sim.cd=0;g.fx.root.visible=map===3;
    const cam=g.camera,renderer=g.renderer;
    if(map===3){
       for(let i=0;i<220;i++)g.sim.step(1/120,{});
       const u=g.sim.fleet.units[0],pivot=cam.clone();
       pivot.position.copy(u.p);pivot.lookAt(u.p.clone().add(u.v));
       cam.position.copy(u.p).add(u.p.clone().set(88,33,-79).applyQuaternion(pivot.quaternion));
       cam.lookAt(u.p);cam.fov=41
    }else{
       cam.position.set(...[[-17,12,-46],[-36,24,32],[9,12,-51]][map]);
       cam.fov=58;
       cam.lookAt(...[[0,8,0],[13,12,-14],[0,14,0]][map])
    }
    cam.updateProjectionMatrix();cam.updateMatrixWorld();g.land.update(cam,g.sim.player.p,4.3);
    if(map===3)g.fx.update(g.sim,cam,.016);
    const gl=renderer.getContext();const jpeg=[];
    for(const q of [0,1,2,1]){
      g.s.quality=q;g.resize();g.renderBattle(.016);
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error on map '+map+' at quality '+q);
      jpeg.push(renderer.domElement.toDataURL('image/jpeg',.91).split(',')[1]);
    }
    return jpeg;
  },map);
  for(const value of pixels)assert.ok(value.length>8000);
  fs.writeFileSync((process.argv.includes('--save')?'assets/':'shots/')+'map'+map+'.jpg',Buffer.from(pixels[2],'base64'));
 }
 assert.deepEqual(errors,[]);console.log('Rendering OK on all maps (0,1,2,1)')
}finally{await browser.close()}
