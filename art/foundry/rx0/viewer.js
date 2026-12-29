import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {readRigid} from '../../../src/rigid.js';
import {nuSurface} from '../../../src/nuSurface.js';
import bytes from '../../../assets/foundry/unicorn.glb.gz';

async function start(){
 const {nodes,animations}=await readRigid(bytes);
 const scene=new T.Scene(),mat=nuSurface({value:0}),parts=new Map();
 for(const [id,n] of nodes){
   const link=n.geometry?new T.Mesh(n.geometry,mat):new T.Group();
   link.name=id;
   link.position.copy(n.position);link.quaternion.copy(n.quaternion);link.scale.copy(n.scale);
   parts.set(id,link);
 }
 for(const [id,n] of nodes)(n.parent?parts.get(n.parent):scene).add(parts.get(id));
 const clip=T.AnimationClip.findByName(animations,'NT-D');
 if(!clip)throw Error('NT-D clip missing');
 const mixer=new T.AnimationMixer(scene);
 const action=mixer.clipAction(clip);
 action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();action.paused=true;
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
 document.body.append(renderer.domElement);
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.79;
 const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
 scene.environment=pmrem.fromScene(room,.04).texture;
 scene.environmentIntensity=.56;room.dispose();pmrem.dispose();
 for(const [color,i,x,y,z] of [[0xfff4e6,1.98,5,9,6],[0xaacfff,1,-6,2,4],[0xc4e7ff,3,3,4,-5]]){
   const light=new T.DirectionalLight(color,i);light.position.set(x,y,z);scene.add(light);
 }
 const cam=new T.PerspectiveCamera(15,1,.05,180);
 const controls=new OrbitControls(cam,renderer.domElement);
 controls.minDistance=2;controls.maxDistance=100;
 const slider=document.querySelector('input'),state=document.querySelector('#state');
 const go=document.querySelector('#go'),gear=document.querySelector('#gear');
 let t=0,goal=0,focus=false,last=0;
 const draw=()=>renderer.render(scene,cam);
 function pose(){
   action.time=t*clip.duration;mixer.update(0);
   slider.value=Math.round(t*1000);
   state.textContent=t===0?'UNICORN　/　独角兽模式':t===1?'NT-D　/　毁灭模式':'NT-D　/　'+Math.round(t*100)+'%';
   document.body.classList.toggle('open',t>.5);
   go.textContent=goal>.5?'Ctrl　还原':'Ctrl　觉醒';
   if(focus){
     const dy=8.635+t*.47-controls.target.y;
     controls.target.y+=dy;cam.position.y+=dy;
   }
   draw();
 }
 function toggle(){
   goal=goal>.5?0:1;
   if(!last){last=performance.now();requestAnimationFrame(frame)}
 }
 function frame(now){
   const dt=Math.min(.068,(now-last)/1000);last=now;
   t=T.MathUtils.clamp(goal>t?Math.min(t+dt,goal):Math.max(t-dt,goal),0,1);
   pose();
   if(t!==goal)requestAnimationFrame(frame);else last=0;
 }
 function view(angle,head=false){
   focus=head;
   const y=head?8.635+t*.47:4.76,z=head?.14:0;
   const dist=(head?3.48:12.36)/Math.tan(cam.fov*Math.PI/360)/2/Math.min(1,cam.aspect/(head?1:.695));
   controls.target.set(0,y,z);
   cam.position.set(dist*Math.sin(angle),y,z+dist*Math.cos(angle));controls.update();draw();
 }
 function resize(){
   cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);draw();
 }
 resize();view(.56);pose();
 addEventListener('resize',resize);controls.addEventListener('change',draw);
 document.querySelectorAll('aside button').forEach((btn,i)=>btn.onclick=()=>view([0,Math.PI/2,Math.PI,0,.56,-Math.PI/2][i],i===3));
 slider.oninput=()=>{goal=t=Number(slider.value)/1000;pose()};
 go.onclick=toggle;
 gear.onclick=()=>{
   const on=!parts.get('magnum').visible;
   parts.get('shield').visible=parts.get('magnum').visible=on;
   gear.setAttribute('aria-pressed',String(on));draw();
 };
 addEventListener('keydown',e=>{if(e.key==='Control'&&!e.repeat)toggle()});
 document.body.dataset.ready='true';
}
start().catch(err=>{document.querySelector('#state').textContent=err.message;console.error(err)});
