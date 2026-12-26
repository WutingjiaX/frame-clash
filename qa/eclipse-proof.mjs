import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const folder=resolve(process.env.KEEL_SHOTS||'shots/eclipse');
const rows=tag=>JSON.parse(readFileSync(`${folder}/${tag}-render.json`)).rows;
const before=rows('before'),after=rows('after');
for(const row of after)assert.deepEqual(row.eye,before.find(old=>old.map===row.map).eye);
const maps=[3,0],pairs=maps.map(map=>['before','after'].map(tag=>'data:image/jpeg;base64,'+readFileSync(`${folder}/${tag}-map${map}.jpg`).toString('base64')));
const browser=await chromium.launch();
try{
 const page=await browser.newPage();
 const {jpg,measurements}=await page.evaluate(async pairs=>{
   const sheet=document.createElement('canvas');sheet.width=1920;sheet.height=1216;
   const pen=sheet.getContext('2d',{willReadFrequently:true}),measurements=[];
   pen.fillStyle='#101b24';pen.fillRect(0,0,1920,1216);pen.fillStyle='#f4ddac';pen.font='bold 28px sans-serif';
   pen.fillText('ECLIPSE / 09     |     ORBITAL TRANSFER SPINE + TIDAL DOCK',24,37);pen.font='19px sans-serif';
   pen.fillText('8083   /   KEEL-07   /   previous preview',24,71);pen.fillText('8084   /   ECLIPSE-09   /   2026.12.22-r2',984,71);
   for(const [index,pair] of pairs.entries()){
     const top=81+index*547;
     for(const [col,src] of pair.entries()){
       const image=new Image();image.src=src;await image.decode();if(image.width!==960||image.height!==540)throw Error('unexpected viewport');
       pen.drawImage(image,col*960,top)
     }
     const left=pen.getImageData(0,top+55,960,375).data,right=pen.getImageData(960,top+55,960,375).data;
     let changed=0;
     for(let offset=0;offset<left.length;offset+=4)if(Math.abs(left[offset]-right[offset])+Math.abs(left[offset+1]-right[offset+1])+Math.abs(left[offset+2]-right[offset+2])>45)changed++;
     measurements.push({crop:[0,55,960,375],pixels:960*375,meanRgbDeltaOver15:changed,percent:+(100*changed/(960*375)).toFixed(1)})
   }
   pen.fillStyle='#ddcfba';pen.fillText('In-game FFA camera   /   same seed 1917, quality and viewport   /   SwiftShader WebGL 2   /   960 x 540 per frame',24,1195);
   return {jpg:sheet.toDataURL('image/jpeg',.92).split(',')[1],measurements}
 },pairs);
 const metrics=measurements.map((row,index)=>({map:maps[index],...row}));
 assert.ok(metrics[0].percent>20,'orbital refit barely visible');
 writeFileSync(`${folder}/proof.jpg`,Buffer.from(jpg,'base64'));writeFileSync(`${folder}/pixel-delta.json`,JSON.stringify(metrics,null,2));console.log(metrics)
}finally{await browser.close()}
