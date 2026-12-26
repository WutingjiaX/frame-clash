import {T,PI,TAU,sides,rng} from './common.js';
import {Parts,paint,steel,al,gun,ink,chrome} from './geometry.js';

const primer=paint(0xac6039,.68,.38),ceramic=paint(0xb4afa0,.64,.35),glass=paint(0x233c4d,.19,.74);
const brass=paint(0xbc8d53,.42,.7),boot=paint(0x26282a,.83,.16),lamp=paint(0xf4c397,.39,.25,.48);

let footprint;
export function footContact(){
 if(footprint)return footprint;
 const sheet=document.createElement('canvas');sheet.width=sheet.height=128;
 const pen=sheet.getContext('2d');
 for(const [x,y,rx,ry,alpha] of [[64,64,62,57,.48],[47,64,21,43,.79],[81,64,21,43,.79]]){
   pen.save();pen.translate(x,y);pen.scale(rx,ry);const shade=pen.createRadialGradient(0,0,0,0,0,1);
   shade.addColorStop(0,`rgba(255,255,255,${alpha})`);shade.addColorStop(.43,`rgba(255,255,255,${alpha*.69})`);shade.addColorStop(1,'rgba(255,255,255,0)');
   pen.fillStyle=shade;pen.fillRect(-1,-1,2,2);pen.restore()
 }
 footprint=new T.CanvasTexture(sheet);footprint.userData.shared=true;return footprint
}

export function serviceJoint(parts,tint){
 const stripe=paint(tint,.5,.36,.14);
 parts.cyl(.51,-.05,-.09,.31,.23,boot,'x',12);
 parts.cyl(.646,-.05,-.09,.263,.09,brass,'x',12);
 parts.cyl(.709,-.05,-.09,.16,.052,gun,'x',8);
 parts.cyl(.74,-.05,-.09,.077,.025,al,'x',6);
 for(const offset of [-.25,.25]){
   parts.rod([offset,-.14,-.47],[offset,-1.15,-.72],.081,chrome,8);
   parts.rod([offset,-.59,-.58],[offset,-1.22,-.74],.143,boot,8);
   parts.rod([offset,-.57,-.576],[offset,-.67,-.601],.15,brass,8)
 }
 parts.box(0,-1.04,-.725,.77,.34,.15,gun,.04);
 for(const side of sides)parts.box(side*.19,-1.04,-.811,.24,.11,.032,stripe,0,[0,0,-.28]);
}

export function serviceBay(parts,width,depth,height){
 const face=depth*.51+.32,mid=height*.39,span=width*.49;
 parts.box(0,mid,face,span,height*.227,.22,ink);
 for(let bay=0;bay<4;bay++){
   const x=span*((bay+.5)/4-.5);
   parts.box(x,mid,face+.13,span*.22,height*.185,.07,glass);
   parts.box(x,mid+.049*height,face+.18,span*(bay===1?.07:.16),.11,.05,bay===1?lamp:al);
   parts.box(x-span*.119,mid,face+.34,.14,height*.224,.56,gun);
 }
 parts.box(0,mid+height*.12,face+.24,span+.34,.28,.83,ceramic);
 parts.box(0,mid-height*.115,face+.26,span+.34,.23,.86,steel)
}

function namePlate(){
 const sheet=document.createElement('canvas');sheet.width=512;sheet.height=128;
 const pen=sheet.getContext('2d');pen.fillStyle='#27323c';pen.fillRect(0,0,512,128);
 pen.fillStyle='#dd985e';pen.fillRect(0,0,15,128);pen.fillRect(26,103,452,5);
 pen.font='bold 72px sans-serif';pen.fillStyle='#ddd7be';pen.fillText('KEEL / 07',30,82);
 for(let step=0;step<8;step++)pen.fillRect(433+step*7,22,3,30-step*2);
 const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}

