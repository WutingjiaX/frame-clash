// Bootstrap only. Once the sites exist, their .blend files own the scenery.
import {T,PI,TAU,sides,rng,arenas} from '../../src/common.js';
import {makeCover} from '../../src/layout.js';
import {Fleet} from '../../src/fleet.js';
import {writeFileSync} from 'node:fs';

const plans=[];
for(const [site,idx] of ['tidal','ember','relay','orbital','defense'].map((s,i)=>[s,i===4?2:i])){
 const a=arenas[idx],rand=rng(idx*56+22414),defense=site==='defense';
 const plan={site,title:defense?'FOUNDRY':a.en,nodes:[],ground:idx!==3,sky:a.sky,sun:a.sun,
    dir:a.dir.toArray(),power:idx===3?4.7:3.25};
 plans.push(plan);
 const add=(key,kit,p=[0,0,0],angles=[0,0,0],scale=1,opts={})=>{
   const id=plan.nodes.length;
   const q=angles.isQuaternion?angles:new T.Quaternion().setFromEuler(new T.Euler(...angles));
   plan.nodes.push({id,key,kit,p,q:q.toArray(),scale:Array.isArray(scale)?scale:[scale,scale,scale],...opts});
   return id
 };
 const paint='alloy',stone='stone';
 const stamp=(key,x,y,z,a,s=1,sy=s,sz=s,kit='terrain',material=paint,parent=-1)=>
   add(key,kit,[x,y,z],[0,a,0],[s,sy,sz],{material,parent});
 if(idx===3){
    const p=add('Shipyard',null,[-272,83,-278],[.83,.084,-.45]);
    add('Axle','fleet',undefined,undefined,1,{parent:p});
    for(let i=0;i<12;i++)stamp('Berth',0,0,0,TAU*i/12,1,1,1,'fleet',paint,p);
    const r=rng(128);
    for(let i=0;i<270;i++){
       const a=r()*TAU,d=120+r()*353;
       const xyz=[Math.cos(a)*d,Math.sin(a*2)*60+(r()-.5)*77+13,Math.sin(a)*d];
       const s=.23+Math.pow(r(),6)*6.5,scales=[s,s*(.39+.54*r()),s*.67];
       add('Meteor','fleet',xyz,[a,r()*6,r()*4],scales,{material:'rock'})
    }
    // Linked pose guides show the actual size of the opening formations.
    for(const u of new Fleet(128).units){
       const dummy=new T.Object3D();
       dummy.position.copy(u.p);dummy.lookAt(u.p.clone().add(u.v));dummy.rotateZ(u.roll);
       if(!u.ship)dummy.rotateX(.54);
       const unit=add(u.ship?(u.team?'Petrel':'Bastion'):(u.team?'Red':'Blue')+'Close0',
          'fleet',u.p.toArray(),dummy.quaternion,u.size*(u.ship?1:.62),{guide:true});
       if(u.ship){
          for(const [z,y] of [[-7,7.24],[6,6.44],[22,5.24],[35,4.52]])
            add('TwinMount','fleet',[0,y,z],undefined,1,{parent:unit,guide:true})
       }else for(const s of sides){
          const base=u.team?'RedClose':'BlueClose';
          add(base+(s<0?1:2),'fleet',[s*(u.team?1.61:1.68),1.376,-.05],[s*.29,s*.13,s*.18],1,{parent:unit,guide:true});
          add(base+(s<0?3:4),'fleet',[s*.685,-.675,0],[s<0?-.84:-.15,s*.14,s*.26],1,{parent:unit,guide:true})
       }
    }
    continue
 }

 const mountain=['Fjord','Mesa','IceRange'][idx];
 for(let i=0;i<30;i++){
    const a=i*TAU/30+.13,r=(idx===1?214:358)+rand()*61,x=Math.sin(a)*r,z=Math.cos(a)*r;
    stamp(mountain,x,-8,z,a,1.21+rand()*.52,.51+rand()*(idx===1?1.45:1.85),1.96,'terrain',stone)
 }
 for(let j=0;j<(idx===1?17:59);j++){
    const a=j*TAU/(idx===1?17:59)+.09*rand(),r=189+rand()*(idx===1?39:128);
    if(idx===0&&Math.abs(Math.sin(a))<.51&&Math.cos(a)<0)continue;
    const width=.69+rand()*.8,sy=(idx===1?.36:idx===2?.57:1)*(.55+rand()**2*1.64);
    stamp(idx===2?'Habitat':j%2?'Spire':'Office',Math.sin(a)*r,-2,Math.cos(a)*r,a,width,sy,width,'port')
 }
 const bridgeCount=idx===1?2:4;
 for(let i=0;i<bridgeCount;i++){
    const a=i*TAU/bridgeCount+[.598,1.356,.28][idx],h=.65+rand()*.53;
    for(let j=-1;j<=1;j++){
       const px=j*46.54;
       stamp('Truss',Math.sin(a)*159+Math.cos(a)*px,-3,Math.cos(a)*159-Math.sin(a)*px,a,1,h,1)
    }
 }
 if(idx===0){
    for(const [x,z,a,s] of [[-144,-49,1.96,1],[149,42,-1.72,1.21],[56,-165,-.54,1.15],[-84,172,2.66,1.07]])
       stamp('QuayCrane',x,0,z,a,s,s,s,'port');
    for(const s of sides)stamp('Storage',s*158,0,-s*122,s*1.6)
 }
 if(idx===1){
    for(let i=0;i<4;i++)for(let j=0;j<6;j++){
       const a=i*PI*.5,x=44*(j-2.5);
       stamp('Bank',Math.sin(a)*120+Math.cos(a)*x,-.16,Math.cos(a)*120-Math.sin(a)*x,a+PI*.5,1.08,.4+rand()*.85,1.23,'terrain',stone)
    }
    for(const s of sides){
       const base=stamp('Dredger',s*150,-1,-s*70,s<0?.152:3.31);
       add('Buckets','terrain',[0,31,74],undefined,1,{parent:base})
       stamp('Storage',s*117,0,s*147,s*1.17)
    }
 }else if(idx===2){
    for(let i=0;i<6;i++){
       const a=i*TAU/6+.38,scale=.85+.37*rand();
       stamp('Array',Math.sin(a)*171,0,Math.cos(a)*171,a+PI-.22,scale);
    }
 }
 if(idx!==2)stamp('Tether',idx===0?-116:112,0,-209,.172,idx===0?1:.881);
 const ring=add('Transit',null,[0,idx===2?118:152,0],[idx===2?-.32:.157,0,.58]);
 for(let i=0;i<12;i++){
    const r=(idx===2?298:490)/310;
    stamp('Rail',0,0,0,i*TAU/12,r,r,r,'terrain',paint,ring)
 }
 add('Deck','terrain',undefined,undefined,1,{guide:true});
 add('Breakwater','terrain');
 if(idx!==1)for(let j=0;j<4;j++)stamp('Markings',0,0,0,j*PI/2);
 if(defense){
    for(let i=0;i<4;i++){
       const a=i*PI/2;
       stamp('Barrier',119*Math.sin(a),0,119*Math.cos(a),a,1,1,1,'siegeworks')
    }
    add('Heart','siegeworks',undefined,undefined,1,{guide:true});
    add('Dynamo','siegeworks',[0,4.422,0],undefined,1,{guide:true})
 }else for(const c of makeCover(idx)){
    const [kit,key]=c.kind===2?['terrain',['Gorge','Needles','Shelf','Gorge'][c.id%6]]:
      c.kind===3?['terrain','Capacitor']:
      c.kind===1?['port',idx===1?'Supply':idx===2||c.id%2?'Chiller':'Freight']:
      ['port',idx===2||c.id%7===1?'IcePlant':'PumpHouse'];
    add(key,kit,[c.x,0,c.z],undefined,1,{box:[c.w,c.h,c.d],cover:c.id});
    if(c.kind===2)add('Talus','terrain',[c.x,0,c.z],undefined,[c.w/19,Math.min(1,c.h/18),c.d/19],{guide:true})
 }
}
writeFileSync(new URL('out/site-plan.json',import.meta.url),JSON.stringify(plans));
