import {SIEGE,RAPTOR} from './content/roster.js';
import {T,PI,TAU,sides,rng} from './common.js';
import {solarMaterial} from './render/solar.js';
import {Parts,paint,steel,al,gun,ink} from './geometry.js';

const enamel=paint(0xd7cdaf,.5,.34),ochre=paint(0xcd8838,.61,.32),carbon=paint(0x27333b,.76,.26),
 brass=paint(0xcaa26b,.37,.75),copper=paint(0xab6b45,.55,.61),tile=paint(0x304a5a,.26,.66),
 lamp=paint(0xffda9b,.36,.2,.63);

export function dorsalPack(parts,id){
 const radius=id===SIEGE?.88:id===RAPTOR?.62:.78,center=1.70;
 parts.box(0,center,-1.47,1.65,1.66,.68,carbon,.19);
 parts.cyl(0,center,-1.95,radius*1.18,.55,ochre,'z',20);
 parts.cyl(0,center,-2.25,radius,.14,brass,'z',24);
 parts.cyl(0,center,-2.34,radius*.87,.08,ink,'z',20);
 for(let blade=0;blade<12;blade++)parts.at(0,center,-2.41,[0,0,blade*TAU/12],()=>{
   parts.plate([[.04,.18],[.23,.22],[.23,radius*.74],[.04,radius*.84],[-.06,radius*.61]],0,.06,blade%2?steel:al,'z',.14)
 });
 parts.cyl(0,center,-2.5,radius*.32,.18,gun,'z',10);parts.cyl(0,center,-2.61,radius*.18,.08,brass,'z',6);
 for(const side of sides){
   parts.rod([side*.66,.06,-.98],[side*1.24,1.05,-1.75],.17,carbon,8);
   parts.rod([side*1.24,1.05,-1.75],[side*.77,2.16,-1.65],.12,copper,8);
   parts.box(side*.77,.34,-1.88,.27,.47,.15,enamel,.034)
 }
}

export function mantle(parts,side,id,team,tint){
 const finish=team?paint(0x9c4b40,.56,.46):side<0?ochre:enamel;
 const height=side<0?(id===SIEGE?1.73:1.52):1.07,tip=id===RAPTOR?2.03:1.76;
 const outline=[[-.23,.44],[.26,height],[tip-.30,height+.19],[tip+.13,height-.10],[tip-.14,.16],[.53,-.45]];
 parts.at(.01,.14,-.89,[.15,side<0?-.08:.15,-.15],()=>{
   parts.plate(outline,0,.85,carbon,'z',.14);
   parts.plate(outline,-.42,.16,finish,'z',.12);
   parts.plate([[.29,height-.16],[tip-.37,height+.04],[tip-.01,height-.14],[tip-.19,height-.36],[.32,height-.45]],-.512,.037,enamel,'z');
   parts.plate([[.47,.37],[tip-.14,.78],[tip-.31,.36],[.64,.03]],-.534,.043,carbon,'z');
   for(let slat=0;slat<4;slat++)parts.box(.70+.19*slat,.31+.063*slat,-.573,.073,.30,.062,al,0,[0,0,-.36]);
   parts.box(.80,height-.58,-.535,.54,.115,.055,paint(tint,.4,.26,.22),.02);
   for(const [x,y] of [[.24,.52],[tip-.32,height-.10],[.66,-.14]])parts.cyl(x,y,-.538,.074,.06,brass,'z',6);
   if(side<0){
     parts.rod([1.12,height,-.1],[1.4,height+.84,-.23],.077,carbon,6,.045);
     parts.box(1.40,height+.82,-.22,.24,.19,.20,lamp,.04)
   }
 });
}

