import {start} from './base.mjs';
import {units} from '../src/common.js';
import assert from 'node:assert/strict';
const {page:p,browser,path}=await start(1366,768,'release');
const click=v=>p.locator('button[data-act="'+v+'"]').first().click({timeout:4200});
const web=[],issues=[];
try{
 p.on('request',r=>{if(/^http/.test(r.url()))web.push(r.url())});p.on('pageerror',e=>issues.push(e.message));p.on('console',m=>{if(m.type()==='error')issues.push(m.text())});
 await p.context().setOffline(true);await p.goto(path);await p.waitForSelector('button[data-act="start"]');
 assert.equal(await p.evaluate(()=>!!window.game),false);
 const names=['high-9','high-6','high-10'];
 await p.setInputFiles('#modelFiles',names.map(n=>'qa/fixtures/'+n+'.glb'));
 await click('equipGroup');await p.waitForFunction(()=>!document.querySelector('.group-import')&&document.querySelector('h2')?.innerText==='high-9',null,{timeout:10000});
 await p.waitForFunction(()=>document.querySelector('#toast')?.innerText.includes('已装配'));
 await click('slot:2');await click('match:mode');await click('config:blue:2');await click('config:red:2');await click('config:map:2');await click('close');
 await p.reload();await p.waitForSelector('button[data-act="start"]');await p.keyboard.press('Enter');
 await p.waitForSelector('button[data-act="pause"]',{timeout:10000});
 await p.waitForTimeout(261);await p.keyboard.press('Enter');await p.keyboard.down('j');await p.keyboard.down('Space');
 await p.waitForTimeout(641);await p.keyboard.press('u');await p.keyboard.press('Shift');await p.keyboard.up('Space');await p.keyboard.up('j');await p.screenshot({path:'shots/package-heavy.png'});
 await p.keyboard.press('Escape');await click('hangar');
 // The card caption may be abbreviated. Its accessible name contains the full unit name.
 const read=()=>p.locator('button[data-act^="slot:"] .sel-name').evaluateAll(cards=>
    cards.map(card=>card.closest('button').getAttribute('aria-label').split(' · ').slice(1).join(' · ')));
 assert.deepEqual(await read(),[...names,'海牛高达',...units.slice(4).map(u=>u.name)]);
 await click('model');
 assert.ok((await p.locator('.work-asset small').innerText()).includes('396,000'));
 await click('close');
 console.log('release',await read(),{web,issues});assert.deepEqual(web,[]);assert.deepEqual(issues,[]);
}finally{await browser.close()}
