import assert from 'node:assert/strict';
import fs from 'node:fs';
import {start} from './base.mjs';

const {browser,page,path}=await start(1280,800),errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
try{
 await page.goto(path+'?unit=mark42');await page.waitForFunction(()=>window.ready&&!game.restoring);
 await page.evaluate(async()=>{await document.fonts.ready;cancelAnimationFrame(game.raf);game.stepping=true;game.appear=0;game.renderLobby(1)});
 assert.equal(await page.locator('.weapon.active .sel-name').innerText(),'流星 42');
 await page.screenshot({path:'shots/mark42-hangar.jpg',quality:94});
 const turntable=await page.evaluate(()=>{
    const {rig,camera,renderer,lobbyLand}=game,scene=lobbyLand.scene;
    const board=document.createElement('canvas');board.width=1360;board.height=820;
    const brush=board.getContext('2d');brush.fillStyle='#192331';brush.fillRect(0,0,1360,820);
    const wasVisible=lobbyLand.root.visible,wasBackground=scene.background,angle=rig.root.rotation.y;
    lobbyLand.root.visible=false;scene.background=null;
    const cam=camera.clone();cam.clearViewOffset();cam.fov=18;cam.updateProjectionMatrix();
    const draw=(yaw,top,distance,left,span,height,label)=>{
       rig.root.rotation.y=yaw;cam.position.set(0,top+.15,distance);cam.lookAt(0,top,0);cam.updateMatrixWorld();
       renderer.render(scene,cam);const frame=renderer.domElement,sourceWidth=frame.height*span/height;
       brush.drawImage(frame,(frame.width-sourceWidth)/2,0,sourceWidth,frame.height,left,0,span,height);
       brush.font='bold 13px monospace';brush.fillStyle='#e3c495';brush.fillText(label,left+16,height-13);
    };
    draw(0,4.26,26.8,0,320,755,'01 / FRONT');draw(-1.57,4.26,26.8,320,265,755,'02 / PROFILE');
    draw(Math.PI,4.26,26.8,585,320,755,'03 / REAR');draw(-.24,6.51,10.4,905,455,755,'04 / THREE-BAND VISOR');
    brush.fillStyle='#e3c495';brush.font='bold 25px monospace';brush.fillText('COMET 42  /  ARMOR STUDY',16,796);
    rig.root.rotation.y=angle;lobbyLand.root.visible=wasVisible;scene.background=wasBackground;game.renderLobby(0);
    return board.toDataURL('image/jpeg',.94).split(',')[1]
 });
 fs.writeFileSync('shots/mark42-turntable.jpg',Buffer.from(turntable,'base64'));
 await page.evaluate(()=>{
    game.cfg.mode=3;game.cfg.map=2;game.s.intro=false;game.start();game.sim.cd=0;
    game.input.read=()=>({});game.updateSim(1/60);
 });
 for(const [action,steps] of [['fire',4],['sub',74],['ult',160]]){
    const stats=await page.evaluate(({action,steps})=>{
       const sim=game.sim,owner=sim.player;
       const advance=(input={})=>{
          sim.step(1/120,input);for(const event of sim.drain())game.battleEvent(event);
          if(++ticks%4===0){game.chase.update(sim,game.land,1/30);game.fx.update(sim,game.camera,1/30)}
       };
       let ticks=0;
       if(action==='ult')for(let index=0;index<110;index++)advance();
       advance({[action]:true});for(let index=0;index<steps;index++)advance();
       game.updateSim(1/60);
       const rig=game.fx.rigs.get(owner.key).rig;
       return {actors:sim.actors.length,suits:game.fx.bits.size,damage:owner.dealt,
          finite:rig.bones.every(bone=>bone.matrixWorld.elements.every(Number.isFinite))&&game.camera.matrixWorld.elements.every(Number.isFinite)};
    },{action,steps});
    assert.ok(stats.finite);if(action==='ult'){assert.equal(stats.suits,5);assert.equal(stats.actors,2);assert.ok(stats.damage>0)}
    await page.screenshot({path:`shots/mark42-${action}.jpg`,quality:92});
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
