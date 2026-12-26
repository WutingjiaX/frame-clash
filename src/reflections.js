import {T} from './common.js';
import {gunzipSync} from 'fflate';
import packed from '../assets/foundry/light.rgbm.gz';

// Each environment uses a probe from its own Blender scene, filtered once by
// roughness. A weak key keeps the cache local to the lifetime of a renderer.
const caches=new WeakMap();
let probes;
export function reflectEnv(renderer,id){
 if(!caches.has(renderer))caches.set(renderer,[]);
 const cache=caches.get(renderer);
 if(!cache[id]){
    probes??=gunzipSync(packed);
    const width=384,height=width/2,length=width*height*4;
    if(probes.length!==6*length)throw Error('Incomplete environment probes');
    const values=new Uint16Array(length);
    for(let i=0;i<length;i+=4){
       const j=length*id+i,k=probes[j+3]*(8/(255*255));
       for(let offset=0;offset<3;offset++)values[i+offset]=T.DataUtils.toHalfFloat(probes[j+offset]*k);
       values[i+3]=0x3c00
    }
    const t=new T.DataTexture(values,width,height,T.RGBAFormat,T.HalfFloatType);
    t.mapping=T.EquirectangularReflectionMapping;t.colorSpace=T.LinearSRGBColorSpace;
    t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;
    const pm=new T.PMREMGenerator(renderer);
    try{cache[id]=pm.fromEquirectangular(t)}finally{pm.dispose();t.dispose()}
 }
 return cache[id].texture
}
