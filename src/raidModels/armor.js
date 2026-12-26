// Hull coordinates trace the centreline of each front photograph. X is radial,
// Y runs down the sheet, Z points out of it. Store vertices in pivot-local
// space so a joint can rotate without rebuilding or re-batching its armour.
import {T,V,group,PI} from '../common.js';

const Y=V(0,1,0);
export function hinge(parent,name,at){
 const [x,y,z]=at,[a,b,c]=parent.userData.at;
 const g=group(parent,x-a,b-y,z-c);
 g.userData.at=at;g.name=name;
 return g
}
export function surface(root,mirrored=false){
 const [ox,oy,oz]=root.userData.at;
 let sign=1;
 const layers=[0,1].map(()=>({p:[],n:[],c:[]}));
 const color=new T.Color(),matrix=new T.Matrix4(),quat=new T.Quaternion();
 function add(geo,c,x=0,y=0,z=0,q=null){
    const {p,n,c:colors}=layers[+(typeof c==='string')];
    color.set(c);
    if(q)geo.applyMatrix4(matrix.makeRotationFromQuaternion(q));
    const {position:P,normal:N}=geo.attributes,I=geo.index?.array;
    for(let i=0,len=I?.length??P.count;i<len;i++){
       const j=sign>0?i:i+2-2*(i%3),k=I?I[j]:j;
       p.push(sign*(x+P.getX(k))-ox,oy-y+P.getY(k),z+P.getZ(k)-oz);
       n.push(sign*N.getX(k),N.getY(k),N.getZ(k));
       colors.push(color.r,color.g,color.b)
    }
    geo.dispose()
 }
 // A plate has an actual machined edge and can be set on any of the three
 // principal planes. Its front face includes the chamfer in the depth.
 function plate(c,path,z,d=3,b=.6,plane='front'){
    const shape=new T.Shape(path.map(([x,y])=>new T.Vector2(x,-y)));
    b=Math.min(b,d*.4);
    const g=new T.ExtrudeGeometry(shape,{depth:d-2*b,bevelEnabled:b>0,bevelThickness:b,bevelSize:b,bevelSegments:1,steps:1});
    g.translate(0,0,z-d+b);
    if(plane==='side')g.rotateY(PI/2);
    if(plane==='top')g.rotateX(-PI/2);
    add(g,c)
 }
 function box(c,x,y,z,w,h,d,b=1){
    b=Math.min(b,w*.2,h*.2,d*.2);
    const l=x-w/2+b,r=x+w/2-b,t=y-h/2+b,u=y+h/2-b;
    plate(c,[[l,t],[r,t],[r,u],[l,u]],z+d/2,d,b)
 }
 // Rings [y, x, z, width, depth, corner cut] from top to bottom. Consecutive
 // rings can rake, taper and flare independently. Optional front and rear
 // offsets give a slant to the rim without shearing the entire limb.
 function loft(c,rows){
    const rings=rows.map(([y,x,z,w,d,b=3,front=0,rear=0])=>{
       const l=x-w/2,r=x+w/2,f=z+d/2,a=z-d/2;
       b=Math.min(b,w*.49,d*.49);
       return [[l+b,-y-front,f],[r-b,-y-front,f],[r,-y-front,f-b],[r,-y-rear,a+b],
               [r-b,-y-rear,a],[l+b,-y-rear,a],[l,-y-rear,a+b],[l,-y-front,f-b]]
    });
    const p=[],end=rings.at(-1);
    for(let j=1;j<rings.length;j++)for(let i=0;i<8;i++){
       const u=rings[j-1],v=rings[j],k=(i+1)%8;
       p.push(...u[i],...v[i],...u[k],...v[i],...v[k],...u[k])
    }
    for(let i=1;i<7;i++)p.push(...rings[0][0],...rings[0][i],...rings[0][i+1],...end[0],...end[i+1],...end[i]);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();add(g,c)
 }
 function rod(c,[x,y,z],[a,b,d],r,R=r,segments=24){
    const v=V(a-x,y-b,d-z),len=v.length();if(len<.001)return;
    add(new T.CylinderGeometry(R,r,len,segments),c,(a+x)/2,(y+b)/2,(z+d)/2,quat.setFromUnitVectors(Y,v.normalize()))
 }
 function line(c,points,r=1){
    for(let i=1;i<points.length;i++)rod(c,points[i-1],points[i],r,r,8)
 }
 function ball(c,x,y,z,w,h=w,d=w,n=24){
    add(new T.SphereGeometry(1,n,Math.ceil(n*.65)).scale(w,h,d),c,x,y,z)
 }
 function hoop(c,x,y,z,r,w,angle=0){
    add(new T.TorusGeometry(r,w,8,32).rotateY(angle),c,x,y,z)
 }
 // Sweep radial skins over the disc ribs with smooth circumferential normals.
 function sector(c,cx,cy,a,b,rows){
    const p=[],idx=[],n=48;
    for(let j=0;j<rows.length;j++){
       const [rx,ry,z]=rows[j];
       for(let i=0;i<=n;i++){
          const angle=a+(b-a)*i/n;
          p.push(cx+Math.cos(angle)*rx,-cy-Math.sin(angle)*ry,z);
          const k=j*(n+1)+i;
          if(i&&j)idx.push(k-n-2,k,k-n-1,k-n-2,k-1,k)
       }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);
    g.computeVertexNormals();add(g,c)
 }
 function pair(fn){for(sign of [-1,1])fn(sign);sign=1}
 function finish(){
    for(const [i,{p,n,c}] of layers.entries()){
       if(!p.length)continue;
       const g=new T.BufferGeometry();
       for(const [name,data] of [['position',p],['normal',n],['color',c]])g.setAttribute(name,new T.Float32BufferAttribute(data,3));
       const material=i?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):new T.MeshStandardMaterial({vertexColors:true,roughness:.44,metalness:.26});
       const mesh=new T.Mesh(g,material);mesh.name=root.name+(i?'-lights':'-plating');
       mesh.receiveShadow=mesh.castShadow=!i;root.add(mesh)
    }
 }
 sign=mirrored?-1:1;
 return {plate,box,loft,rod,line,ball,hoop,sector,pair,finish}
}