function transferAtlas(){
 const sheet=document.createElement('canvas');sheet.width=1024;sheet.height=512;
 const pen=sheet.getContext('2d'),random=rng(398);pen.fillStyle='#565b5b';pen.fillRect(0,0,1024,512);
 for(let row=0;row<4;row++)for(let col=0;col<8;col++){
   const x=col*128,y=row*128,tone=82+Math.floor(random()*21);
   pen.fillStyle=`rgb(${tone+6},${tone+7},${tone+6})`;pen.fillRect(x+2,y+2,124,124);
   pen.fillStyle='#83817a';pen.fillRect(x+2,y+2,124,2);
   for(const dx of [6,117])for(const dy of [7,115]){pen.fillStyle='#353a3a';pen.fillRect(x+dx,y+dy,4,4)}
 }
 pen.fillStyle='#d1a24f';pen.fillRect(0,15,1024,10);pen.fillRect(0,30,1024,3);pen.fillRect(0,465,1024,9);
 for(let pos=0;pos<1024;pos+=41){pen.fillStyle='#242c32';pen.fillRect(pos,420,35,28);pen.fillStyle='#c19a57';pen.beginPath();pen.moveTo(pos+3,447);pen.lineTo(pos+20,420);pen.lineTo(pos+32,420);pen.lineTo(pos+15,447);pen.fill()}
 pen.fillStyle='#cfc8ad';pen.font='bold 208px sans-serif';pen.fillText('09',48,277);pen.font='bold 48px sans-serif';pen.fillText('TRANSFER',55,346);
 for(let lane=0;lane<3;lane++){
   const x=534+lane*130;pen.beginPath();pen.moveTo(x,107);pen.lineTo(x+99,254);pen.lineTo(x,392);pen.lineTo(x+46,392);pen.lineTo(x+143,254);pen.lineTo(x+45,107);pen.fill()
 }
 for(let tear=0;tear<12500;tear++){pen.fillStyle=`rgba(49,47,43,${.03+random()*.2})`;pen.fillRect(random()*1024,random()*512,1+random()**3*23,1+random()*3)}
 const texture=new T.CanvasTexture(sheet);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return texture
}

export function slipway(parent,material){
 const hull=new Parts(),wing=new Parts();
 for(let bay=-3;bay<=3;bay++){
   const along=bay*54;
   hull.box(along,-23,0,53,9,48,enamel,1.7);
   hull.box(along,-33,0,55,10,39,gun,1.7);
   for(const side of sides){
     hull.box(along,-23.5,side*24.4,51,2.6,1.55,ochre);
     hull.box(along,-18.4,side*21.8,50,1.5,3.2,carbon,.35);
     for(let lampIndex=-2;lampIndex<=2;lampIndex++)hull.box(along+lampIndex*9,-17.5,side*21.8,4.8,.46,1.25,lamp);
     hull.rod([along-25,-31,side*20],[along-14,-23,side*26],1.21,steel,5);
     hull.box(along+1,-19.0,side*34,4,4,22,steel,.52);
     for(let cell=0;cell<3;cell++){
       const out=side*(49+cell*12);wing.box(along,-18.8,out,48,.85,11.6,brass,.19);
       wing.box(along,-18.27,out,47.1,.28,10.7,tile);
       for(let trace=-2;trace<3;trace++)wing.box(along+trace*9.3,-18.02,out,.39,.1,10.7,al);
       wing.box(along,-18.02,out,47,.1,.24,brass)
     }
   }
 }
 const assembly=new T.Group();assembly.name='Eclipse IX transfer spine';assembly.rotation.y=.34;assembly.position.z=-20;parent.add(assembly);
 hull.finish(assembly,material,false,true);const cells=wing.finish(assembly,solarMaterial(tile),false,false);
 const markings=new T.MeshStandardMaterial({map:transferAtlas(),roughness:.71,metalness:.26}),plate=new T.PlaneGeometry(51.3,39);
 const plates=new T.InstancedMesh(plate,markings,7),mount=new T.Object3D();mount.rotation.x=-PI/2;
 for(let index=0;index<7;index++){mount.position.set((index-3)*54,-18.42,0);mount.updateMatrix();plates.setMatrixAt(index,mount.matrix)}assembly.add(plates);
 const gantry=new Parts();
 for(const side of sides){
   for(const z of [-7,7]){
     gantry.rod([side*44,-46,z],[side*34,48,z],3.5,gun,6,2.6);
     gantry.rod([side*34,48,z],[side*18,78,z],2.7,ochre,6,2.1);
     gantry.rod([side*47,-46,z],[side*41,49,z],1.42,ochre,5);
     for(let level=0;level<7;level++){
       const y=-43+level*13,x=44-level*1.38;gantry.rod([side*x,y,z],[side*(x+4),y+12,z],.89,steel,4)
     }
   }
   for(let level=0;level<6;level++){const y=-36+level*16,x=43-level*1.72;gantry.box(side*x,y,0,9,1.9,18,carbon);gantry.box(side*x,y+1.5,7.85,5,.82,1.1,lamp)}
   gantry.box(side*21,74,0,10,7,19,enamel,1.4)
 }
 gantry.box(0,78,0,46,4.8,16,ochre,1.1);gantry.box(0,73,0,35,4.2,9,carbon,.7);
 const tower=gantry.geo();for(const [x,z,yaw] of [[195,-85,1.7],[-181,108,-1.05],[33,212,.1]]){const rig=new T.Mesh(tower,material);rig.rotation.y=yaw;rig.position.set(x,0,z);parent.add(rig)}
 return {setDetail(quality){cells.visible=quality>0},dispose(){plates.dispose()}}
}

