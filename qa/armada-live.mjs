// Exercise the actual minified package. Read only text drawn to the HUD and
// public DOM, without a debug game object or persistent multiplayer accounts.
import assert from 'node:assert/strict';
import {start} from './base.mjs';
const {browser,page:p,path}=await start(1440,810,'release');
const base=process.argv[2]||path,online=process.argv[3],errors=[];
const tag=base.startsWith('file:')?'offline':'live';
p.on('pageerror',e=>errors.push(e.stack));
p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,300))});
try{
 if(tag==='offline')await p.context().setOffline(true);
 await p.addInitScript(()=>{
    localStorage.setItem('local-arena-v1-options',JSON.stringify({intro:false,music:0,volume:0,quality:1}));
    const draw=CanvasRenderingContext2D.prototype.fillText;
    const seen=window.seen=new Set();
    CanvasRenderingContext2D.prototype.fillText=function(s,...params){
       if(this.canvas.id==='hud')seen.add(String(s));
       return draw.call(this,s,...params)
    }
 });
 const visible=value=>p.waitForFunction(label=>Array.from(seen).some(v=>v.includes(label)),value,{timeout:12000});
 const go=async view=>{
    await p.goto(base+'?view='+view+'&unit=hinu');
    await p.waitForSelector('#loading',{state:'detached'});
    assert.equal(await p.evaluate(()=>typeof window.game),'undefined')
 };
 const shot=key=>p.screenshot({path:'shots/'+tag+'-'+key+'.jpg',quality:95});
 await go('armada');
 await visible('旗舰齐射');
 await p.keyboard.press('t');await visible('旗舰 赤潮');
 await p.keyboard.press('z');await visible('主炮阵列');
 await visible('旗舰无敌');await visible('目标无敌');
 await shot('protected');
 await p.keyboard.press('t');await p.waitForTimeout(220);
 await p.keyboard.press('t');await visible('供能舰');
 await p.keyboard.press('y');await visible('三轮集火');
 await shot('orders');
 await p.keyboard.press('n');await visible('返航     距补给区');
 await p.keyboard.down('w');await p.keyboard.down('Shift');
 await visible('修复部件');await p.keyboard.up('Shift');await p.keyboard.up('w');
 await p.keyboard.down('b');await visible('全部部件修复');await p.keyboard.up('b');
 await shot('supply');
 console.log('PASS',tag,'armada, orders, guns, navigation and repair');
 await go('damage');await visible('头部光学');await p.keyboard.press('z');await visible('左臂护盾');
 await p.keyboard.down('j');
 await visible('左臂护盾损坏');await p.keyboard.up('j');
 await visible('已破坏');
 await shot('wear');
 console.log('PASS',tag,'focused primary fire and loss of shield');
 if(online){
    await p.goto(online+'?view=online');await p.locator('#net-name').waitFor();
    assert.equal(await p.evaluate(()=>typeof window.game),'undefined');
    console.log('PASS multiplayer sign in page')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