export function keelYards(parent,material){
 const parts=new Parts();
 for(let bay=-3;bay<=3;bay++){
   const x=bay*25;
   parts.box(x,0,0,24.4,6.2,16,ceramic,.68);
   parts.box(x,-6,0,24.6,3,12,gun);
   parts.box(x,-1,8.2,23,.9,.7,primer);
   parts.rod([x-12,-6,5],[x+11,-1,5],1,steel,5);
   parts.box(x,-3.9,7.6,21,3.8,3.4,gun,.4);
   for(const side of sides){
     parts.box(x+side*9.5,-.2,8.5,2.5,5.4,1.6,steel,.23);
     parts.box(x+side*6.5,-3.9,9.4,4.6,.63,.21,side>0?lamp:brass)
   }
   if(bay===2||bay===-1){
     parts.cyl(x,-9,-1,4.7,21,ceramic,'x',12);
     for(const offset of [-7,0,7])parts.cyl(x+offset,-9,-1,4.95,.88,steel,'x',12);
     parts.box(x,8,-9,20,8,6,steel,.95);parts.box(x,12.3,-9,16,1.1,5,ceramic)
   }
   if(bay%2===0){
     parts.box(x,5.2,-3,17,5.6,9,gun,.6);
     for(let slit=-2;slit<=2;slit++)parts.box(x+slit*2.9,5.3,1.6,2.2,.9,.4,slit===1?lamp:glass)
   }
 }
 for(const side of sides){
   const start=side*49;
   for(let segment=0;segment<12;segment++){
     const arc=(index,radius,z)=>{
       const angle=(-.49+index*.131)*PI;
       return [start+radius*Math.cos(angle),27+radius*Math.sin(angle),z]
     };
     if(segment===9&&side<0)continue;
     for(const z of [-13,3]){
       parts.rod(arc(segment,28,z),arc(segment+1,28,z),1.52,primer,5);
       parts.rod(arc(segment,23,z),arc(segment+1,23,z),.95,ceramic,5);
       parts.rod(arc(segment,23,z),arc(segment+1,28,z),.73,steel,4)
     }
     parts.rod(arc(segment,28,-13),arc(segment,28,3),1.24,gun,5);
     parts.rod(arc(segment,28,-13),arc(segment+1,28,3),.65,steel,4);
     if(segment%3===1){
       const [x,y]=arc(segment,25.6,0);
       parts.box(x,y,-5.1,4.5,5.2,18.7,ceramic,.57,[0,0,segment*.37]);
       parts.box(x,y,4.45,2.7,1,.6,brass)
     }
   }
   parts.box(side*91,-2,0,9,8,20,primer,1);
   for(let fin=0;fin<5;fin++){
     const x=side*(94+fin*5.8);
     parts.box(x,-12,-1,5.1,27,1.5,glass,0,[0,0,-side*.19]);
     parts.box(x,-12,-.15,.56,27.3,.5,steel,0,[0,0,-side*.19]);
   }
 }
 const geometry=parts.geo(),plates=new T.PlaneGeometry(35,8.75),sign=new T.MeshStandardMaterial({map:namePlate(),roughness:.66});
 for(const [angle,radius,height,tilt,scale] of [[1.49,304,-13,-.13,1.14],[-.42,420,-5,.17,.86],[-1.8,369,-8,.08,1.07],[2.93,465,4,-.22,.9]]){
    const yard=new T.Mesh(geometry,material);yard.name='KEEL-07 drydock';yard.position.set(Math.sin(angle)*radius,height,Math.cos(angle)*radius);
    yard.rotation.set(0,angle+PI,tilt,'YXZ');yard.scale.setScalar(scale);parent.add(yard);
    const plaque=new T.Mesh(plates,sign);plaque.position.set(0,.9,8.62);yard.add(plaque)
 }
}

export function weatherDeck(pen,stage){
 const random=rng(917+stage),sand=stage===1;
 pen.save();
 for(let pass=0;pass<2;pass++){
   pen.save();pen.translate(pass?1080:410,pass?1190:440);pen.rotate(pass?-.48:.33);
   for(const side of sides){
     for(let tread=-21;tread<=21;tread++){
       const along=tread*11,turn=.00049*along*along;
       pen.fillStyle=`rgba(33,30,29,${.07+random()*.14})`;
       pen.fillRect(side*26+turn,along,13+random()*5,5+random()*3)
     }
   }
   pen.restore()
 }
 for(let spot=0;spot<5;spot++){
   const x=140+random()*1240,y=138+random()*1230;
   pen.save();pen.translate(x,y);pen.rotate(random()*PI);pen.scale(1,.35+random()*.43);
   const radius=39+random()*76,oil=pen.createRadialGradient(0,0,1,0,0,radius);
   oil.addColorStop(0,'rgba(26,25,30,.53)');oil.addColorStop(.38,'rgba(47,39,36,.36)');oil.addColorStop(1,'rgba(51,40,36,0)');
   pen.fillStyle=oil;pen.fillRect(-radius,-radius,radius*2,radius*2);
   for(let ray=0;ray<6;ray++){
     pen.rotate(TAU/6+random()*.23);pen.beginPath();pen.moveTo(0,0);let drift=0;
     for(let joint=1;joint<7;joint++){drift+=(random()-.5)*13;pen.lineTo(joint*(5+spot),drift)}
     pen.strokeStyle='rgba(43,36,33,.48)';pen.lineWidth=2+random()*2;pen.stroke()
   }
   pen.restore()
 }
 if(!sand){
   const x=845,y=612;pen.fillStyle='#414e55';pen.fillRect(x,y,170,97);pen.fillStyle='#798587';pen.fillRect(x+4,y+4,162,89);
   pen.fillStyle='#b6ae91';pen.font='bold 31px monospace';pen.fillText('K–07',x+26,y+62);
   for(let rivet=0;rivet<5;rivet++)for(const edge of [6,85]){pen.fillStyle='#475158';pen.fillRect(x+10+rivet*36,y+edge,5,5)}
   pen.fillStyle='rgba(209,156,76,.65)';for(let mark=0;mark<9;mark++)pen.fillRect(x+mark*19,y+109,12,8)
 }
 pen.restore()
}

