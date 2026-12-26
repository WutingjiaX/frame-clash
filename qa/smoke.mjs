import {start} from './base.mjs';
const {page:p,browser,path}=await start(1440,900,process.argv.includes('release')?'release':'test');
const shot=async n=>{await p.screenshot({path:'shots/'+n+'.png',animations:'disabled'})};
const button=async s=>p.locator('button[data-act="'+s+'"]').first().click({timeout:2700});
let errors=[];p.on('pageerror',e=>errors.push(e));let web=[];p.on('request',r=>{if(r.url().startsWith('http'))web.push(r.url())});
try{
 await p.context().setOffline(true);
 p.on('console',m=>{if(m.type()==='error')errors.push(new Error(m.text()))});
 await p.goto(path);await p.waitForSelector('button[data-act="start"]',{timeout:6000});
 await p.evaluate(()=>document.fonts.ready);
 await p.waitForTimeout(926);await shot('menu');
 await button('help');await shot('help');await button('close');
 await button('settings');await shot('settings');await button('toggle:fps');await button('close');
 await button('match:mode');await button('config:blue:2');await button('config:red:2');await shot('teamset');await button('config:mode:3');await button('close');
 await button('slot:2');await p.waitForTimeout(531);await shot('menuslot2');
 await button('model');await shot('import-empty');await p.setInputFiles('#modelFiles','qa/fixtures/compressed.glb');
 await p.waitForSelector('#rigType',{timeout:6000});await button('workSection:asset');await p.locator('#assetName').fill('关节测试');await button('preview');await p.waitForTimeout(370);await shot('cal');await button('saveModel');
 await p.waitForSelector('#ui.lobby main',{timeout:3000});await p.waitForTimeout(350);await shot('user-frame');
 await p.reload();await p.waitForFunction(()=>document.querySelector('h2')?.innerText==='关节测试',null,{timeout:7000});await shot('reloaded');await button('model');await button('detach');
 await button('slot:0');
 await p.waitForTimeout(210);await button('start');await p.waitForTimeout(230);await shot('launch');await p.keyboard.press('Enter');await p.waitForTimeout(841);await shot('duel');
 await p.keyboard.down('j');await p.keyboard.down('Space');await p.keyboard.down('d');await p.waitForTimeout(520);await p.keyboard.press('e');await p.keyboard.press('Shift');await p.waitForTimeout(110);await shot('fly');
 await p.keyboard.up('Space');await p.keyboard.up('d');await p.keyboard.up('j');await p.waitForTimeout(860);
 await p.keyboard.press('x');await p.waitForTimeout(710);await shot('beam');await p.waitForTimeout(1240);await shot('duel2');await p.keyboard.press('Escape');await shot('pause');await button('restart');await p.waitForTimeout(128);await p.keyboard.press('Enter');await p.keyboard.down('k');await p.waitForTimeout(690);await shot('slash');await p.keyboard.up('k');
 await p.keyboard.press('Escape');await button('hangar');await p.waitForTimeout(610);await shot('backhome');
 console.log('web',web,'errors',errors.length);
 if(web.length)throw Error('Unexpected network activity');
 if(errors.length)throw errors[0];
}finally{await browser.close()}
