import {T,V,damp,PI} from './common.js';

// Borrow the exact workshop surface, including its baked recesses and live
// ceramic coating. No second asset, material, or change to the actor's pose.
export function helmetStudio(app){
 const part=app.rig.head.getObjectByName('head-plating');
 const scene=new T.Scene(),turn=new T.Group(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,10);
 scene.environment=app.lobbyLand.scene.environment;
 const head=new T.Mesh(part.geometry,part.material);
 const sf=app.rig.sf,impulse=app.rig.impulse;
 if(impulse){
    const optic=app.rig.head.getObjectByName('microOptics-plating');
    if(optic)head.add(new T.Mesh(optic.geometry,optic.material))
 }
 head.position.set(0,impulse?-.481:sf?-.352:-.356,sf?-.092:-.056);
 turn.add(head);scene.add(turn);
 camera.position.z=3;
 const sun=(color,energy,x,y,z)=>{
    const light=new T.DirectionalLight(color,energy);
    light.position.set(x,y,z);scene.add(light)
 };
 scene.add(new T.HemisphereLight(0xe9f4ff,0x98a8bf,1.33));
 sun(0xfff6e9,3.05,-3,5,4);
 sun(0xe2ecff,.92,4,1,2);
 sun(0xb1d8ff,3.24,2,3,-4);
 // The mechanical post inserts into the torso. Stop at the mounting face
 // when showing the detached shell. The plane is always in helmet space.
 const socket=new T.Plane(V(0,1,0),impulse?.333:sf?.46:.242),planes=[new T.Plane()];
 const view={yaw:-.58,pitch:.085,zoom:1};
 Object.assign(app.orbit,view);
 return dt=>{
    const r=app.renderer,target=app.orbit;
    for(const key of ['yaw','pitch','zoom']){
       const delta=target[key]-view[key];
       view[key]=Math.abs(delta)<1e-5?target[key]:damp(view[key],target[key],19,dt)
    }
    turn.rotation.set(view.pitch,view.yaw,0);
    // Zoom towards the visor instead of losing the mask below the viewport.
    turn.position.y=.42*Math.max(0,1-view.zoom);
    head.updateWorldMatrix(true,false);
    planes[0].copy(socket).applyMatrix4(head.matrixWorld);
    const aspect=app.camera.aspect;
    const size=(impulse?1.167:sf?.93:.866)*view.zoom*Math.max(1,(impulse?1.23:sf?1.16:1.05)/aspect);
    camera.top=size;camera.bottom=-size;
    camera.left=-size*aspect;camera.right=size*aspect;
    camera.updateProjectionMatrix();
    const previous=r.clippingPlanes;
    r.clippingPlanes=planes;
    try{r.render(scene,camera)}finally{r.clippingPlanes=previous}
 }
}

export function aimHelmet(orbit,angle){
 const yaw={front:0,quarter:-.58,side:-PI/2,back:-PI}[angle];
 const delta=yaw-orbit.yaw;
 orbit.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta));
 orbit.pitch=angle==='quarter'?.085:0;
 orbit.zoom=1
}
