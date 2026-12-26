import {T} from './common.js';

// Local cross sections of the PT crest. x,y,z are the ridge centres in
// helmet space, followed by the blade half-width and half-depth.
function crest(){
 const xyz=[],rgb=[],finish=[],panels=[];
 const gold=[1,.49,.008],amber=[1,.16,.007],edge=[1,.72,.09];
 function blade(s,sections,paint){
    const section=[[1,0],[.88,.5],[0,1],[-.88,.5],[-1,0],[-.84,-.54],[.84,-.54]];
    const a=s*.74,b=Math.sqrt(1-a*a);
    const rings=sections.map(([x,y,z,w,d])=>section.map(([u,v])=>[s*x-b*u*w,y+a*u*w,z+v*d]));
    function tri(p,q,r,colour){
       xyz.push(...p,...q,...r);
       for(let i=0;i<3;i++){
          rgb.push(...colour);
          finish.push(.29,.32,colour===amber?.33:.087,.96)
       }
    }
    for(let i=0;i<rings.length-1;i++){
       const near=rings[i],far=rings[i+1];
       for(let j=0;j<near.length;j++){
          const k=(j+1)%near.length;
          const color=paint===gold&&j===0?edge:paint;
          panels.push(xyz.length/3);
          tri(near[j],near[k],far[k],color);tri(near[j],far[k],far[j],color)
       }
    }
    const base=rings[0],tip=rings.at(-1);
    for(let j=2;j<base.length;j++){
       tri(base[0],base[j],base[j-1],paint);
       tri(tip[0],tip[j-1],tip[j],paint)
    }
 }
 for(const s of [-1,1]){
    blade(s,[
       [.056,.126,.536,.044,.046],[.192,.221,.526,.093,.074],
       [.33,.343,.425,.102,.077],[.395,.409,.366,.079,.063],
       [.713,.745,.016,.006,.008]
    ],gold)
 }
 blade(0,[
    [0,.092,.60,.021,.01],[0,.183,.611,.064,.055],
    [0,.335,.56,.059,.083],[0,.437,.498,.038,.059],
    [0,.836,.22,.004,.009]
 ],gold);
 // Amber inset follows the centre bevel.
 blade(0,[
    [0,.146,.656,.004,.009],[0,.193,.658,.034,.018],
    [0,.289,.642,.03,.02],[0,.34,.627,.004,.011]
 ],amber);
 const geo=new T.BufferGeometry();
 for(const [key,data,size] of [['position',xyz,3],['color',rgb,3],['finish',finish,4]])geo.setAttribute(key,new T.Float32BufferAttribute(data,size));
 geo.computeVertexNormals();
 // A fold across the diagonal of a tapered plate would read as a dent.
 const n=geo.attributes.normal,v=new T.Vector3(),w=new T.Vector3();
 for(const i of panels){
    v.fromBufferAttribute(n,i).add(w.fromBufferAttribute(n,i+3)).normalize();
    for(let j=i;j<i+6;j++)n.setXYZ(j,v.x,v.y,v.z)
 }
 return geo
}

// Replace the gold primitive while preserving the Blender splits and baked
// finish on the adjacent plates. The result stays a single indexed draw.
function helmet(geo){
 const trim=crest(),{position,color}=geo.attributes;
 const remap=new Int32Array(position.count).fill(-1);
 let keep=0;
 for(let i=0;i<position.count;i++){
    if(color.getX(i)>.95&&color.getY(i)>.42&&color.getZ(i)<.035)continue;
    remap[i]=keep++
 }
 const count=trim.attributes.position.count,indices=[];
 // Never emit a partial face if a future bake blends vertex colours.
 for(let i=0;i<geo.index.count;i+=3){
    const a=remap[geo.index.getX(i)],b=remap[geo.index.getX(i+1)],c=remap[geo.index.getX(i+2)];
    if(a>=0&&b>=0&&c>=0)indices.push(a,b,c)
 }
 for(let i=0;i<count;i++)indices.push(keep+i);
 for(const [key,src] of Object.entries(geo.attributes)){
    const size=src.itemSize,dst=new T.BufferAttribute(new src.array.constructor((keep+count)*size),size,src.normalized);
    for(let i=0;i<remap.length;i++)if(remap[i]>=0)dst.copyAt(remap[i],src,i);
    const extra=trim.attributes[key];
    if(extra)for(let i=0;i<count;i++)for(let c=0;c<size;c++)dst.setComponent(keep+i,c,extra.getComponent(i,c));
    geo.setAttribute(key,dst)
 }
 geo.setIndex(indices);
 // Draw the outer ear vanes inside the new V's span without moving the mask.
 const {position:p,normal:n}=geo.attributes,v=new T.Vector3();
 for(let i=0;i<keep;i++){
    const x=p.getX(i),d=Math.abs(x)-.36;
    if(d<=0)continue;
    p.setX(i,x-Math.sign(x)*.68*d*d);
    v.fromBufferAttribute(n,i);v.x/=1-1.36*d;v.normalize();
    n.setXYZ(i,v.x,v.y,v.z)
 }
 geo.computeBoundingBox();geo.computeBoundingSphere()
}

// Bell the calf between the knee bearing and the boot. Apply the inverse
// transpose of the profile derivative to keep the bevel highlights continuous.
function calf(geo){
 const {position:p,normal:n}=geo.attributes,v=new T.Vector3();
 for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i),u=(y+1.04)/1.27;
    if(Math.abs(u)>=1)continue;
    const bulge=(1-u*u)**2,slope=-4*u*(1-u*u)/1.27;
    const scale=1+.086*bulge;
    p.setXYZ(i,x*scale,y,(z-.42)*scale+.42);
    v.fromBufferAttribute(n,i);v.x/=scale;v.z/=scale;
    v.y-=.086*slope*(v.x*x+v.z*(z-.42));v.normalize();
    n.setXYZ(i,v.x,v.y,v.z)
 }
 geo.computeBoundingBox();geo.computeBoundingSphere()
}

const fitted=new WeakSet();
export function fitThirty(nodes){
 if(fitted.has(nodes))return;
 helmet(nodes.get('head').geometry);
 for(const side of ['L','R'])calf(nodes.get('shin'+side).geometry);
 fitted.add(nodes)
}
