import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {T,V,smoothstep as ease} from './common.js';

// Sculpt in each plate's bind space. The mirrored fields act on overlapping
// seam, bevel, paint and backing vertices together, including the black liners.
function helmet(x,y,z,out){
   const a=Math.abs(x);
   if(z<.005||a>.5)return false;
   const face=ease(z,.2,.39)*(1-ease(a,.154,.232));
   const jaw=face*(1-ease(y,.034,.093))*ease(y,-.225,-.145);
   const eye=face*ease(y,-.07,.096)*(1-ease(y,.125,.245));
   const rim=ease(a,.115,.21)*(1-ease(a,.225,.248))*ease(z,.009,.19)*(1-ease(y,.055,.24));
   // Set the bridge forward of the chin root and sweep the cheek guards
   // backwards towards the ear. Keep the bottom edge within the neck envelope.
   const flare=rim*ease(y,-.215,.14);
   const brow=face*ease(y,.109,.16)*(1-ease(y,.22,.32));
   const cheek=rim*(1-ease(y,-.203,.11));
   const stem=face*ease(y,.27,.34)*(1-ease(y,.38,.51));
   out.set(x*(1+.115*jaw+.083*flare-.041*cheek+.109*stem),
      y+.020*eye+.011*jaw+.015*brow+.008*rim,
      z+.057*jaw+.009*eye+.017*brow+.027*rim+.011*flare);
   return true
}
function breastplate(x,y,z,out){
   if(y>=1.67||y<=.78||z<=.38)return false;
   const a=Math.abs(x);
   const peak=ease(z,.38,.805)*ease(y,.78,1.21)*(1-ease(y,1.47,1.67));
   const centre=peak*(1-ease(a,.22,.48));
   const lip=centre*ease(y,1.11,1.392);
   // Leave the collar, arm pivots and the beam aperture on their authored axes.
   out.set(x*(1-.046*centre),
      y-.037*centre+.038*lip+.078*peak*ease(a,.17,.405),
      z+.064*centre-.064*lip-.046*peak*ease(a,.23,.57));
   return true
}

// Keep the front and rear crests on the same rake. Raise the red cut-out
// above the white rail and expose the four stepped exhaust louvers.
function shoulder(x,y,z,out){
   if(y<.1)return false;
   const a=Math.abs(x),sweep=ease(y,.11,.68),tip=ease(a,.54,1.01);
   out.set(x*(1+.045*tip), y+sweep*(.074*tip-.035*ease(Math.abs(z),.397,.493)*ease(a,.28,.52)), z);
   return true
}
const done=new WeakSet();
function shape(geometry,warp){
   if(done.has(geometry))return;
   const {position:p,normal:n,color,finish}=geometry.attributes;
   const v=V(),dx=V(),dy=V(),dz=V(),normal=V(),jacobian=new T.Matrix3();
   // Inverse transpose preserves the artist's hardened normals at split seams.
   const h=.0001;
   for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      // The two gold fins and their black seat move as rigid pieces. Moving
      // the base with the face would fold the very narrow bevel at the tip.
      const fin=warp===helmet && ((color.getX(i)>.98&&color.getX(i)<.999&&color.getY(i)>.4&&color.getY(i)<.43)
        ||(color.getX(i)<.003&&y>.097&&Math.abs(x)<.31&&z>.525));
      if(fin){p.setZ(i,z+.039);continue}
      if(!warp(x,y,z,v))continue;
      if(!warp(x+h,y,z,dx))dx.set(x+h,y,z);
      if(!warp(x,y+h,z,dy))dy.set(x,y+h,z);
      if(!warp(x,y,z+h,dz))dz.set(x,y,z+h);
      dx.sub(v);dy.sub(v);dz.sub(v);
      jacobian.set(dx.x,dy.x,dz.x,dx.y,dy.y,dz.y,dx.z,dy.z,dz.z).invert().transpose();
      normal.fromBufferAttribute(n,i).applyNormalMatrix(jacobian);
      // Rigid links have baked material colors. Select both gold eye layers
      // and the cyan forehead glass without relying on export-specific indices.
      if(warp===helmet){
         const red=color.getX(i),green=color.getY(i);
         if(red>.999 && green>.3 && green<.89 && y<.17 && Math.abs(x)<.2){
            v.z+=.020;v.y+=.004;
            if(green>.8){color.setXYZ(i,1,.63,.083);finish.setZ(i,1.85)}
         }
         if(red<.01 && green>.12 && z>.49 && y>.4){
            color.setXYZ(i,.055,.85,1);finish.setZ(i,.82)
         }
      }
      if(warp===shoulder && Math.abs(x)>.41 && Math.abs(z)>.515 && y>.11){
         const red=color.getX(i);
         if(red>.46 && red<.48){
            v.z+=Math.sign(z)*.011;v.x+=Math.sign(x)*.022;
            color.setXYZ(i,.255,.272,.324)
         }
      }
      p.setXYZ(i,v.x,v.y,v.z);n.setXYZ(i,normal.x,normal.y,normal.z)
   }
   p.needsUpdate=n.needsUpdate=color.needsUpdate=finish.needsUpdate=true;
   geometry.computeBoundingBox();geometry.computeBoundingSphere();
   if(warp===helmet)bridge(geometry);
   done.add(geometry)
}
export function contourFreedom(nodes){
   shape(nodes.get('head').geometry,helmet);
   shape(nodes.get('chest').geometry,breastplate);
   shape(nodes.get('pauldronL').geometry,shoulder);
   shape(nodes.get('pauldronR').geometry,shoulder);
}

// A folded gold bridge under the red jewel joins the two separate brow fins.
function bridge(geometry){
   const positions=[],colors=[],finish=[];
   for(const sign of [-1,1]){
      const tip=[0,.103,.654], peak=[0,.261,.621], wing=[sign*.091,.261,.595];
      const base=[0,.103,.537],heel=[sign*.091,.261,.484];
      function plate(a,b,c){
         for(const point of sign>0?[a,b,c]:[a,c,b]){
            positions.push(...point); colors.push(.9911,.4125,.0152); finish.push(.29,.49,0,.96)
         }
      }
      plate(tip,wing,peak);
      plate(tip,base,heel);
      plate(tip,heel,wing);
      plate(peak,wing,heel)
   }
   const trim=new T.BufferGeometry();
   for(const [key,data,itemSize] of [['position',positions,3],['color',colors,3],['finish',finish,4]]){
      trim.setAttribute(key,new T.Float32BufferAttribute(data,itemSize));
   }
   const normal=geometry.attributes.normal;
   trim.setAttribute('normal',new T.BufferAttribute(new normal.array.constructor(positions.length),3,normal.normalized));
   trim.computeVertexNormals();trim.setIndex(Array.from({length:positions.length/3},(_,i)=>i));
   const merged=mergeGeometries([geometry,trim]);
   for(const [id,attribute] of Object.entries(merged.attributes))geometry.setAttribute(id,attribute);
   geometry.setIndex(merged.index);geometry.computeBoundingBox();geometry.computeBoundingSphere()
}
