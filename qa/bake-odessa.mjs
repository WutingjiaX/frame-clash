// Render the chapter navigation backgrounds directly from the Blender rigs.
// Keep the left side clear for the title and the lowest strip for waypoints.
import {start} from './base.mjs';
import {writeFile} from 'node:fs/promises';
const {browser,page,path}=await start(2240,420);
const errors=[];
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,186))});
page.on('pageerror',err=>errors.push(err.message));
try{
 await page.context().setOffline(true);
 await page.goto(path+'?unit=hinu&quality=high');
 await page.waitForFunction(()=>window.game&&!game.restoring);
 for(const [mission,eye,at,fov] of [
    ['medea',[-32,36,34],[28,27,85],17],
    ['trinity',[3,4,-18],[16,3,44],15],
    ['odessa-final',[-18,14,33],[-16,13,4],13]
 ]){
    const image=await page.evaluate(({mission,eye,at,fov})=>{
       const g=game,c=g.camera;
       g.stepping=true;cancelAnimationFrame(g.raf);
       if(g.sim)g.home();
       g.board.launch(mission);g.updateSim(.08);
       if(g.sim.odessa.trio){
          for(const [i,b] of g.sim.bots.entries()){
             b.p.set(13*(i-1),0,i===1?29:39);b.yaw=Math.PI+(i-1)*.09
          }
          g.updateSim(.033);g.campaignArt.front.run.strip.visible=false
       }
       if(g.sim.odessa.final)g.campaignArt.front.circle.visible=false;
       g.fx.rigs.get(g.sim.player.key).rig.root.visible=false;
       c.position.set(...eye);c.lookAt(...at);c.fov=fov;c.aspect=2240/420;
       c.updateProjectionMatrix();c.updateMatrixWorld();g.land.update(c,c.position,0);
       g.renderBattle(0);
       return g.renderer.domElement.toDataURL('image/webp',.865).split(',')[1]
    },{mission,eye,at,fov});
    if(errors.length)throw Error(errors.join(' '));
    const bytes=Buffer.from(image,'base64');
    if(bytes.toString('ascii',8,12)!=='WEBP'||bytes.length<10000)throw Error('Bad banner for '+mission);
    await writeFile('assets/'+mission+'.webp',bytes)
 }
}finally{await browser.close()}
