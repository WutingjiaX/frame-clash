import {V,smoothstep,lerp} from '../common.js';

// The wide frame is also the source of the selection panoramas. Drift back
// into the physical chase camera before input becomes live.
export const establishing={
 canopy:[[-67,38,4],[-19,55,46],[13,5,0],43],
 sonar:[[28,4,-62],[1,9,64],[-24,2,19],42],
 lifeline:[[-42,17,12],[2,5,49],[18,-7,4],45],
 vanguard:[[14,49,-126],[15,39,-55],[29,-9,12],44],
 sunpoint:[[-81,6,12],[0,42,64],[28,14,-16],45],
 ironwall:[[41,13,-9],[3,36,39],[-38,14,-8],47],
 sparks:[[21,18,-16],[-10,26,21],[21,22,3],46],
 breach:[[-56,37,19],[1,27,93],[31,7,-8],46],
 escape:[[-61,19,2],[39,33,87],[33,16,11],41],
 trail:[[-35,3,-8],[39,14,55],[34,8,-9],43],
 nightmare:[[-29,20,1],[62,30,85],[33,18,-5],33],
 tempest:[[35,26,32],[-11,44,106],[-23,14,-31],46],
 dakar:[[-69,29,2],[30,31,122],[33,16,-16],48],
 maelstrom:[[-7,12,-74],[32,51,90],[38,3,11],47],
 crossfire:[[-93,72,7],[24,29,-136],[9,-16,-41],52],
 dublin:[[20,17,-23],[-82,219,303],[-29,23,11],53],
 moussa:[[59,69,-28],[-10,33,58],[-15,-25,12],49],
 farewell:[[23,27,14],[-3,36,62],[-25,8,1],36],
 fifth:[[18,29,-16],[-51,62,120],[-40,16,-6],45],
 detonation:[[-43,18,3],[13,31,48],[19,17,-8],42],
 miracle:[[-33,11,-47],[1,88,122],[51,20,-3],42],
 industrial:[[11,19,-62],[16,38,21],[27,18,-3],36],
 torrington:[[-61,6,3],[0,14,49],[45,6,-11],36],
 rainbow:[[39,8,-49],[-14,39,88],[-50,16,2],44]
};
const closing={
 factory:[[31,19,-83],[-21,4,-46]],sun:[[-64,46,19],[81,66,281]],
 colossus:[[43,17,-16],[0,34,39]],carrier:[[-49,21,26],[2,30,95]],
 exodus:[[-48,39,-119],[-23,26,41]],afterglow:[[32,24,-133],[-34,26,-56]],
 fall:[[56,11,-117],[-71,45,214]],broadcast:[[-65,19,66],[34,25,121]],
 laser:[[74,16,86],[0,40,-215]],dublin:[[7,32,-102],[-53,83,122]],
 moussa:[[-63,1,49],[57,69,275]],fifth:[[127,92,32],[-50,71,273]],
 split:[[-36,28,-99],[35,36,84]],harbor:[[29,9,-39],[3,10,48]]
};
export function chronicleCamera(s,camera,look,player){
 const d=s.story;
 if(s.cd>0){
    const [origin,at,motion,fov]=establishing[d.id],u=1-s.cd/2.25;
    const eye=V(...origin).addScaledVector(V(...motion),u);
    const a=smoothstep(s.cd,.21,1.67);
    camera.position.lerp(eye,a);look.lerp(V(...at),a);
    camera.fov=lerp(camera.fov,fov-u*4,a);
    return
 }
 const exit=d.scene,key=exit?.key;
 if(d.field||key==='axis'||key==='rainbow'){
    const current=d.field,shield=d.id==='rainbow',age=current?current.elapsed:s.t-exit.t;
    const mix=current?smoothstep(age,0,.56):1;
    const lift=current?0:smoothstep(age,0,exit.duration);
    const pan=(shield?-.93:.95)*lift;
    const eye=player.clone().add(V((shield?10:-12)+pan*46,shield?6+lift*12:-2-lift*9,-17-28*lift));
    const goal=player.clone().add(V(shield?-1:2,(shield?5:1)+18*lift,(shield?16:2)+25*lift));
    camera.position.lerp(eye,mix);look.lerp(goal,mix);
    camera.fov=lerp(camera.fov,shield?56:58,mix);
    return
 }
 if(exit){
    const age=s.t-exit.t,u=smoothstep(age,.01,.42);
    if(closing[key]){
       const [eye,at]=closing[key],drift=age*5;
       camera.position.lerp(V(...eye).add(V(drift,drift*.3,-drift)),u);
       look.lerp(V(...at),u);
       camera.fov=lerp(camera.fov,46+age*1.25,u)
    }else{
       const yaw=s.player.yaw+age*.64-.44;
       const eye=player.clone().add(V(20*Math.cos(yaw),2.1+2*age,-20*Math.sin(yaw)));
       camera.position.lerp(eye,u);look.lerp(player,u);
       camera.fov=lerp(camera.fov,39+3*age,u)
    }
    return
 }
 if(d.nav){
    const dir=d.nav.at.clone().sub(player);
    if(dir.lengthSq()>.2){
       const u=smoothstep(d.age,0,.36);
       const toward=dir.normalize();
       const eye=player.clone().addScaledVector(toward,-19);
       eye.y=player.y+10;
       eye.x+=Math.cos(s.player.yaw)*6;eye.z-=Math.sin(s.player.yaw)*6;
       camera.position.lerp(eye,u*.69);
       look.lerp(player.clone().addScaledVector(toward,20),.61*u);
       camera.fov=lerp(camera.fov,58,u*.59)
    }
 }
}
