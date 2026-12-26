import assert from 'node:assert/strict';
import {start} from './base.mjs';
import {SI} from '../src/common.js';
import {operations} from '../src/campaigns.js';
import {Rooms} from '../server/matches.mjs';

// Use a real second-seat sync packet, without a live lobby or saved profiles.
function networkBurst(){
 const rooms=new Rooms(()=>1000);
 const {code}=rooms.change('alpha','create',{unit:0,map:0,capacity:2}).room;
 rooms.change('beta','join',{code,unit:SI});
 for(const name of ['alpha','beta'])rooms.change(name,'ready',{code,ready:true});
 const {room}=rooms.change('alpha','start',{code});
 const s=rooms.rooms.get(code).sim,a=s.actors[1];
 s.cd=0;s.cover.forEach(c=>c.alive=false);
 a.p.copy(s.actors[0].p);a.p.z+=22;a.resolve=a.gauge=100;
 rooms.sync('beta',{code,input:{awaken:true,ult:true},after:0});
 rooms.step();
 return {room,packet:rooms.sync('beta',{code,after:0})}
}

const {page:p,browser,path}=await start(1366,768);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:0,intro:false,volume:0,music:0})));
 await p.goto(path);
 await p.waitForFunction(()=>window.game&&!game.restoring&&game.portraits.shinn.naturalWidth);
 await p.evaluate(({slot,mission})=>{
    const g=game,ctx=g.hud.ctx,draw=ctx.drawImage;
    g.stepping=true;cancelAnimationFrame(g.raf);
    const atlas=[...g.portraits.films].find(([f])=>f.label==='SHINN ASUKA')[1];
    window.seen=[];
    // Check the images drawn on the visible HUD, not just the skill banner.
    ctx.drawImage=function(img,...args){
       if(!this.canvas.hidden&&(img===atlas||img===g.portraits.shinn)){
          const mark=img===atlas?'film':'pilot';
          if(seen.at(-1)!==mark)seen.push(mark)
       }
       return draw.call(this,img,...args)
    };
    window.frames=(n,cmd={})=>{
       g.input.read=()=>{const c=cmd;cmd={};return c};
       for(let i=0;i<n;i++){g.t+=.05;g.updateSim(.05)}
       return seen.slice()
    };
    window.launch=(mode=3,cabin=false)=>{
       if(g.sim)g.home();
       g.cockpitOverride=cabin;
       Object.assign(g.cfg,{slot,mode:mode==='mission'?0:mode,map:0,enemy:1,ally:2,other:0,blue:2,red:2});
       if(mode==='mission')g.start(null,null,false,false,null,null,{slot,diff:1,mission});
       else g.start();
       const s=g.sim,a=s.player;
       s.cd=0;
       frames(2);
       if(a.target){a.p.copy(a.target.p);a.p.z-=22}
       a.gauge=a.resolve=100;seen.length=0
    }
 },{slot:SI,mission:operations[1]});
 const both=['film','pilot'];
 for(const [mode,cabin] of [[3,false],[3,true],[0,false],[1,false],[6,false],[7,false],['mission',false]]){
    const r=await p.evaluate(([mode,cabin])=>{
       launch(mode,cabin);
       const images=frames(19,{awaken:true,ult:true});
       return {images,cabin:game.cockpit.active,awake:game.sim.player.awake>0}
    },[mode,cabin]);
    assert.deepEqual(r,{images:both,cabin,awake:true},'mode '+mode+' cockpit '+cabin+' '+JSON.stringify(r));
    console.log('PASS simultaneous awakening and finisher',mode,cabin)
 }
 const states=await p.evaluate(()=>{
    launch();
    const g=game,p=g.portraits,img=p.shinn;
    p.shinn=new Image();Object.defineProperty(p.shinn,'complete',{value:false});
    const waiting=frames(7,{ult:true}),elapsed=p.shot?.time;
    p.shinn=img;
    const loaded=frames(4);
    launch();
    const awake=frames(4,{awaken:true});
    const rapid=frames(18,{ult:true});
    launch();g.s.cutin=false;
    const off=frames(2,{awaken:true,ult:true});g.s.cutin=true;
    return {waiting,elapsed,loaded,awake,rapid,off,cleared:frames(2)}
 });
 assert.deepEqual(states,{waiting:[],elapsed:0,loaded:['pilot'],awake:['film'],rapid:both,off:[],cleared:[]});
 const demo=await p.evaluate(()=>{
    const g=game;g.home();g.command('nuDemo','start');
    const d=g.demo;
    const i=d.takes.findIndex(t=>t.key==='O'&&t.variant==='觉醒');
    if(i<0)throw Error('Missing awakened finisher demo');
    d.select(i);
    seen.length=0;d.rate=1;
    while(d.tick<238)d.frame(.05);
    d.select(0);
    return {images:seen.slice(),cleared:!g.portraits.shot}
 });
 assert.deepEqual(demo,{images:both,cleared:true});
 // Four identical kits must still produce distinct broadcasts. Feed the
 // display the same 12 s awakening clock at 4x without introducing AI events.
 const seats=await p.evaluate(slot=>{
    const g=game;g.home();
    g.start(null,{...g.cfg,watch:'ffa',slot,enemy:slot,ally:slot,other:slot,map:0});
    const s=g.sim,log=new Set(),text=g.hud.text.bind(g.hud);
    g.rate=4;
    for(const a of s.actors){
       a.awake=12;
       g.battleEvent({a,type:'awaken',pos:a.p.clone()});
       g.battleEvent({a,type:'ult',pos:a.p.clone(),name:a.st.moves[4]})
    }
    let badge;
    g.hud.text=(v,...args)=>{
       if(s.actors.some(a=>a.badge===v))badge=v;
       if(v==='SEED · 赤影'||v===s.player.st.moves[4])log.add(badge+' '+v);
       return text(v,...args)
    };
    try{
       for(let n=0;n<70;n++){
          for(const a of s.actors)a.awake=Math.max(0,12-n*.2);
          g.hud.clear();g.portraits.draw(g.hud,.05)
       }
       return [...log]
    }finally{g.hud.text=text}
 },SI);
 assert.equal(seats.length,8,JSON.stringify(seats));
 const online=await p.evaluate(async({room,packet})=>{
    const g=game;g.home();seen.length=0;
    const original=window.fetch;
    window.fetch=async()=>Response.json(packet);
    try{
       g.online.room=room;g.online.data={name:'beta'};
       await g.online.poll();
       return {key:g.sim.player.key,images:frames(20)}
    }finally{window.fetch=original;g.online.stop()}
 },networkBurst());
 assert.deepEqual(online,{key:2,images:both});
 assert.deepEqual(errors,[]);
 console.log('PASS delayed portrait, follow-up, disabled, demo, second-seat online')
}finally{await browser.close()}
