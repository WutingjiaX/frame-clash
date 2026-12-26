import {createServer} from 'node:http';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {isMainThread} from 'node:worker_threads';
import {Pilots} from './pilots.mjs';
import {Accounts} from './accounts.mjs';
import {Rooms,requireState} from './matches.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
async function bodyOf(req,limit=4096){
 requireState(req.headers['content-type']?.split(';')[0]==='application/json',415,'需要 JSON 请求');
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;requireState(size<=limit,413,'请求过大');chunks.push(chunk)}
 let data;try{data=JSON.parse(Buffer.concat(chunks).toString())}catch{}
 requireState(data&&typeof data==='object'&&!Array.isArray(data),400,'无效的 JSON 请求');return data;
}
export function createArena({dataDir=process.env.DATA_DIR||join(root,'data'),htmlFile=join(root,'dist','机动对战 · 离线PvE.html'),secure=process.env.COOKIE_SECURE==='1',origin=process.env.PUBLIC_ORIGIN,staticOrigin=process.env.STATIC_ORIGIN,clock=Date.now}={}){
 const html=readFileSync(htmlFile);mkdirSync(dataDir,{recursive:true,mode:0o700});
 const accounts=new Accounts(join(dataDir,'accounts.sqlite')),pilots=new Pilots(accounts.db,clock),rooms=new Rooms(clock,pilots);
 const lobby=name=>name?{...rooms.lobby(name),profile:pilots.profile(name)}:{name:null};
 const sessionName=process.env.KEEL_PREVIEW==='2'?'arena_eclipse09_sid':process.env.KEEL_PREVIEW==='1'?'arena_keel07_sid':'arena_sid';
 const proofPath=join(root,'dist','proof.jpg');
 const proof=sessionName!=='arena_sid'&&existsSync(proofPath)?readFileSync(proofPath):null;
 const tokenPattern=new RegExp(`(?:^|;\\s*)${sessionName}=([a-f0-9]{64})(?:;|$)`);
 const cookie=(token,life)=>`${sessionName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${life}${secure?'; Secure':''}`;
 const server=createServer(async(req,res)=>{
  const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))};
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
  try{
   const path=req.url.split('?')[0];
   if(proof&&path==='/proof.jpg'&&(req.method==='GET'||req.method==='HEAD')){
    res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':proof.length});return res.end(req.method==='HEAD'?undefined:proof)
   }
   if((req.method==='GET'||req.method==='HEAD')&&['/','/index.html','/arsenal/'].includes(path)){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(req.method==='HEAD'?undefined:html);
   }
   if(req.method==='GET'&&path==='/healthz')return json(200,{ok:true,busy:rooms.rooms.size>0});
   requireState(path.startsWith('/api/'),404,'不存在的地址');
   // A separate static hangar shares only the account / career endpoints.
   const peer=staticOrigin;
   const paired=peer&&req.headers.origin===peer&&/^\/api\/(login|register|logout|pilot(\/(save|launch|settle))?)$/.test(path);
   const ownOrigin=origin||`http${secure?'s':''}://${req.headers.host}`;
   requireState(!req.headers.origin||req.headers.origin===ownOrigin||paired,403,'来源不匹配');
   if(paired){
    res.setHeader('Access-Control-Allow-Origin',peer);
    res.setHeader('Access-Control-Allow-Credentials','true');
    res.setHeader('Vary','Origin');
    if(req.method==='OPTIONS'){
     res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'});
     return res.end()
    }
   }
   const token=(req.headers.cookie||'').match(tokenPattern)?.[1];
   const name=accounts.user(token);
   if(req.method==='GET'&&path==='/api/lobby')return json(200,lobby(name));
   if(req.method==='GET'&&path==='/api/pilot')return json(200,name?{name,profile:pilots.profile(name)}:{name:null});
   requireState(req.method==='POST',405,'请求方法不支持');
   if(path==='/api/pilot/settle')requireState(name,401,'请先登录');
   const body=await bodyOf(req,path==='/api/pilot/settle'?10*1024*1024:4096);
   if(path==='/api/login'||path==='/api/register'){
    requireState(!name,409,'请先退出当前账号');
    const account=await accounts.auth(path.slice(5),body,req.socket.remoteAddress);
    res.setHeader('Set-Cookie',cookie(account.token,604800));return json(200,paired?{name:account.name,profile:pilots.profile(account.name)}:lobby(account.name));
   }
   requireState(name,401,'请先登录');
   if(path.startsWith('/api/pilot/')||body.account!=null)requireState(body.account===name,409,'账号已切换，请刷新档案');
   if(path==='/api/pilot/save')return json(200,{name,profile:pilots.save(name,body)});
   if(path==='/api/pilot/launch')return json(200,pilots.launch(name,body));
   if(path==='/api/pilot/settle')return json(200,await pilots.settle(name,body));
   if(path==='/api/logout'){
    const room=rooms.byUser.get(name);if(room)rooms.change(name,'leave',{code:room.code});
    accounts.revoke(token);res.setHeader('Set-Cookie',cookie('',0));return json(200,{name:null});
   }
   if(path==='/api/sync')return json(200,rooms.sync(name,body));
   const action=path.match(/^\/api\/room\/(create|join|start|ready|leave)$/)?.[1];
   requireState(action,404,'未知操作');
   const next=rooms.change(name,action,body);
   return json(200,{...next,profile:pilots.profile(name)});
  }catch(error){if(!error.status)console.error(error);if(!res.destroyed&&!res.headersSent)json(error.status||500,{error:error.status?error.message:'服务暂时不可用'})}
 });
 let last=performance.now(),acc=0;
 const tick=setInterval(()=>{
  const now=performance.now();acc+=Math.min(150,now-last);last=now;
  while(acc>=1000/120){rooms.step();acc-=1000/120}
 },1000/60);
 let ticks=0;
 const sweep=setInterval(()=>{rooms.sweep();accounts.clean();if(++ticks%600===0)pilots.clean()},1000);
 server.on('close',()=>{clearInterval(tick);clearInterval(sweep);pilots.close();accounts.db.close()});
 return server;
}
if(isMainThread&&process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const server=createArena(),host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||8081);
 server.listen(port,host,()=>console.log(`Frame Clash http://${host}:${server.address().port}`));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close());
}
