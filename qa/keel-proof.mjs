import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';

const folder=resolve(process.env.KEEL_SHOTS||'shots/keel');
const browser=await chromium.launch();
try{
 const report=tag=>JSON.parse(readFileSync(`${folder}/${tag}-render.json`)).rows;
 const before=report('before'),after=report('after');
 const pairs=[3,0].map(map=>['before','after'].map(tag=>'data:image/jpeg;base64,'+readFileSync(`${folder}/${tag}-map${map}.jpg`).toString('base64')));
 for(const row of after)if(JSON.stringify(row.eye)!==JSON.stringify(before.find(old=>old.map===row.map).eye))throw Error('Camera mismatch');
 const page=await browser.newPage();
 const jpg=await page.evaluate(async pairs=>{
   const sheet=document.createElement('canvas');sheet.width=1920;sheet.height=1216;const pen=sheet.getContext('2d');
   pen.fillStyle='#111b25';pen.fillRect(0,0,1920,1216);pen.fillStyle='#e4d5bb';pen.font='bold 28px sans-serif';
   pen.fillText('KEEL / 07     |     ORBITAL DRYDOCK + TIDAL DOCK',24,37);pen.font='19px sans-serif';
   pen.fillText('8080 baseline',24,71);pen.fillText('2026.12.22-r1  /  identical seed, camera, quality and viewport',985,71);
   for(const [row,images] of pairs.entries())for(const [col,src] of images.entries()){
     const image=new Image();image.src=src;await image.decode();pen.drawImage(image,col*960,81+row*547,960,540)
   }
   pen.fillStyle='#dac8ad';pen.fillText('SwiftShader WebGL 2   /   in-game FFA camera   /   960 x 540 per frame   /   seed 1917',24,1195);
   return sheet.toDataURL('image/jpeg',.91).split(',')[1]
 },pairs);writeFileSync(`${folder}/proof.jpg`,Buffer.from(jpg,'base64'))
}finally{await browser.close()}
