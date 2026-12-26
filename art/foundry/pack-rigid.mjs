// Package the dense PT scene exported by Blender. The native GLB is retained
// in out/. Only the copy embedded in the single-file client uses meshopt.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {MeshoptEncoder as encoder,MeshoptDecoder as decoder} from 'meshoptimizer';

const [source,dest]=process.argv.slice(2);
const input=readFileSync(source);
const size=input.readUInt32LE(12);
const doc=JSON.parse(input.subarray(20,20+size));
const bin=input.subarray(28+size);
const ext='EXT_meshopt_compression';
const semantic=new Map();
for(const mesh of doc.meshes)for(const p of mesh.primitives){
  for(const [key,index] of Object.entries({...p.attributes,indices:p.indices}))semantic.set(index,key)
}
assert.equal(doc.buffers.length,1);
assert.equal(new Set(doc.accessors.map(a=>a.bufferView)).size,doc.accessors.length);
const chunks=[];
let bytes=0,fallback=0;
function add(data){
   const offset=bytes,padding=(-data.byteLength)&3;
   chunks.push(data,Buffer.alloc(padding));
   bytes+=data.byteLength+padding;
   return offset
}
await Promise.all([encoder.ready,decoder.ready]);
for(const [id,a] of doc.accessors.entries()){
   const v=doc.bufferViews[a.bufferView],start=v.byteOffset||0;
   const src=bin.subarray(start,start+v.byteLength);
   const key=semantic.get(id),n=a.count;
   if(!key){v.byteOffset=add(src);continue} // animation samplers
   assert.ok(!a.byteOffset&&!v.byteStride&&!a.sparse);
   let data=src,stride=src.length/n,filter='NONE';
   const mode=key==='indices'?'INDICES':'ATTRIBUTES';
   if(key==='NORMAL'){
      assert.equal(a.componentType,5126);assert.equal(stride,12);
      const normals=new Float32Array(src.buffer,src.byteOffset,n*3);
      const q=new Float32Array(n*4);
      for(let i=0;i<n;i++)q.set(normals.subarray(3*i,3*i+3),4*i);
      // Octahedral normals preserve the sharp/smooth split of each corner.
      stride=8;filter='OCTAHEDRAL';
      data=encoder.encodeFilterOct(q,n,stride,13);
      Object.assign(a,{componentType:5122,normalized:true});v.byteStride=stride
   }else if(key==='COLOR_0'&&a.componentType===5123&&a.normalized){
      // Recess originates from a Blender BYTE_COLOR layer.
      const colors=new Uint16Array(src.buffer,src.byteOffset,n*4);
      data=Uint8Array.from(colors,x=>Math.round(x/257));
      stride=4;a.componentType=5121
   }
   const packed=encoder.encodeGltfBuffer(data,n,stride,mode);
   const fields={buffer:0,byteOffset:add(packed),byteLength:packed.length,byteStride:stride,count:n,mode,filter};
   Object.assign(v,{buffer:1,byteOffset:fallback,byteLength:n*stride,extensions:{[ext]:fields}});
   fallback+=(v.byteLength+3)&~3;
   const trial=new Uint8Array(n*stride);
   decoder.decodeGltfBuffer(trial,n,stride,packed,mode,filter);
   if(key==='NORMAL'){
      const original=new Float32Array(src.buffer,src.byteOffset,n*3),decoded=new Int16Array(trial.buffer);
      for(let i=0;i<n;i++)for(let j=0;j<3;j++)
         assert.ok(Math.abs(decoded[4*i+j]/32767-original[3*i+j])<.001,'normal precision')
   }else assert.ok(Buffer.from(trial).equals(data),'geometry changed: '+key)
}
for(const k of ['extensionsUsed','extensionsRequired'])
  doc[k]=[...new Set([...(doc[k]||[]),ext,'KHR_mesh_quantization'])];
doc.buffers=[{byteLength:bytes},{byteLength:fallback,extensions:{[ext]:{fallback:true}}}];
const json=Buffer.from(JSON.stringify(doc)),n=(json.length+3)&~3;
const head=Buffer.alloc(20+n+8,32);
head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(head.length+bytes,8);
head.writeUInt32LE(n,12);head.write('JSON',16);json.copy(head,20);
head.writeUInt32LE(bytes,20+n);head.write('BIN\0',24+n);
const output=gzipSync(Buffer.concat([head,...chunks]),{level:9});
// gzip OS=unknown keeps the artifact byte-identical on macOS and Linux.
output[9]=255;
writeFileSync(dest,output);
console.log('FOUNDRY meshopt',semantic.size,'streams',output.length,'bytes')
