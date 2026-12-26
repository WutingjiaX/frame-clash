import assert from 'node:assert/strict';
import {start} from './base.mjs';
import {units} from '../src/common.js';
import {mkdirSync} from 'node:fs';
const {page:p,path,browser}=await start(1366,768),errors=[];
mkdirSync('shots/armory',{recursive:true});
const shot=name=>p.screenshot({path:'shots/armory/'+name+'.jpg',quality:93});
p.on('pageerror',e=>errors.push(e.message));
try{
 await p.addInitScript(()=>localStorage.setItem('local-arena-v1-options',JSON.stringify({quality:1,intro:false,volume:0,music:0,fps:true})));
 await p.goto(path+'?unit=hinu');
 await p.waitForFunction(()=>window.game&&!game.restoring);
 await p.evaluate(async()=>{cancelAnimationFrame(game.raf);game.stepping=true;await document.fonts.ready});
 for(const [width,height] of [[1024,640],[1280,720],[1920,1080]]){
    await p.setViewportSize({width,height});
    for(const slot of [3,units.findIndex(u=>u.sf)]){
       await p.click('[data-act="slot:'+slot+'"]');
       const layout=await p.evaluate(()=>{
         const rect=s=>document.querySelector(s).getBoundingClientRect();
         const bottom=rect('.models').bottom;
         return {bottom,over:[...document.querySelectorAll('.move-list .move')].filter(el=>el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+2).map(el=>el.innerText)}
       });
       assert.deepEqual(layout.over,[]);assert.ok(layout.bottom<height*.88,JSON.stringify({width,height,layout}));
       if(width===1280)await shot('lobby-'+slot);
    }
 }
 await p.setViewportSize({width:1440,height:900});
 await p.evaluate(()=>{game.loadout.code=()=>'ABH';game.s.fps=true;game.hud.resize()});
 for(const [slot,u] of units.entries()){
    const rows=await p.evaluate(slot=>{
       const g=game;
       Object.assign(g.cfg,{slot,mode:3,map:2,enemy:slot===1?0:1});
       g.start();g.sim.cd=0;g.updateSim(.016);
       const a=g.sim.player,h=g.hud,deck=g.cockpit;
       const read=(c,draw)=>{
          const out=[],fill=c.fillText;
          c.fillText=function(t,x,y,...rest){out.push([String(t),x,y]);return fill.call(this,t,x,y,...rest)};
          try{draw()}finally{c.fillText=fill}
          return out
       };
       if(!deck.hull)deck.build(g.optics);const list=h.weaponRows(a);
       const hud=read(h.ctx,()=>h.draw(g.sim,g.camera,.016));
       const panel=read(deck.instruments.c,()=>deck.instruments.weapons(g,a));
       const base=read(deck.avionics.c,()=>deck.avionics.ordnance(h,a));
       for(const [key,name] of list){
          const title=a.st.sf?name.split(' ').at(-1):name;
          for(const [texts,min,max] of [[hud,190,h.h-41],[panel,251,433],[base,0,120]]){
             for(const label of [key,title]){
                if(!texts.some(([t,x,y])=>(t===label||t===name&&label===title)&&y>=min&&y<=max))
                   throw Error([slot,label,min,max,JSON.stringify(texts)])
             }
          }
       }
       for(const name of ['牵引飞锚','萤火蜂巢','排斥环','7','8','9'])if(!hud.some(([t])=>t===name))throw Error(name);
       return list
    },slot);
    const expected=[...u.moves,...(slot===3?['星环屏障','头部火神炮','右臂机枪','盾内光束炮','盾载四联导弹']:u.sf?['头部机关炮']:[])];
    assert.deepEqual(new Set(rows.map(r=>r[1].replace(/  v\d+$/,''))),new Set(expected));
    console.log(slot,u.name,rows.map(r=>r[0]).join(' '));
    if(slot===3||u.sf||u.pt30){
       await p.evaluate(()=>{game.s.fps=false;game.hud.draw(game.sim,game.camera,.016);game.s.fps=true});
       await shot('combat-'+slot)
    }
    if(slot===3||u.sf){
       for(const k of ['g','m']){
          await p.keyboard.down(k);
          assert.equal(await p.evaluate(()=>game.input.read().vulcan),true);
          await p.keyboard.up(k);
          assert.equal(await p.evaluate(()=>game.input.read().vulcan),false)
       }
    }
    if(slot===3){
       const states=await p.evaluate(()=>{
          const g=game,a=g.sim.player;
          g.lastCmd={block:true,fire:true};a.silo=3;a.guardBeam=.7;
          const live=g.hud.weaponRows(a);
          a.wear[1]=1000;
          return [live,g.hud.weaponRows(a)]
       });
       for(const r of states)assert.deepEqual(r.map(t=>t[1]),rows.map(t=>t[1]));
       assert.deepEqual(states[0].slice(-2).map(r=>r[2]),['0.7s','3.0s']);
       assert.deepEqual(states[1].slice(-2).map(r=>r[2]),['损坏','损坏'])
    }
 }
 assert.deepEqual(errors,[]);console.log('PASS combat HUD, panoramic instruments, console, three sockets, weapon aliases and damage')
}finally{await browser.close()}
