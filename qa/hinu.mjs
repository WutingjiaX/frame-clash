import {start} from './base.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {browser,page:p,path}=await start(1200,1200);const errors=[];
p.on('pageerror',e=>errors.push(e));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
try{
 await p.goto(path+'?unit=hinu');await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(async()=>{
  await document.fonts.ready;cancelAnimationFrame(game.raf);game.stepping=true;
  const g=game,{camera:c,renderer:r,rig,lobbyLand:t}=g;
  t.root.visible=false;t.scene.fog=null;t.scene.background=t.sun.color.clone().setHex(0x131b29);
  c.clearViewOffset();c.aspect=1;c.fov=19.8;c.updateProjectionMatrix();
  rig.pose({},.001,1,true);rig.root.position.y=0;
  window.take=(i,angle)=>{
    const side=i===1||i===3;
    const x=side?(i===1?-.23:.25):0;
    c.position.set(x,i===0?9.18:i===2?6.12:6.43,i===2?32.4:29.57);
    c.lookAt(x,4.354,0);
    rig.root.rotation.y=angle;
    r.render(t.scene,c);
    return r.domElement.toDataURL('image/jpeg',.977).split(',')[1]
  }
 });
 for(const [i,angle] of [0,Math.PI/2,Math.PI,-Math.PI/2,-.49].entries()){
    const data=await p.evaluate(([i,a])=>take(i,a),[i,angle]);
    fs.writeFileSync('shots/nu-000'+i+'.jpg',Buffer.from(data,'base64'))
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
