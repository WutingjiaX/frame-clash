import {readFileSync,writeFileSync} from 'node:fs';
import {zipSync} from 'fflate';

const html = readFileSync((process.env.OUT_DIR || 'dist')+'/机动对战 · 离线PvE.html');
const bundle=zipSync({
  'Frame-Clash.html':html,
  'LICENSE.txt':readFileSync('LICENSE'),
  'NOTICE.txt':readFileSync('NOTICE')
},{level:6});
const file=(process.env.OUT_DIR || 'dist')+'/Frame-Clash-offline.zip';
writeFileSync(file,bundle);
console.log('Packaged',file);