export function repairPatches(parent,stage){
 const sheet=document.createElement('canvas');sheet.width=512;sheet.height=256;
 const pen=sheet.getContext('2d'),random=rng(440+stage),sand=stage===1;
 pen.save();pen.translate(361,96);pen.scale(1.6,.83);
 const burn=pen.createRadialGradient(0,0,4,0,0,88);burn.addColorStop(0,'rgba(27,25,23,.74)');burn.addColorStop(.49,'rgba(46,37,31,.49)');burn.addColorStop(1,'rgba(60,43,31,0)');
 pen.fillStyle=burn;pen.fillRect(-89,-89,178,178);
 for(let scar=0;scar<22;scar++){
   pen.rotate(random()*.66);pen.beginPath();pen.moveTo(7,0);pen.lineTo(18+random()*20,random()*9);pen.lineTo(42+random()*37,random()*12-6);pen.strokeStyle=`rgba(47,36,28,${random()*.36})`;pen.lineWidth=1+random()*4;pen.stroke()
 }
 pen.restore();
 if(!sand){
   pen.fillStyle='#384047';pen.fillRect(47,65,172,83);pen.fillStyle='#656f72';pen.fillRect(51,68,164,76);
   pen.fillStyle='#98988c';pen.fillRect(53,70,157,2);pen.fillStyle='#ccad76';pen.font='bold 28px monospace';pen.fillText('K / 07',69,116);
   for(let bolt=0;bolt<5;bolt++)for(const y of [74,131]){pen.fillStyle='#33383b';pen.fillRect(57+bolt*36,y,4,5)}
   pen.fillStyle='#cf974d';for(let band=0;band<7;band++){pen.save();pen.translate(47+band*22,156);pen.transform(1,0,-.6,1,0,0);pen.fillRect(0,0,13,13);pen.restore()}
 }
 for(const y of [24,208])for(let tread=0;tread<34;tread++){
   pen.fillStyle=`rgba(39,32,28,${random()*.31+.08})`;pen.fillRect(20+tread*9,y+Math.sin(tread*.08)*12,5,14+random()*4)
 }
 pen.globalCompositeOperation='destination-out';
 for(let chip=0;chip<2300;chip++){pen.fillStyle=`rgba(0,0,0,${random()*.85})`;pen.fillRect(random()*512,random()*256,1+random()*5,1+random()*2)}
 const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const marks=[[0,-42,.07,1],[-26,-27,-.26,1],[25,30,.42,1],[-6,7,-1.05,1.06],[21,-5,.31,.74],[-52,38,1.48,.89],[11,62,1.13,.74],[47,-64,-.42,1.08]];
 const batch=new T.InstancedMesh(new T.PlaneGeometry(14,7),new T.MeshStandardMaterial({map,transparent:true,opacity:.84,roughness:.81,metalness:.21,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),marks.length);
 const pose=new T.Object3D();marks.forEach(([x,z,angle,scale],index)=>{
   pose.position.set(x,.035,z);pose.rotation.set(-PI/2,0,angle);pose.scale.setScalar(scale);pose.updateMatrix();batch.setMatrixAt(index,pose.matrix)
 });batch.name='KEEL-07 field repairs';batch.receiveShadow=true;parent.add(batch);return batch
}
