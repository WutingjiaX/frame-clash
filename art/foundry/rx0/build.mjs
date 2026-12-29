import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
const here=new URL('./',import.meta.url);
const result=await build({
 entryPoints:[new URL('viewer.js',here).pathname],bundle:true,write:false,minify:true,
 target:'es2022',loader:{'.gz':'binary'}
});
const page=readFileSync(new URL('index.html',here),'utf8');
writeFileSync(process.argv[2]||'RX-0.html',page.replace('/*viewer*/',()=>result.outputFiles[0].text.replaceAll('</script','<\\/script')));
