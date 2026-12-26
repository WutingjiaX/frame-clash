import {T} from './common.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Folded armour around the existing vented mask. Cross sections are in
// thousandths of the helmet's local space, measured from its neck joint.
// Both sides are baked into the same rigid mesh once, before instancing.
export function fitHelmet(head){
 const {position,normal,color,finish}=head.attributes;
 const n=new T.Vector3();
 for(let i=0;i<position.count;i++){
    const x=Math.abs(position.getX(i)),y=position.getY(i),z=position.getZ(i);
    // The original long neck pin rotates with the helmet. Recess it in
    // the new sliding race so it cannot pierce the front during a high look-up.
    if(y<-.242&&x<.123&&Math.abs(z)<.13){
       position.setXYZ(i,.5*position.getX(i),-.174+(y+.244)*.16,.5*z);
       n.fromBufferAttribute(normal,i);n.y*=.5/.16;n.normalize();
       normal.setXYZ(i,n.x,n.y,n.z)
    }
    const glow=finish.getZ(i);
    // The emerald edge and the lens have different materials in the GLB.
    // Bring the inner eye up to the eyelid, without moving the dark socket.
    if(glow>.1&&color.getY(i)>.1){
       if(x>.045&&x<.17&&y>.175&&y<.25&&z>.25){
          position.setY(i,.2+(y-.2)*1.12+.002);
          position.setZ(i,z+.004);
          n.fromBufferAttribute(normal,i);n.y/=1.12;n.normalize().toArray(normal.array,i*3);
          finish.setZ(i,glow*1.26)
       }else if(x<.042&&y>.59&&z>.3){
          position.setX(i,position.getX(i)*1.1);
          position.setZ(i,z+.002);
          n.fromBufferAttribute(normal,i);n.x/=1.1;n.normalize().toArray(normal.array,i*3);
          finish.setZ(i,glow*2.1)
       }
    }
    // Set the louvres back inside their white bezels.
    if(x>.294&&x<.37&&y>.014&&y<.165&&z>-.04&&z<.075&&color.getX(i)>.04&&color.getX(i)<.06){
       const inset=T.MathUtils.smoothstep(x,.294,.329);
       position.setZ(i,z-.0035*inset);
       position.setX(i,position.getX(i)-Math.sign(position.getX(i))*.003*inset);
       color.setXYZ(i,.102,.119,.146)
    }
 }
 const points=[],coats=[],tints=[];
 const shell=0xeff2fa,edge=0xffffff,lining=0xcbd2e0,shadow=0x445268;
 for(const side of [-1,1]){
    const face=(a,b,c,tint)=>{
       const col=new T.Color(tint);
       for(const [x,y,z] of side>0?[a,b,c]:[c,b,a]){
          points.push(side*x/1000,y/1000,z/1000);
          coats.push(.36,.26,0,tint===lining?.78:.94);
          tints.push(col.r,col.g,col.b)
       }
    };
    const strip=(a,b,paints)=>{
       for(let i=0;i<a.length-1;i++){
          const tint=paints[i];
          face(a[i],b[i],b[i+1],tint);face(a[i],b[i+1],a[i+1],tint)
       }
    };
    // Socket lip wraps around the corner below the eye and into the cheek.
    const brow=[[0,164,460],[43,157,433],[103,136,376],[158,158,323],[192,186,270]];
    const ridge=[[0,157,477],[43,149,452],[103,125,395],[158,146,342],[192,175,280]];
    const bottom=[[0,137,466],[43,128,436],[103,101,370],[158,118,308],[192,152,242]];
    strip(brow,ridge,[edge,edge,shell,shell]);
    strip(ridge,bottom,[lining,lining,lining,lining]);
    // The opening narrows behind the chin. A dark gasket separates the
    // white return from the central plate instead of exposing the inner hull.
    const rows=[
       [[69,-126,399],[67,-125,415],[64,-122,418],[62,-117,420],[60,-111,422],[55,-107,404]],
       [[105,-88,351],[102,-85,375],[99,-83,380],[93,-77,386],[90,-69,390],[78,-64,360]],
       [[155,-27,290],[152,-25,322],[148,-23,327],[141,-18,338],[131,-15,352],[115,-7,321]],
       [[166,90,303],[165,98,318],[161,100,325],[157,101,327],[142,110,375],[125,114,351]]
    ];
    for(let k=1;k<rows.length;k++)strip(rows[k-1],rows[k],[lining,edge,shell,shadow,lining]);
 }
 const inserts=new T.BufferGeometry();
 inserts.setAttribute('position',new T.Float32BufferAttribute(points,3));
 inserts.setAttribute('color',new T.Float32BufferAttribute(tints,3));
 inserts.setAttribute('finish',new T.Float32BufferAttribute(coats,4));
 inserts.computeVertexNormals();
 inserts.setIndex(Array.from({length:points.length/3},(_,i)=>i));
 const g=mergeGeometries([head,inserts]);
 g.userData.shared=true;g.name=head.name;
 g.computeBoundingSphere();return g
}