export function dockLift(parts){
 const orange=paint(0xb86a32,.57,.33),chalk=paint(0xdbd1b1,.52,.34);
 for(const [x,z,yaw] of [[132,-33,-PI/2],[-145,48,PI/2]])parts.at(x,0,z,[0,yaw,0],()=>{
   for(const side of sides){
     for(const flange of sides){
       const foot=[side*52,0,flange*13],crown=[side*39,39,flange*6];
       parts.rod(foot,crown,2.5,orange,4,2.0);parts.rod([side*42,0,flange*13],crown,1.1,steel,4);
       parts.box(side*49,2,flange*13,17,4,6,carbon,.4);
       parts.rod([side*47,14,flange*12],[side*51,14,flange*11],1.95,chalk,4);
       parts.rod([side*39,39,flange*6],[side*27,47,flange*6],1.42,orange,4);
     }
     parts.box(0,38.4,side*6.1,102,3.3,2.4,orange,.3);
     parts.box(0,46.3,side*6.1,97,1.7,2.1,chalk,.2);
     for(let bay=-5;bay<5;bay++){
       const start=bay*9;parts.rod([start,39,side*6.1],[start+4.5,46,side*6.1],.71,orange,4);parts.rod([start+4.5,46,side*6.1],[start+9,39,side*6.1],.71,orange,4)
     }
   }
   parts.box(9,37.3,0,19,4.5,15,carbon,.7);parts.box(13,33.6,-5.1,8,4.3,6,ochre,.5);
   parts.box(13,34.1,-8.14,7.1,2.3,.2,tile);parts.box(13,31.7,-8.2,4,.42,.3,lamp);
   for(const side of sides){parts.rod([8+side*3.6,36,-2],[8+side*3.6,19,-2],.2,gun,6);parts.box(8+side*3.6,18,-2,1.8,1.4,6.5,orange)}
   parts.box(8,18,-2,11,1.3,4.1,chalk,.2)
 })
}

export function dockApron(pen,stage){
 if(stage===1)return;
 const random=rng(724+stage);pen.save();pen.translate(775,872);pen.rotate(-.41);
 pen.fillStyle=stage===0?'#89744f':'#637487';pen.fillRect(-910,-200,1840,400);
 pen.fillStyle='#3f4a4e';pen.fillRect(-910,-16,1840,31);
 for(const side of sides){
   pen.fillStyle='#c9b68d';pen.fillRect(-900,side*163,1800,12);
   for(let mark=-9;mark<10;mark++){
     pen.fillStyle='#505550';pen.beginPath();const start=mark*104;pen.moveTo(start,side*59);pen.lineTo(start+50,side*59);pen.lineTo(start+93,side*125);pen.lineTo(start+44,side*125);pen.fill()
   }
 }
 for(let scuff=0;scuff<4900;scuff++){pen.fillStyle=`rgba(69,70,66,${random()*.62})`;pen.fillRect(random()*1820-900,random()*400-200,1+random()**3*49,random()*4+1)}
 pen.restore()
}
