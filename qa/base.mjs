import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
export async function start(w=1440,h=900,mode='test',args=[]){
 fs.mkdirSync('shots',{recursive:true});
 const options={headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist',...(process.platform==='darwin'?['--use-angle=metal']:[]),...args]};
 if(process.env.CHROMIUM_BIN)options.executablePath=process.env.CHROMIUM_BIN;
 const browser=await chromium.launch(options);
 const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1});
 page.on('console',m=>{if(!/ReadPixels/.test(m.text()))console.log('Console',m.type(),m.text().slice(0,2000))});
 page.on('pageerror',err=>console.error('PAGE ERR',err.stack));
 const path=pathToFileURL(resolve(mode==='test'?'test.html':process.env.OFFLINE_HTML||(process.env.OUT_DIR||'dist')+'/机动对战 · 离线PvE.html')).href;
 return {browser,page,path}
}
