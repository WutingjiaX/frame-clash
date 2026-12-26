import {T,V,PI,TAU} from './common.js';
import {Parts,paint,emitter,ink,gun,steel,china,chrome} from './geometry.js';

// Sculpted sections, in local joint coordinates. The geometry is shared by
// all seats, including the hangar and the two spectator teams.
const gold=paint(0xffba33,.245,.68,.16),sun=paint(0xffe18b,.21,.62,.21),
 red=paint(0xd41325,.26,.38,.06),blue=paint(0x173db6,.27,.46,.04),
 white=paint(0xf3f6ff,.28,.37),night=paint(0x121020,.31,.54),navy=paint(0x152667,.26,.48),
 fire=paint(0xff5112,.27,.38,.12),jade=paint(0x8bffdc,.27,.33,.22),violet=paint(0x772aaa,.27,.43),
 lens=emitter(0x18ffb1),ruby=paint(0xff102e,.13,.44,.45);
const colors={
 base:[blue,red,white,gold],lion:[gold,night,sun,gold],phoenix:[fire,red,fire,gold],
 moon:[jade,white,white,violet],tiger:[navy,white,white,blue],thunder:[navy,white,white,gold],
 king:[night,night,china,gold],super:[white,gold,white,red],toryu:[gold,red,sun,gold]
};
function oval(b,x,y,z,w,h,d,c,n=20){
   const rings=[];
   for(let j=0;j<=12;j++){
      const phi=(j+.02)/12.04*PI,r=Math.sin(phi);
      rings.push(Array.from({length:n},(_,i)=>b.pt(x+w*r*Math.cos(i*TAU/n),y-h*Math.cos(phi),z+d*r*Math.sin(i*TAU/n))))
   }
   // Use the ellipsoid gradient on rounded armour, keeping the edges
   // of trim and recessed panels hard even where the surfaces meet.
   const first=b.positions.length,inv=b.mat.clone().invert(),normal=new T.Matrix3().getNormalMatrix(b.mat);
   b.solid(rings,c);
   const v=V();
   for(let i=first;i<b.positions.length;i+=3){
      v.fromArray(b.positions,i).applyMatrix4(inv);
      v.set((v.x-x)/(w*w),(v.y-y)/(h*h),(v.z-z)/(d*d)).applyNormalMatrix(normal);
      v.toArray(b.normals,i)
   }
}
function jewel(b,x,y,z,r,c){
   b.cyl(x,y,z,r,.24,ink,'z',24,r*.98);
   b.cyl(x,y,z+.14,r*.98,.13,gold,'z',24,r*.79);
   oval(b,x,y,z+.2,r*.7,r*.7,r*.35,c)
}
function leaf(b,x,y,X,Y,z,w,c,edge=sun){
   const dx=X-x,dy=Y-y,l=Math.hypot(dx,dy);
   b.at(x,y,z,[0,0,-Math.atan2(dx,dy)],()=>{
      b.loft([[0,0,0,w*.63,w*.38,w*.14],[l*.22,0,0,w,w*.47,w*.2],
        [l*.69,0,0,w*.52,w*.25,w*.11],[l,.01,0,.028,.024,.005]],c);
      b.plate([[0,0],[-w*.22,l*.21],[0,l*.985]],w*.116,.038,edge)
   })
}
// Raised gold dragon curling around a pearl on each shoulder.
function crest(b,c){
   const curve=new T.CatmullRomCurve3([[.82,.44],[.65,.16],[.45,.42],[.85,.93],[1.45,.82],[1.91,1.19],[2.78,1.83]].map(([x,y])=>V(x,y,.548)));
   const p=curve.getPoints(23);
   for(let j=1;j<p.length;j++)b.rod(p[j-1].toArray(),p[j].toArray(),.147-j*.005,c,8,.142-j*.005);
   b.plate([[.84,.93],[1.08,1.37],[1.14,1.06],[1.65,1.25],[1.21,.82]],.56,.07,c);
   b.plate([[1.02,.81],[1.67,.79],[1.19,.54],[.91,.57]],.56,.08,c);
   oval(b,1.21,.36,.58,.14,.14,.08,sun)
}
function helmet(b,f,a,c,d,e){
   const king=f==='king',tiger=f==='tiger'||f==='thunder',divine=f==='super',moon=f==='moon';
   oval(b,0,.18,-.14,1.54,1.31,1.49,king?night:divine?white:a,32);
   const band=divine?gold:king?gun:tiger?blue:moon?violet:c;
   b.cyl(0,-.22,-.14,1.51,.16,band,'y',36,1.56);
   b.cyl(0,-.33,-.14,1.48,.07,gun,'y',36,1.5);
   b.loft([[-.34,0,-1.46,.48,.22,.06],[.46,0,-1.49,.51,.38,.1],
      [1.16,0,-1.04,.41,.53,.12],[1.55,0,-.14,.32,1.29,.085]],band);
   b.pair(()=>{
      b.plate([[.29,-.28],[.32,.14],[1.24,.34],[1.11,-.32],[.64,-.61]],-1.18,.56,divine?white:band,'z',.17);
      for(let j=0;j<3;j++)b.box(.61+.076*j,-.26+.134*j,-1.48,.44,.074,.083,divine?gun:gold,.017,[0,.3,.14]);
      b.plate([[.47,-.33],[1.42,-.15],[1.14,-.81],[.57,-.92]],-.83,.68,d,'z',.14)
   });
   b.loft([[-1.12,0,.24,1.32,1.65,.42],[-.5,0,.36,2.23,2.12,.54],[.44,0,.17,2.86,2.43,.53],[1.06,0,.12,2.21,1.98,.6]],night);
   b.loft([[-1.23,0,1.05,.46,.62,.13],[-.84,0,1.03,1.4,1.15,.28],[-.51,0,1.16,1.78,1.22,.48],[-.23,0,1.13,.41,1.27,.13]],d);
   b.pair(()=>{
      b.cyl(1.32,.04,.16,.68,.54,gun,'x',24,.58);
      b.cyl(1.59,.04,.16,.47,.08,gold,'x',24);
      b.cyl(1.65,.04,.16,.33,.1,navy,'x',20);
      b.plate([[.13,-.31],[1.14,.012],[.89,-.34],[.42,-.48]],1.49,.14,paint(0x00ed94,.25,.3,1.06),'z',.12);
      b.plate([[.05,-.26],[1.43,.19],[1.25,.47],[.56,.39]],1.55,.12,gold,'z',.12);
      b.plate([[.92,-.44],[1.4,.24],[1.54,-.48],[1.08,-1.19],[.8,-1.02]],.98,.72,king?chrome:d,'z',.13);
      for(let j=0;j<3;j++)b.box(1.23-.09*j,-.44-j*.154,1.374,.31,.055,.05,gun,.014,[0,0,.4]);
      if(king){
         leaf(b,1.05,.4,2.29,1.97,.42,.72,night,gold);
         for(let j=0;j<3;j++)leaf(b,.18+.32*j,.12,.21+.4*j,1.03+j*.113,1.62,.245,gold)
      }else{
         b.plate([[0,-.26],[1.53,.36],[1.27,1.03],[0,1.44]],1.18,.75,tiger?white:moon?violet:divine?gold:c,'z',.1);
         leaf(b,.05,-.26,divine?2.23:2.08,moon?1.83:1.62,1.58,.31,tiger?navy:gold);
         if(f==='phoenix'||f==='thunder'||divine||moon)leaf(b,.41,.61,1.17,2.24,1.17,.38,moon?jade:gold);
         if(tiger)leaf(b,.84,-.53,.75,-1.43,1.29,.32,white,chrome)
      }
   });
   if(!king){
      const cap=f==='thunder'?violet:tiger?blue:f==='lion'?gold:moon?jade:red;
      b.loft([[-.22,0,1.64,.06,.12,.02],[.62,0,1.34,2.2,.93,.35],[1.29,0,.87,1.36,1.37,.34],[1.61,0,.54,.24,1,.09]],cap);
      leaf(b,0,1.02,0,divine?3.04:tiger?2.05:3.11,1.17,.356,tiger?e:gold);
      if(f==='thunder'){
         b.pair(()=>{
            leaf(b,.17,.4,2.04,1.89,1.56,.59,night,gold);
            leaf(b,.22,.28,2.15,1.12,1.81,.27,gold)
         });
         b.plate([[0,.17],[.56,.89],[0,1.75],[-.56,.89]],1.87,.19,gold,'z',.13);
         b.plate([[0,.36],[.41,.9],[0,1.49],[-.41,.9]],1.98,.22,violet,'z',.21)
      }else if(tiger||divine||moon)jewel(b,0,.73,1.83,.32,divine?ruby:lens)
   }
}
function shoulders(b,f,a,c,d,e){
   const tiger=f==='tiger'||f==='thunder';
   oval(b,.28,0,-.04,1.21,.97,1.05,d);
   if(f==='king'){
      b.plate([[-.74,.6],[.41,1.19],[1.47,1.01],[1.31,-.36],[.59,-1.04],[-.44,-.71]],.68,.92,gold,'z',.065);
      b.plate([[-.62,.57],[.41,1.06],[1.32,.91],[1.18,-.34],[.58,-.87],[-.32,-.63]],1.14,.12,night);
      for(let j=0;j<3;j++){
         const x=j*.53-.18;
         oval(b,x,.78,.42,.35,.49,.97,chrome);
         leaf(b,x,.73,x+.26,-.39+.12*j,1.4,.38,gold)
      }
      return
   }
   if(tiger||f==='moon'){
      b.plate([[-.74,.31],[.33,1.14],[1.52,.67],[1.14,-.41],[.18,-.87]],.27,1.66,white,'z',.18);
      b.plate([[-.46,.24],[.43,.23],[1.42,.47],[.29,-.34]],1.1,.094,f==='moon'?violet:blue);
      for(let j=0;j<2;j++)leaf(b,.84,.5-j*.73,3.98-j*.21,1.62-j*1.14,.25,.9,gold);
      return
   }
   if(f==='phoenix'){
      oval(b,.49,.25,.12,1.4,1.22,1.15,gold);
      oval(b,.58,.18,.58,1.17,1,1,red);
      leaf(b,-.39,.84,2.67,1.12,.88,.48,gold);return
   }
   const tall=f==='lion'?1.54:1;
   b.at(0,0,.71,null,()=>{
      b.plate([[-.77,.21],[.71,1.44],[3.87,2.71],[2.42,.24],[.15,-.83]],0,.95,c,'z',.106);
      b.plate([[-.69,.36],[.37,1.45],[3.91,2.78],[1.64,.94]],-.37,.62,f==='super'?navy:c,'z',.083);
      b.plate([[.04,-.78],[1.76,-.25],[3.1,1.42],[1.34,.37]],-.46,.43,d,'z',.099);
      leaf(b,.28,.24,3.51,3.19,-.57,.76,c);
      crest(b,f==='super'?blue:gold)
   },V(f==='super'?1.13:1,tall,1))
}
function wings(b,f){
   if(f==='king'||f==='moon'){
      for(let j=0;j<5;j++){
         const x=.46*j,y=f==='moon'?-2:-4.9;
         b.loft([[y+.25*Math.sin(j*2),1.28*x+.61,-1.63,.89,.24,.077],
            [-1.6,x+.21,-.97,.74,.37,.13],[.28,.71*x,0,.66,.36,.12]],f==='moon'?jade:j%2?red:paint(0xa30921,.35,.22))
      }
   }else if(f==='super'||f==='phoenix'){
      for(let j=0;j<3;j++){
         const y=(f==='super'?1.94:4.12)-j*2.71,x=6.81-.43*j;
         leaf(b,0,-.27*j,x,y,-j*.47,1.29,f==='super'?navy:fire);
         leaf(b,1,-.26*j+.09,x+.53,y+.12,-j*.47+.13,.93,gold);
         leaf(b,.24,-.26*j+.04,x+.52,y+.12,-j*.47-.22,1.07,gold,white);
         if(f==='super')leaf(b,.12,-.32*j,x*.74,y*.79,-j*.47-.39,.29,sun)
      }
      if(f==='super')leaf(b,0,.31,2.6,3.06,-.85,1.1,night)
   }else if(f==='tiger'||f==='thunder'){
      leaf(b,0,0,1.86,2.81,-.79,.5,navy);
      leaf(b,.7,.66,2.17,3.06,-.89,.24,chrome)
   }else{
      for(let j=0;j<3;j++)leaf(b,.32,.2,3.5-.61*j,f==='lion'?2-j*2:-1.76-.5*j,-.52*j,.64,gold)
   }
}
function sword(b,f){
   const king=f==='king',superForm=f==='super',blade=superForm?night:king?night:f==='thunder'?navy:gold;
   if(!king&&!superForm){
      b.plate([[0,-2.94],[.53,-1.59],[0,-1.87],[-.53,-1.59]],0,.34,red,'z',.09);
      b.cyl(0,-1.54,0,.19,.69,red,'y',12)
   }
   b.cyl(0,-.12,0,.177,2.32,king?gold:red,'y',16);
   for(let j=0;j<9;j++)b.cyl(0,-1.2+.21*j,0,.19,.059,gold,'y',16);
   b.pair(()=>{
      leaf(b,0,.65,1.39,superForm?2.05:1.23,0,.44,superForm?gold:red);
      leaf(b,.14,.58,.95,.13,0,.36,gold)
   });
   jewel(b,0,.6,.16,.415,lens);jewel(b,0,.6,-.44,.34,lens);
   if(king){
      b.plate([[0,.84],[1.31,1.49],[1.51,4.28],[.91,6.22],[-.69,8.24],[-.37,5.4],[-.65,2.66]],0,.44,night,'z',.057);
      b.plate([[-.73,1.24],[.16,1.52],[.29,5.59],[-.35,7.35],[-.56,5.26]],0,.58,gold,'z',.093);
      leaf(b,-.11,5.45,-1.55,9.12,0,1,gold);return
   }
   b.loft([[.82,0,0,.39,.33,.13],[1.41,0,0,1.03,.39,.18],[5.87,0,0,.68,.28,.13],[6.58,0,0,1.24,.37,.17],[8.61,0,0,.032,.025,.01]],blade);
   b.pair(()=>{
      leaf(b,.46,1.33,.05,8.46,0,.241,superForm?gold:sun);
      if(superForm)leaf(b,.23,1.4,.83,3.38,0,.265,gold)
   });
   for(const s of [-1,1])b.plate([[0,1.21],[.12,1.68],[0,6.65],[-.12,1.68]],s*.184,.038,superForm?gold:sun)
}
const cache=new Map();
export function armor(f,key){
   const id=f+'/'+key;
   if(cache.has(id))return cache.get(id);
   const [a,c,d,e]=colors[f],b=new Parts(),asc=f==='super';
   switch(key){
   case 'head':helmet(b,f,a,c,d,e);break;
   case 'shoulder':shoulders(b,f,a,c,d,e);break;
   case 'wing':wings(b,f);break;
   case 'sword':sword(b,f);break;
   case 'hip':
      oval(b,0,.13,0,1.5,.83,1.05,a);
      b.loft([[-.75,0,.39,.54,.79,.2],[.1,0,.5,2,1.46,.39],[.74,0,.21,2.31,1.78,.41]],a);
      b.pair(()=>leaf(b,.75,.57,1.55,-.82,.69,.45,e));break;
   case 'body':
      oval(b,0,0,0,1.98,1.33,1.41,a,28);
      b.loft([[-1.26,0,-.95,.42,.52,.2],[-.23,0,-1.26,1.45,.83,.25],[1.12,0,-.84,1.73,.85,.36]],asc?white:a);
      b.pair(()=>{
         leaf(b,.02,-.88,1.55,.95,-1.41,.43,asc?gold:gun);
         b.plate([[.1,-.49],[.86,.84],[1.91,1.19],[1.73,-.37],[.52,-.92]],.66,1.11,a,'z',.14);
         leaf(b,.22,-.27,1.91,1.38,1.19,.57,red);
         b.cyl(1,-.07,-1.23,.48,.68,gun,'z',18);
         b.cyl(1,-.07,-1.59,.34,.11,gold,'z',18);
         b.cyl(1,-.07,-1.67,.21,.1,lens,'z',18)
      });
      jewel(b,0,-.17,1.32,.65,f==='lion'?sun:asc?lens:ruby);break;
   case 'arm':oval(b,0,0,0,.68,.71,.66,gun);b.cyl(0,-.68,0,.55,1.32,d,'y',20,.62);break;
   case 'elbow':
      oval(b,0,0,0,.54,.54,.54,steel);
      b.loft([[-1.19,0,0,1.52,1.53,.46],[-.88,0,.12,1.67,1.52,.52],[.3,0,0,1.09,1.05,.35]],a);
      b.cyl(0,-1.19,0,.69,.18,e,'y',24);
      jewel(b,.07,-.7,.84,.39,asc?lens:gold);break;
   case 'hand':
      b.box(0,0,0,1.06,.92,.74,d,.24);
      for(let i=0;i<4;i++){
         const x=-.39+.26*i;
         b.box(x,-.05,.36,.25,.61,.46,d,.078);
         b.box(x,-.34,.16,.243,.31,.44,d,.07,[.17,0,0])
      }
      b.box(-.48,.11,.3,.38,.62,.42,d,.1,[0,0,.52]);break;
   case 'leg':oval(b,0,-.51,0,.76,1.02,.72,d);b.cyl(0,-1,0,.5,1,ink,'x',18);break;
   case 'shin':
      b.loft([[-1.25,0,0,1.82,1.87,.44],[-.63,0,0,1.77,1.56,.48],[.04,0,.03,1.43,1.38,.42]],d);
      leaf(b,.06,-.89,.05,.52,.69,.82,a);
      b.cyl(.75,-.22,0,.41,.3,gun,'x',24);b.cyl(.91,-.22,0,.31,.09,e,'x',24);break;
   case 'boot':
      b.loft([[-.57,0,.74,2.21,3.58,.49],[-.32,0,.75,2.25,3.6,.56],[.15,0,.36,2.03,2.62,.48],[.61,0,0,1.5,1.82,.39]],d);
      b.box(0,-.56,.75,2.24,.15,3.51,gun,.058);
      b.plate([[-.51,.43],[.13,.89],[1,.59],[2.61,-.44],[1.4,-.12]],0,1.45,a,'x',.082);
      b.box(0,-.19,-.95,1.28,.62,.34,asc?navy:a,.11);
      for(let j=0;j<3;j++)b.box(0,-.36+j*.17,-1.139,.86,.075,.08,j===2?gold:gun,.02);
      if(asc||f==='phoenix'){
         b.plate([[.29,.58],[2.45,-.39],[2.74,-.45],[1.26,.41]],0,.89,gold,'x',.12);
         leaf(b,.77,-.35,.63,.89,.13,.57,gold)
      }
      break;
   case 'halo':
      for(let j=0;j<60;j++)b.at(0,0,0,[0,0,j*TAU/60],()=>{
         b.box(0,3.27,0,.38,.35,.39,gold,.054);
         b.box(0,2.98,0,.35,.22,.23,emitter(0x42ffe7),.039);
         if(j%6===0)leaf(b,0,3.16,0,4.38,0,.69,gold)
      });
      break;
   case 'tail':
      b.cyl(0,0,-.36,.37,.8,asc?white:blue,'z',8,.52);
      b.cyl(0,0,-.72,.43,.13,night,'z',8,.34);
      b.plate([[-.76,.31],[-.56,.81],[-.07,.37]],0,.21,asc?night:navy,'x',.08);break;
   case 'tip':
      b.cyl(0,0,-1.23,.02,2.54,asc?white:blue,'z',6,.49);
      b.pair(()=>{
         b.plate([[0,-2.61],[.91,-.29],[.12,-.74]],0,.31,night,'y',.1);
         b.plate([[0,-2.37],[.74,-.54],[.08,-.93]],0,.45,asc?white:chrome,'y',.19)
      });break
   }
   const geo=b.geo();geo.userData.shared=true;geo.computeBoundingBox();cache.set(id,geo);return geo
}
