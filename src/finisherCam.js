import {HINU,PT30} from './content/roster.js';
import {T,V,UP,sat,smoothstep} from './common.js';
import {glowTexture} from './geometry.js';

// Live second camera. Reuse the posed meshes without moving the combat rig
// or rendering the world twice. No control, aim or simulation time changes.
export class FinisherCam{
 constructor(){
    this.scene=new T.Scene();this.scene.background=new T.Color(0x061528);
    this.camera=new T.PerspectiveCamera(24,2,.065,43);
    this.view=new T.Vector4();this.scissor=new T.Vector4();this.size=new T.Vector2();
    this.back=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
       depthWrite:false,depthTest:false,uniforms:{tint:{value:new T.Color()},phase:{value:0}},
       vertexShader:`varying vec2 coord;
          void main(){coord=uv;gl_Position=vec4(position.xy,1.,1.);}`,
       fragmentShader:`varying vec2 coord;uniform vec3 tint;uniform float phase;
          void main(){
             vec2 p=coord;p.y-=p.x*.26;
             float j=floor(p.y*175.);
             float n=fract(sin(j*431.723)*319.17);
             float streak=pow(max(0.,sin(p.x*3.2+n*34.+phase*(31.+n*23.))),11.)*pow(n,5.);
             float k=.026+pow(1.-abs(coord.y-.48),6.)*.29+.37*streak;
             gl_FragColor=vec4(vec3(.005,.012,.03)+tint*k,1.);
             #include <colorspace_fragment>
          }`
    }));
    this.back.frustumCulled=false;this.back.renderOrder=-30;this.scene.add(this.back);
    this.fill=new T.DirectionalLight(0xa7d9ff,3.2);this.key=new T.DirectionalLight(0xffffff,4.1);
    this.scene.add(this.fill,this.key,new T.HemisphereLight(0xc9e9ff,0x504560,1.55));
    this.flare=new T.Sprite(new T.SpriteMaterial({map:glowTexture(),transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    this.scene.add(this.flare);this.links=[];this.left=0
 }
 start(a,name){
    if(a.st?.dragon)return; // The pilot cut-in leads straight into the full-frame sword impact.
    this.actor=a;this.name=name;this.left=this.duration=a.id===HINU||a.id===PT30&&!a.guard?1.03:.67
 }
 clear(){
    for(const m of this.links)m.removeFromParent();
    this.links.length=0;this.actor=null;this.box=null;this.left=0
 }
 draw(app,dt){
    const a=this.actor;
    if(!a)return;
    const rig=app.fx.rigs.get(a.key)?.rig;
    const pilot=app.portraits?.shot;
    if(!pilot)this.left-=dt;
    if(!rig?.head||a.dead||app.sim.player!==a||app.sim.result||app.cockpit.active||
       app.sim.watching||app.input.touch||!app.s.quality||this.left<=0){this.clear();return}
    // The pilot gets the opening beat, then wipe to the live weapon rig.
    this.box=null;
    if(pilot){
       // Leave room for the live rig after the portrait, clear of the first salvo.
       this.left=Math.min(this.duration,a.st.sf?.18:pilot.sword?.25:.38);
       return
    }
    const r=app.renderer,c=this.camera;
    const u=sat(1-this.left/this.duration),pull=smoothstep(u,.24,.87);
    const head=rig.head.getWorldPosition(V()),axis=V(0,0,1).applyQuaternion(rig.head.getWorldQuaternion(new T.Quaternion()));
    const aim=rig.eye?.getWorldPosition(V())||head.clone().addScaledVector(axis,.35);
    if(a.id===HINU)aim.addScaledVector(UP,.19);
    if(a.id===PT30)aim.addScaledVector(UP,.075);
    this.back.material.uniforms.tint.value.setHex(a.st.glow);
    this.back.material.uniforms.phase.value=u;
    const side=V().crossVectors(UP,axis).normalize();
    const distance=4.1+pull*10.3-u*.81;
    c.position.copy(head).addScaledVector(axis,distance).addScaledVector(side,(-.47+u*.69)*distance);
    c.position.y+=.31-.17*u;
    const point=aim.clone().addScaledVector(side,.45*(1-pull));
    point.y-=pull*1.93;c.lookAt(point);c.rotateZ(.082*(1-pull));
    this.key.position.copy(axis).addScaledVector(side,.64);this.key.position.y+=1;
    this.fill.position.copy(axis).negate().addScaledVector(side,-.6);this.fill.position.y+=.42;
    this.fill.color.setHex(a.st.glow);
    this.flare.position.copy(aim).addScaledVector(axis,.13);
    this.flare.material.color.setHex(a.id===HINU?0x3aff94:a.st.glow);
    this.flare.material.opacity=a.desk?0:(1-pull)*.93;
    this.flare.scale.set(1.3+2.8*Math.sin(Math.PI*u),.16,1);
    let count=0;rig.cradle.updateWorldMatrix(true,true);
    rig.cradle.traverseVisible(o=>{
       if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||o.material.transparent)return;
       let m=this.links[count++];
       if(!m){m=new T.Mesh(o.geometry,o.material);m.matrixAutoUpdate=false;this.links.push(m);this.scene.add(m)}
       m.visible=true;m.geometry=o.geometry;m.material=o.material;
       m.matrix.copy(o.matrixWorld);m.matrixWorldNeedsUpdate=true
    });
    for(let i=count;i<this.links.length;i++)this.links[i].visible=false;
    const {x:w,y:h}=r.getSize(this.size),width=Math.min(w*.35,h*.65),height=width*.38;
    this.box={x:.026,y:.282,w:width/w,h:height/h};
    c.aspect=width/height;c.updateProjectionMatrix();
    const clip=r.getScissorTest();r.getViewport(this.view);r.getScissor(this.scissor);
    try{
       const x=this.box.x*w,y=h*(1-this.box.y)-height;
       const k=Math.min(1,u*13,(1-u)*11);
       r.setViewport(x,y,width,height);
       r.setScissor(x,y+height*(1-k)*.5,width,height*k);
       r.setScissorTest(true);r.render(this.scene,c)
    }finally{
       r.setScissorTest(clip);r.setScissor(this.scissor);r.setViewport(this.view)
    }
 }
 frame(hud){
    if(!this.actor||!this.box)return;
    const b=this.box,u=1-this.left/this.duration,k=Math.min(1,u*13,(1-u)*11);
    const x=b.x*hud.w,w=b.w*hud.w,h=b.h*hud.h*k,y=(b.y+b.h*(1-k)*.5)*hud.h;
    const color=this.actor.st.ui;
    hud.rect(x,y,w,2,color);hud.rect(x,y+h,w,2,color);
    for(let i=0;i<4;i++)hud.bar(x+w-48+i*12,y-4,7,10,color,3);
    if(h>52){
       hud.bar(x,y+h-29,199,29,'#051423ef',9);
       hud.text(this.name,x+13,y+h-14,17,'#ffffff','left',undefined,750,0,174);
       hud.text('X  /  '+this.actor.st.code,x+w-13,y+h-16,16,color,'right','oxanium',800,3)
    }
 }
}
