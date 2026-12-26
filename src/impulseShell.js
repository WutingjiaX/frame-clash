import {V} from './common.js';

// The shin, removable cover and vent details share the knee's local origin.
// Use the same section on all three, including lower detail distances.
const fitted=new WeakSet();
function shapeCalf(g){
   if(fitted.has(g))return;
   const {position,normal}=g.attributes,n=V();
   for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      // Concentrate volume just below the knee, taper to the ankle bearing.
      const radius=y<-.719 ? .982 : .752;
      const t=(y+.719)/radius;
      if(Math.abs(t)>=1)continue;
      const w=(1-t*t)**2,dw=-4*t*(1-t*t)/radius;
      // Keep the white leading rib slim while the red cowling flares out.
      const u=Math.min(1,Math.max(0,(z-.13)/.49));
      const flare=.302-.368*u*u*(3-2*u);
      const width=1+w*flare,depth=1+.065*w;
      const raise=.104*(y+.82);
      // Add depth at the leading edge. Keep the back clear of the sword tips.
      position.setXYZ(i,x*width,y+w*raise,z+.065*w*(z+.9));
      // Inverse transpose for this section, preserving the baked flat edges.
      n.fromBufferAttribute(normal,i);
      n.x/=width;
      n.z=(n.z+6*.368*u*(1-u)*w*x*n.x/.49)/depth;
      n.y=(n.y-dw*(x*flare*n.x+(z+.9)*.065*n.z))/(1+.104*w+raise*dw);
      n.normalize();
      normal.setXYZ(i,n.x,n.y,n.z)
   }
   position.needsUpdate=normal.needsUpdate=true;
   g.computeBoundingBox();g.computeBoundingSphere();fitted.add(g)
}

// Bake vertex edits exactly once before constructing any alternate index sets.
export function shapeImpulse(nodes){
   for(const [name,{geometry}] of nodes){
      if(!geometry)continue;
      if(/^(shin|greave|microGreave)[LR]$/.test(name))shapeCalf(geometry);
      if(fitted.has(geometry))continue;
      for(let link=name;link;link=nodes.get(link)?.parent){
         if(link!=='skirtR'&&link!=='skirtL')continue;
         geometry.rotateZ(link==='skirtR'?.102:-.102);
         fitted.add(geometry);
         break
      }
   }
}

export function fitImpulseShell(links,side){
   links['skirt'+side].scale.set(1.055,1.026,1.022);
   links['pauldron'+side].scale.set(.762,.862,.924)
}
