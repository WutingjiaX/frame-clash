import {T} from './common.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Two shared meshes use the same finish channels as the baked armour.
// Local Y=0 is the top race. The skirt slides inside the blue breastplate.
let housing,sleeve;
function build(upper){
 const parts=[];
 function part(g,tint,metal=.64){
    const n=g.attributes.position.count,c=new T.Color(tint);
    const rgb=new T.BufferAttribute(new Float32Array(n*3),3);
    const coat=new T.BufferAttribute(new Float32Array(n*4),4);
    for(let i=0;i<n;i++){
       rgb.setXYZ(i,c.r,c.g,c.b);
       coat.setXYZW(i,.35,metal,0,.89)
    }
    g.setAttribute('color',rgb);g.setAttribute('finish',coat);parts.push(g)
 }
 function ring(top,base,y,h,tint){
    part(new T.CylinderGeometry(top,base,h,24).rotateY(Math.PI/24).translate(0,y-h*.5,0),tint)
 }
 // The jaw and the rear of the helmet sit at different heights.
 // A sliding upper race overlaps the spindle below both, including on pitch.
 if(upper){
    ring(.192,.221,.15,.058,0x15212e);
    ring(.221,.236,.092,.018,0x354152);
    ring(.23,.234,.074,.081,0x121d2a);
    for(const y of [.065,.038,.011])ring(.236,.239,y,.012,0x2a384d);
    for(const side of [-1,1]){
       const cheek=(x,y,w,h,z,depth,color,angle)=>part(new T.BoxGeometry(w,h,depth)
          .rotateZ(-side*angle).translate(side*x,y,z),color,.43);
       cheek(.235,.04,.085,.144,-.02,.175,0x24364c,.23);
       cheek(.243,.017,.075,.096,.059,.034,0x476384,.23);
       cheek(.249,.021,.025,.072,.08,.014,0x122646,.23)
    }
 }else{
    ring(.222,.257,0,.031,0x51647a);
    ring(.255,.265,-.031,.266,0x172335);
    ring(.274,.296,-.061,.026,0x8294a9);
    ring(.296,.302,-.087,.172,0x283c57);
    ring(.306,.309,-.152,.025,0x0c1931);
    for(const side of [-1,1]){
       const panel=(x,y,z,w,h,d,color,tilt=0)=>part(new T.BoxGeometry(w,h,d)
          .rotateZ(side*tilt).translate(side*x,y,z),color,.36);
       panel(.253,-.18,.024,.124,.233,.27,0x163875,.19);
       panel(.252,-.081,.026,.119,.045,.263,0x49679e,.19);
       panel(.229,-.155,.177,.079,.164,.066,0x364e72,.12);
       for(let i=0;i<3;i++)panel(.229,-.114-.034*i,.214,.066,.013,.011,0x101b31);
       part(new T.CylinderGeometry(.023,.029,.158,12).translate(side*.136,-.149,.256),0x97a9c0)
    }
 }
 const g=mergeGeometries(parts);
 g.scale(1,1,.85);
 g.userData.shared=true;
 return g
}
export function mountCollar(chest,material){
 const o=new T.Mesh(housing??=build(false),material);
 o.name='Neck bearing';o.castShadow=o.receiveShadow=true;
 const upper=new T.Mesh(sleeve??=build(true),material);
 upper.name='Neck sleeve';upper.castShadow=upper.receiveShadow=true;
 o.add(upper);o.sleeve=upper;
 chest.add(o);return o
}
