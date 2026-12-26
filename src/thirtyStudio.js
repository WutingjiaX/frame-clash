import {T,V,PI,damp} from './common.js';
import {fan,helmetLift} from './freedomRig.js';
import {aimHelmet} from './nuPortrait.js';

// Framing is expressed in metres at the Blender bind pose. Preserve the
// combat mesh's normals, finish, stencil geometry and local shader coordinates.
export const studies=[
 ['full','整机',5.79,-.35,7.13,5.72,/^(?!rifle|slide)/],
 ['visor','头部',7.44,.39,.92,.99,/^head$/],
 ['torso','上半身',6.25,.26,2.6,2.74,/^(head|chest|pauldron|upperArm|forearm|hand|pelvis|skirt)/],
 ['pack','背部武装',8.03,-1.84,4.23,5.65,/^(rack|vanes|petal|cannon|baffle|chamber|secondary|jet)/],
 ['legs','腿部',2.95,.08,3.83,2.34,/^(thigh|shin|foot|pelvis|skirt)/],
 ['gun','黑洞加农炮',8.39,-1.54,3.74,1.55,/^(cannon|baffle|chamber)/]
];

export const sfStudies=[
 ['full','收翼',4.08,-.47,5.09,4.18,/^(?!rifle|slide)/],
 ['burst','全弹展开',5.5,-.62,6.63,7.16,/./],
 ['visor','头雕',7.55,.4,.84,1.01,/^head$/],
 ['torso','胸肩装甲',6.02,.12,2.72,2.68,/^(head|chest|pauldron|upperArm|forearm|hand|pelvis|skirt)/],
 ['pack','龙骑兵',4.24,-1.61,4.49,4.3,/^(backpack|vanes|wing|dragoon|jet)/],
 ['legs','腰腿骨架',2.95,0,3.89,2.21,/^(thigh|shin|foot|pelvis|skirt|rail|extension)/]
];

function displayWings(place,open){
   for(const s of [-1,1]){
      const l=s<0?'R':'L';
      for(let i=0;i<4;i++)fan(place('wing'+l+i),s,i,open?1:0);
      place('upperArm'+l).rotation.set(.035,0,s*(open?.702:.205));
      place('forearm'+l).rotation.x=open?-.06:-.222;
      place('rifle'+l).rotation.set(1.41,.17*s,0);
      const raised=open&&s<0;
      place('thigh'+l).rotation.set(raised?-.76:0,0,s*(open?(raised?.059:-.065):.165));
      place('shin'+l).rotation.x=raised?1.37:0;
      place('foot'+l).rotation.set(open?(raised?.18:.97):0,s*(open?.07:.191),-s*(open?.05:.165),'ZYX')
   }
}

export function thirtyStudio(app){
 const {rig,orbit,renderer}=app,scene=new T.Scene(),turn=new T.Group();
 const camera=new T.OrthographicCamera(-1,1,1,-1,.05,60);
 scene.environment=app.lobbyLand.scene.environment;
 camera.position.z=27;
 scene.add(turn,new T.HemisphereLight(0xe3f2ff,0xb4c3de,1.62));
 function softbox(c,p,x,y,z){
    const light=new T.DirectionalLight(c,p);
    light.position.set(x,y,z);scene.add(light)
 }
 softbox(0xfff2df,3.76,-4,6,5);
 softbox(0xe2ecff,1.54,5,1,2);
 softbox(0x9ecdff,4.13,2,4,-3);
 softbox(0xbccffb,.66,-3,-4,1);
 const nodes=rig.sf?rig.rest:rig.pt.nodes,list=rig.sf?sfStudies:studies;
 const links=new Map(),surfaces=[];
 function place(name){
    if(!name)return turn;
    if(links.has(name))return links.get(name);
    const node=nodes.get(name),link=new T.Group();
    link.position.copy(node.position);link.quaternion.copy(node.quaternion);
    place(node.parent).add(link);links.set(name,link);
    if(node.geometry){
       const mesh=new T.Mesh(node.geometry,rig.studio.material);
       mesh.name=name;
       link.add(mesh);surfaces.push(mesh)
    }
    return link
 }
 for(const key of nodes.keys())place(key);
 const view={};
 let study,wire=false;
 function select(key){
    study=list.find(row=>row[0]===key)||list[0];
    const [id,,y,z,,,test]=study;
    if(rig.sf){
       displayWings(place,id==='burst');
       place('head').position.y=nodes.get('head').position.y+helmetLift
    }
    place('Hull').position.set(0,-y,-z);
    let count=0;
    for(const mesh of surfaces){
       mesh.visible=test.test(mesh.name);
       if(mesh.visible)count+=mesh.geometry.index.count/3
    }
    orbit.yaw=id==='pack'?-PI+.45:id==='burst'?0:id==='full'?(rig.sf?-.52:-.34):-.55;
    orbit.pitch=id==='visor'?.043:id==='burst'?0:.085;orbit.zoom=1;
    Object.assign(view,orbit);
    const layer=app.ui.layer;
    layer.querySelector('[data-tris]').textContent=count.toLocaleString('en-US');
    for(const el of layer.querySelectorAll('.pt-studies button'))el.setAttribute('aria-pressed',el.dataset.act==='study:'+id)
 }
 select(app.ui.study);
 return {
    select,
    aim(key){
       if(key==='wire'){
          wire=!wire;
          app.ui.layer.querySelector('[data-act="workView:wire"]').setAttribute('aria-pressed',wire)
       }else aimHelmet(orbit,key)
    },
    render(dt){
       for(const key of ['yaw','pitch','zoom'])view[key]=damp(view[key],orbit[key],19,dt);
       turn.rotation.set(view.pitch,view.yaw,0);
       const aspect=app.camera.aspect,narrow=aspect<1.12;
       const height=view.zoom*Math.max(study[4],study[5]/(aspect*(narrow?.99:.76)))*(narrow?1.18:1);
       camera.top=height;camera.bottom=-height;
       camera.left=-height*aspect;camera.right=height*aspect;
       // Keep the body clear of the lower view controls when zooming out.
       turn.position.set(narrow?0:height*.04,narrow?0:height*.086,0);
       camera.updateProjectionMatrix();
       const mat=rig.studio.material;
       mat.wireframe=wire;
       try{renderer.render(scene,camera)}finally{mat.wireframe=false}
    }
 }
}
