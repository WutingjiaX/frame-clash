import {T,V,PI,UP,clamp,sat,group} from './common.js';
import {unzipSync} from 'fflate';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import wrapper from 'three/addons/libs/draco/gltf/draco_wasm_wrapper.js';
import binary from 'three/addons/libs/draco/gltf/draco_decoder.wasm';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {MTLLoader} from 'three/addons/loaders/MTLLoader.js';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {TGALoader} from 'three/addons/loaders/TGALoader.js';
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import basisScript from 'three/addons/libs/basis/basis_transcoder.js';
import basisData from 'three/addons/libs/basis/basis_transcoder.wasm';
// The transcoder lives in this file. Keep externally referenced textures under
// the same file-only loading manager as the model.
let ktxGPU;
export function configureTextures(renderer){ktxGPU=new KTX2Loader().detectSupport(renderer).workerConfig}
function createTextures(manager){
 const loader=new KTX2Loader(manager).setWorkerLimit(2);
 loader.workerConfig=ktxGPU;
 return loader
}
function compactDraws(items){
 if(items.length<7)return items;
 const groups=new Map(),result=[];
 for(const item of items){
   const {g,mat}=item;
   if(Array.isArray(mat)||mat.transparent||g.drawRange.start!==0||Number.isFinite(g.drawRange.count)){result.push(item);continue}
   const layout=Object.keys(g.attributes).sort().map(k=>{
      const a=g.attributes[k];
      return [k,a.itemSize,a.normalized,a.array.constructor.name].join('/')
   }).join(',');
   const key=mat.uuid+':'+Boolean(g.index)+':'+g.morphTargetsRelative+':'+layout;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(item)
 }
 for(const list of groups.values()){
    if(list.length===1){result.push(list[0]);continue}
    const merged=mergeGeometries(list.map(it=>it.g));
    if(!merged){result.push(...list);continue}
    merged.userData.shared=true;
    result.push({g:merged,mat:list[0].mat});
    for(const {g} of list)g.dispose()
 }
 return result
}
const draco=new DRACOLoader().setWorkerLimit(2);
draco._loadLibrary=async name=>name.endsWith('.wasm')?binary.slice().buffer:wrapper;
const modelExt=['glb','vrm','gltf','fbx','obj'];
const ext=s=>s.toLowerCase().split('.').pop();
const normalize=s=>{let name=s;try{name=decodeURIComponent(s)}catch{}return name.replaceAll('\\','/').replace(/^([.][/])+/,'').trim().toLowerCase()};
const fileKey=n=>normalize(n).split('/').at(-1);
const bytesAsText=arr=>new TextDecoder().decode(arr);
const transparent='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZL9sAAAAASUVORK5CYII=';
function archiveFiles(arr){
 let max=768*1024*1024;
 const unzip=unzipSync(arr,{filter:entry=>{
    if(entry.name.startsWith('__MACOSX')||entry.name.endsWith('/'))return false;
    if(!['glb','gltf','vrm','bin','fbx','obj','mtl','jpg','jpeg','png','webp','tga','bmp','ktx2','gif'].includes(ext(entry.name)))return false;
    if((max-=entry.originalSize)<0)throw Error('压缩包展开后过大，建议单独导入 GLB。');
    return true
 }});
 return Object.entries(unzip)
}
async function timed(job){
 let until;
 const timeout=new Promise((_,reject)=>{
   until=setTimeout(()=>reject(new Error('模型解码时间过长。可改用无压缩贴图的 GLB 重试。')),60000)
 });
 try{return await Promise.race([job,timeout])}finally{clearTimeout(until)}
}
export async function parseFiles(files){
 const assets=new Map(),urls=[],aliases=new Map(),warnings=new Set(),manager=new T.LoadingManager();
 let total=0;
 for(const f of files){
   total+=f.size;
   if(total>768*1024*1024)throw Error('一次导入最多 768 MB，请分批选择。');
   const bytes=new Uint8Array(await f.arrayBuffer());
   const pairs=ext(f.name)==='zip'?archiveFiles(bytes):[[f.name,bytes]];
   for(const [name,u] of pairs){assets.set(normalize(name),u);aliases.set(fileKey(name),normalize(name))}
 }
 const choices=[...assets.keys()].filter(s=>modelExt.includes(ext(s))).sort((a,b)=>modelExt.indexOf(ext(a))-modelExt.indexOf(ext(b))||assets.get(b).length-assets.get(a).length);
 const path=choices[0];if(!path)throw Error('没有找到整机模型。请选择 GLB、glTF、VRM、FBX、OBJ 或包含模型的 ZIP。');
 const data=assets.get(path),buffer=data.buffer.byteLength===data.byteLength?data.buffer:data.slice().buffer;
 const dir=path.slice(0,path.lastIndexOf('/')+1);
 const mime={jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',gif:'image/gif',bmp:'image/bmp'};
 const known=new Map();let ktx;
 manager.setURLModifier(uri=>{
   if(/^(?:blob:|data:)/i.test(uri))return uri;
   if(uri==='basis_transcoder.js'||uri==='basis_transcoder.wasm'){
     const code=uri.endsWith('.js');
     const url=URL.createObjectURL(new Blob([code?basisScript:basisData],{type:code?'text/javascript':'application/wasm'}));urls.push(url);return url
   }
   const name=normalize(uri),rel=name.replace(/^.*?[:][/][/][^/]+[/]/,'');
   const key=assets.has(name)?name:assets.has(dir+rel)?dir+rel:aliases.get(fileKey(name));
   if(!key){warnings.add('缺少外部资源，贴图可能不完整');return transparent}
   if(!known.has(key)){
     const url=URL.createObjectURL(new Blob([assets.get(key)],{type:mime[ext(name)]||'application/octet-stream'}));urls.push(url);known.set(key,url)
   }
   return known.get(key)
 });
 manager.addHandler(/\.tga$/i,new TGALoader(manager));
 let waiting=false,finish;
 const loaded=new Promise(resolve=>{finish=resolve});
 manager.onStart=()=>{waiting=true};manager.onLoad=()=>{waiting=false;finish()};manager.onError=()=>warnings.add('部分贴图读取失败');
 let root;
 try{
   if(['glb','vrm','gltf'].includes(ext(path))){
      ktx=createTextures(manager);
      const g=await timed(new GLTFLoader(manager).setKTX2Loader(ktx).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer,dir));
      root=g.scene;
   }else if(ext(path)==='fbx'){
      root=new FBXLoader(manager).parse(buffer,dir)
   }else if(ext(path)==='obj'){
      const loader=new OBJLoader(manager);
      const mt=[...assets.keys()].find(x=>ext(x)==='mtl');
      if(mt){
         const materials=new MTLLoader(manager).parse(bytesAsText(assets.get(mt)),dir);
         materials.preload();loader.setMaterials(materials)
      }
      root=loader.parse(bytesAsText(data));
   }
   if(waiting)await timed(loaded);
   if(!root)throw Error('场景中没有可读模型。');
   return extract(root,[...warnings],(files.find(f=>fileKey(f.name)===fileKey(path))?.name??files[0].name).replace(/\.[^.]+$/,'').slice(0,24))
 }finally{if(ktx?.transcoderPending)ktx.dispose();for(const u of urls)URL.revokeObjectURL(u)}
}
// Capture the rendered bind pose, retaining the source UVs and vertex weights.
function extract(root,warnings,name){
   const meshes=[],bones=[],seen=new Map(),bbox=new T.Box3(),materials=new Set();
   let faces=0;
   root.updateMatrixWorld(true);
   function boneIndex(b){
      if(!b)return -1;
      if(seen.has(b))return seen.get(b);
      const parent=boneIndex(b.parent),idx=bones.length;
      bones.push({name:b.name||'',p:b.getWorldPosition(V()),parent,bone:!!b.isBone});
      seen.set(b,idx);return idx
   }
   root.traverseVisible(o=>{
     if(!o.isMesh||!o.geometry?.attributes?.position)return;
     if(o.isSkinnedMesh)o.skeleton.update();
     const g=o.geometry,mat=o.material,attr=g.attributes;
     if(!mat||Array.isArray(mat)&&!mat.length||mat.visible===false||mat.opacity===0)return;
     for(const m of Array.isArray(mat)?mat:[mat]){
        if(!m)continue;
        materials.add(m);m.userData.shared=true;
        if(m.isMeshStandardMaterial){m.envMapIntensity=1.24;if(!m.roughnessMap)m.roughness=clamp(m.roughness,.22,.79)}
        if(m.map)m.map.anisotropy=4;
     }
     const base=g.clone();
     // Quantized GLTF attributes cannot hold world-space or calibrated positions.
     for(const channel of ['position','normal','tangent']){
       const src=base.attributes[channel];
       if(!src||src.array instanceof Float32Array&&!src.isInterleavedBufferAttribute)continue;
       const data=new Float32Array(src.count*src.itemSize);
       for(let j=0;j<src.count;j++)for(let k=0;k<src.itemSize;k++)data[j*src.itemSize+k]=src.getComponent(j,k);
       base.setAttribute(channel,new T.BufferAttribute(data,src.itemSize))
     }
     if(o.isSkinnedMesh){
        const v=V();
        for(let j=0;j<attr.position.count;j++){
           o.getVertexPosition(j,v);
           if(Number.isFinite(v.x+v.y+v.z))base.attributes.position.setXYZ(j,v.x,v.y,v.z)
        }
     }
     base.applyMatrix4(o.matrixWorld);base.morphAttributes={};
     if(!base.attributes.normal)base.computeVertexNormals();
     base.computeBoundingBox();
     if(o.matrixWorld.determinant()<0){
       const ix=base.index?.array.slice()||Uint32Array.from({length:attr.position.count},(_,j)=>j);
       for(let j=0;j<ix.length;j+=3){const v=ix[j];ix[j]=ix[j+1];ix[j+1]=v}
       base.setIndex(new T.BufferAttribute(ix,1))
     }
     faces+=Math.floor((g.index?.count??attr.position.count)/3);
     if(faces>2500000)throw Error('模型超过 250 万三角面，请换用轻量版。');
     const skin=o.isSkinnedMesh?o.skeleton.bones.map(boneIndex):null;
     const owner=boneIndex(o);
     meshes.push({base,skin,owner,mat,name:o.name||''});
     bbox.union(base.boundingBox)
   });
   if(!faces||bbox.isEmpty()||!Number.isFinite(bbox.max.y))throw Error('文件里没有可显示的三角网格。');
   return {meshes,bones,bbox,name,warnings,faces,materials,
     dispose(){for(const m of materials){for(const t of Object.values(m))if(t?.isTexture){t.dispose();t.image?.close?.()}m.dispose()}for(const m of meshes)m.base.dispose()}}
}
export const defaults=()=>({turn:0,up:0,scale:1,x:0,y:0,z:0,binding:0,rest:0,weapons:true});
const names=['pelvis','chest','head','thighR','shinR','footR','upperArmR','forearmR','handR','thighL','shinL','footL','upperArmL','forearmL','handL'];
const idx=k=>names.indexOf(k);
function identify(name,pos){
 const n=name.toLowerCase().replace(/mixamorig|bip00[1-9]|bip01|def[-_]|joint|bone/g,'').replace(/[ ._\-:]/g,'');
 if(/twist|helper|target|pole|[ik]k$|damper|finger|thumb|tip|end$|捩|ＩＫ|薬指|小指|人指/.test(n))return -1;
 const s=pos.x>0?'L':'R';
 if(/head|顔|頭部|头部|helmet|^頭$|^头$/.test(n))return 2;
 if(/hips|pelvis|下半身|骨盤|骨盆|^waist|^hip$/.test(n))return 0;
 if(/chest|spine|上半身|胴体|torso|body|胸/.test(n))return 1;
 if(/lowerarm|elbow|ひじ|ひぢ|肘|小臂|前腕|前臂|forearm|underarm/.test(n))return idx('forearm'+s);
 if(/hand|wrist|手首|手腕|手掌/.test(n))return idx('hand'+s);
 if(/upperarm|uparm|腕|上臂|大臂|^([lr]|left|right)?arm([lr]|left|right)?$/.test(n))return idx('upperArm'+s);
 if(/upleg|thigh|upperleg|大腿|足$|腳$/.test(n)&&!n.includes('首'))return idx('thigh'+s);
 if(/foot|ankle|足首|脚踝|脚掌|靴/.test(n))return idx('foot'+s);
 if(/knee|calf|lowerleg|shin|膝|ひざ|小腿|leg/.test(n))return idx('shin'+s);
 return -1
}
function restLayout(rest){
 const arms=rest===2?1.571:rest===1?.765:0;
 const a=Math.cos(arms),b=Math.sin(arms);
 let pts=[V(0,4.2,0),V(0,4.86,0),V(0,6.862,.06)];
 for(const s of [-1,1])pts.push(V(s*.677,4.16,0),V(s*.677,2.321,0),V(s*.677,.507,0),V(s*1.57,6.19,0),V(s*(1.57+b*1.38),6.19-a*1.38,0),V(s*(1.57+b*2.81),6.19-a*2.81,0));
 return pts
}
function guess(p,pts,rest){
   const x=Math.abs(p.x),y=p.y,z=p.z,leg=p.x>0?9:3;
   if(y>6.843&&x<1.07&&z>-.94)return 2;
   if(y>7.04||z< -1.06&&y>2.07||y>3.89&&x>2.779&&rest===0)return 1;
   if(y>2.62&&x>1.176&&z> -1.03){
      const u=pts[leg+3],f=pts[leg+4],w=pts[leg+5];
      const dx=p.x-u.x,dy=p.y-u.y;
      const amount=(dx*(f.x-u.x)+dy*(f.y-u.y))/(u.distanceTo(f)||1);
      if(amount<1.36)return leg+3;
      if(amount<2.687)return leg+4;
      if(amount<3.92||Math.abs(z)>1.02)return leg+5
   }
   if(y>=4.711)return 1;
   if(y>=3.81||y>3.42&&x<.33)return 0;
   if(x>2.1&&y>1)return 1;
   return leg+(y>.73?(y<2.37?1:0):2)
}
// Split welded triangles into connected rigid components. Large connected bodies fall back to
// vertex regions, keeping separate panels and small accessories on their closest link.
function rigidIDs(geo,pts,rest){
 const attr=geo.attributes.position,n=attr.count,idx=geo.index?.array;
 const parent=new Int32Array(n),keys=new Map();
 const get=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i};
 for(let i=0;i<n;i++){
   const x=Math.round(attr.getX(i)*1200),y=Math.round(attr.getY(i)*1200),z=Math.round(attr.getZ(i)*1200);
   const key=(x*65536+y)*65536+z;
   const j=keys.get(key);if(j!==undefined)parent[i]=j;else{parent[i]=i;keys.set(key,i)}
 }
 const count=idx?.length??n;
 for(let j=0;j<count;j+=3){
   const a=get(idx?idx[j]:j),b=get(idx?idx[j+1]:j+1),c=get(idx?idx[j+2]:j+2);
   parent[b]=a;parent[c]=a
 }
 const parts=new Map(),p=V(),out=new Uint16Array(n);
 for(let i=0;i<n;i++){
    const j=get(i);let rec=parts.get(j);
    if(!rec){rec={box:new T.Box3()};parts.set(j,rec)}
    rec.box.expandByPoint(p.fromBufferAttribute(attr,i))
 }
 for(const rec of parts.values()){
    const d=rec.box.getSize(V()),p=rec.box.getCenter(V());
    rec.id=guess(p,pts,rest);
    if(d.y>2.49&&d.x>1.438||d.y>3.16||d.x>3.4){
       rec.id=p.z<-.921&&p.y>2.84?1:-1
    }
 }
 for(let i=0;i<n;i++){const r=parts.get(get(i));out[i]=r.id>=0?r.id:guess(p.fromBufferAttribute(attr,i),pts,rest)}
 return out
}
const down=V(0,-1,0);
export class Avatar{
 constructor(src,options){
   this.src=src;this.options={...defaults(),...options};this.items=[];this.name=this.options.label?.trim()||src.name;
   const o=this.options;
   const rot=new T.Matrix4().makeRotationFromEuler(new T.Euler(o.up*PI/2,o.turn*PI/2,0,'YXZ'));
   const box=src.bbox.clone().applyMatrix4(rot),center=box.getCenter(V()),h=box.max.y-box.min.y;
   if(h<=1e-6||!Number.isFinite(h))throw Error('模型高度异常，请调整轴向。');
   const scale=7.74*o.scale/h;
   const xf=new T.Matrix4().makeTranslation(o.x-center.x*scale,o.y-box.min.y*scale,o.z-center.z*scale)
       .multiply(new T.Matrix4().makeScale(scale,scale,scale)).multiply(rot);
   const points=restLayout(o.rest),bonePos=src.bones.map(b=>b.p.clone().applyMatrix4(xf));
   const namesFound=src.bones.map((b,i)=>identify(b.name,bonePos[i]));
   const exact=new Map();
   for(let i=0;i<src.bones.length;i++){
      const k=namesFound[i];if(k<0||!src.bones[i].bone)continue;
      if(!exact.has(k)||points[k].distanceTo(bonePos[exact.get(k)])>points[k].distanceTo(bonePos[i]))exact.set(k,i)
   }
   const detected=exact.size>=6&&src.meshes.some(q=>q.skin);
   const bonesOn=detected&&o.binding===0;
   this.rigType=o.binding===2?'整机跟随':bonesOn?'源骨骼 · '+exact.size+' 处关节':'自动分区 · 15 处关节';
   if(bonesOn)for(const [j,k] of exact){
      if(j>=3&&Math.abs(bonePos[k].x)<.1)continue;
      if(Math.abs(bonePos[k].y-points[j].y)<(j>1&&j%6<3?4.8:2.21))points[j].copy(bonePos[k])
   }
   const nodeLinks=src.bones.map((b,k)=>{
      let i=k;
      while(i!==-1){
        const j=namesFound[i];if(j!==-1)return j;i=src.bones[i].parent
      }
      return -1
   });
   const bones=points.map((pivot,j)=>{
      const mat=new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z);
      if(j>=3){
         const L=(j-3)%6;
         if(L<2||L===3||L===4||L===5){
            const direction=(L===5?pivot.clone().sub(points[j-1]):points[j+1].clone().sub(pivot));
            if(direction.length()>.01)mat.premultiply(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(direction.normalize(),down)))
         }
      }
      return mat
   });
   this.points=points;this.inverse=bones;
   for(const mesh of src.meshes){
      const g=mesh.base.clone().applyMatrix4(xf),attr=g.attributes,count=attr.position.count;
      const si=new Uint16Array(count*4),sw=new Float32Array(4*count);
      const skinned=bonesOn&&mesh.skin&&attr.skinIndex&&attr.skinWeight;
      const attached=bonesOn?nodeLinks[mesh.owner]:-1;
      const regions=!skinned&&attached<0&&o.binding!==2?rigidIDs(g,points,o.rest):null;
      const v=V();
      for(let i=0;i<count;i++){
         if(o.binding===2){si[i*4]=0;sw[i*4]=1;continue}
         let total=0;
         if(skinned){
            for(let l=0;l<4;l++){
              const k=nodeLinks[mesh.skin[attr.skinIndex.getComponent(i,l)]];
              const weight=attr.skinWeight.getComponent(i,l);
              if(k>=0&&weight>0){si[4*i+l]=k;sw[4*i+l]=weight;total+=weight}
            }
         }
         if(total<.001){
           si[4*i]=attached>=0?attached:regions?regions[i]:guess(v.fromBufferAttribute(attr.position,i),points,o.rest);
           sw[4*i]=1
         }else if(Math.abs(total-1)>.001)for(let j=0;j<4;j++)sw[4*i+j]/=total
      }
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));
      g.userData.shared=true;this.items.push({g,mat:mesh.mat})
   }
   this.items=compactDraws(this.items)
 }
 mount(rig){
   const bones=names.map(name=>rig.parts[name]),points=this.points;
   if(this.options.binding!==2){
      for(let j=1;j<names.length;j++){
          const parentIj=names.indexOf(bones[j].parent.name),v=points[j].clone().sub(points[parentIj]);
          const limb=(j-3)%6;
          if(j>=3&&[1,2,4,5].includes(limb)){
             const d=v.length();if(d>.4&&d<3.04)bones[j].position.set(0,-d,0)
          }else if(v.length()<4.56)bones[j].position.copy(v)
      }
      rig.baseH=clamp(points[0].y,3.53,4.81)
   }
   const skeleton=new T.Skeleton(bones,this.inverse.map(m=>m.clone()));
   rig.extSkel=skeleton;rig.extMeshes=[];
   const copied=new Map(),copy=m=>{
      if(copied.has(m))return copied.get(m);
      const n=m.clone();n.userData.shared=false;n.userData.originalEmissive=m.emissive?.clone();copied.set(m,n);return n
   };
   rig.extMaterials=copied;
   for(const {g,mat} of this.items){
      const m=new T.SkinnedMesh(g,Array.isArray(mat)?mat.map(copy):copy(mat));
      m.bind(skeleton,new T.Matrix4());
      m.frustumCulled=false;m.castShadow=true;m.receiveShadow=true;m.userData.shared=true;
      rig.root.add(m);rig.extMeshes.push(m)
   }
 }
 animate(rig,a,t,dt){
    for(const m of rig.extMaterials.values())if(m.emissive){
       m.emissive.copy(m.userData.originalEmissive);
       const f=a.flash||0;m.emissive.r+=f*1.3;m.emissive.g+=f*.72;m.emissive.b+=f*.39
    }
 }
 unmount(rig){
    rig.extSkel?.dispose();for(const m of rig.extMaterials.values())m.dispose()
 }
 dispose(){for(const item of this.items)item.g.dispose();this.items.length=0}
}
// Local-only storage. Import stays usable if the browser disables file-origin IndexedDB.
let dbPromise;
function db(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
    const op=indexedDB.open('LocalVsHangar-v1',1);
    op.onupgradeneeded=()=>op.result.createObjectStore('assets');
    op.onsuccess=()=>resolve(op.result);op.onerror=()=>reject(op.error);op.onblocked=()=>reject(new Error('本地存档被占用'))
 });
 return dbPromise
}
export async function storeSlot(id,data){
 const d=await db();
 return new Promise((resolve,reject)=>{
    const tx=d.transaction('assets','readwrite'),st=tx.objectStore('assets');
    if(data)st.put(data,id);else st.delete(id);
    tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error)
 })
}
export async function readSlot(id){
 const d=await db();
 return new Promise((resolve,reject)=>{
   const op=d.transaction('assets','readonly').objectStore('assets').get(id);
   op.onsuccess=()=>resolve(op.result);op.onerror=()=>reject(op.error)
 })
}
