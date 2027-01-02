import {mobileNames} from './bindings.js';
// The visual key and its hit area are the same element. Only the stick tracks movement.
const glyph={
 awaken:'M2 10l5-6h10l5 6-10 11Z M2 10h20m-15-6 5 17 5-17',
 rail:'M3 17 17 3m-9 18 13-13M4 9l5-5m6 16 5-5M7 17 17 7',
 part:'M3 10V3h7m4 0h7v7m0 4v7h-7m-4 0H3v-7M8 12h8m-4-4v8',
 reload:'M20 6v6h-6 M20 12a8 8 0 1 0-2 6',
 vulcan:'M4 19v-8l2-4 2 4v8Zm6 0V7l2-4 2 4v12Zm6 0v-8l2-4 2 4v8Z',
 gatling:'M6 11a5 5 0 1 1 0 10 5 5 0 1 1 0-10ZM18 11a5 5 0 1 1 0 10 5 5 0 1 1 0-10ZM12 2a5 5 0 1 1 0 10 5 5 0 1 1 0-10Z',
 missile:'M4 15 14 5l7-2-2 7L9 20l-5-5ZM3 21l3-3m3-8H3l3-3h6m2 8v6l3-3v-6',
 shieldBeam:'M12 2 4 5v6q1 7 8 11 7-4 8-11V5ZM7 12h10m-5-5v10',
 barrier:'M12 3 2 20h20ZM12 10l-4 7h8Z',
 cut:'M4 20 20 4M6 9l3-3m6 12 3-3M3 13l8 8',
 aux1:'M12 2 21 7v10l-9 5-9-5V7Z M10 10l2-2v9',
 aux2:'M12 2 21 7v10l-9 5-9-5V7Z M9 10q3-5 6-1v2l-6 5h6',
 aux3:'M12 2 21 7v10l-9 5-9-5V7Z M9 8h6l-4 4q7 0 3 4H9',
 board:'M2 15l10-4 10 4-4 6H6ZM6 13V7h12v6M12 7V2',
 home:'M3 12l9-9 9 9M6 10v11h12V10',
 salvo:'M3 16 16 3m-9 17 13-13m-7 15 9-9M2 10l8-8',
 dummy:'M5 19V4l16 5-16 5',
 lock:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 block:'M12 2 3.5 5v6q1 7 8.5 11 7.5-4 8.5-11V5Z M12 6v11',
 up:'m4 13 8-8 8 8m-16 6 8-8 8 8',down:'m4 5 8 8 8-8m-16 6 8 8 8-8',
 melee:'m5 16 11-12 6-2-2 6L8 19m-5-5 7 7m-4-3-4 4',
 dash:'m3 4 8 8-8 8m10-16 8 8-8 8',
 fire:'M12 2v5m0 10v5M2 12h5m10 0h5 M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M11 12h2',
 sub:'M12 2 8 8l4 9 4-9Z M2 7l2 10 4 3-2-9Zm20 0-2 10-4 3 2-9Z',
 ex:'M14 2 4 14h7l-1 8 10-13h-7Z',
 ult:'M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z'
};
export function buildPad(input,layer){
 const {slots,left,size}=input.bindings.mobile;
 layer.classList.toggle('mirror',left);
 layer.style.setProperty('--ks',size/100);
 const render=i=>{
   const k=slots[i],t=mobileNames[k],wide=i===9?'touch-wide':'';
   if(!k)return `<i class="${wide}" aria-hidden="true"></i>`;
   return `<button type="button" class="touch-${k} ${wide}" data-touch="${k}" aria-label="${t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${glyph[k]}"/></svg><span>${t}</span><small></small></button>`
 };
 const row=indices=>indices.some(i=>slots[i])?indices.map(render).join(''):'';
 layer.innerHTML='<div class="touch-left">'+row([10,11])+row([0,1])+'<div class="stick-zone"><i></i></div></div><div class="touch-right">'+row([12,13,14])+row([2,3,4])+row([5,6,7])+row([8,9])+'</div>';
 const buttons={};
 for(const b of layer.querySelectorAll('button')){
   const key=b.dataset.touch;
   buttons[key]={b,label:b.querySelector('span'),value:b.querySelector('small')};
   b.onpointerdown=e=>{
     if(input.app.ui.modal)return;
     input.usingPad=false;e.preventDefault();b.setPointerCapture(e.pointerId);input.touchBindings.set(e.pointerId,b);
     input.touchHold[key]=1;input.pulse[key==='lock'&&input.app.sim?.training?'dummy':key]=1;b.classList.add('pressed')
   };
   b.onlostpointercapture=e=>input.releaseTouch(e.pointerId)
 }
 const stick=layer.querySelector('.stick-zone'),knob=stick.querySelector('i');
 let finger=null;
 const move=e=>{
   if(finger!==e.pointerId)return;
   const b=stick.getBoundingClientRect();
   const x=(e.clientX-b.x-b.width/2)/(b.width*.34),z=(b.y+b.height/2-e.clientY)/(b.height*.34);
   const d=Math.max(1,Math.hypot(x,z));
   input.ax=x/d;input.az=z/d;
   knob.style.transform='translate('+input.ax*78+'%,'+(-input.az*78)+'%)'
 };
 const reset=()=>{input.ax=input.az=0;finger=null;knob.style.transform=''};
 stick.onpointerdown=e=>{
   if(input.app.ui.modal)return;
   input.usingPad=false;e.preventDefault();if(finger!==null)return;
   stick.setPointerCapture(e.pointerId);finger=e.pointerId;move(e)
 };
 stick.onpointermove=move;
 stick.onpointercancel=stick.onpointerup=stick.onlostpointercapture=e=>{if(e.pointerId===finger)reset()};
 // Read safe-area offsets once on mount or resize, never in the render loop.
 const geometry={};
 const measure=()=>{
   const r=layer.getBoundingClientRect();
   Object.assign(geometry,{left:r.left,right:innerWidth-r.right,top:r.top,bottom:innerHeight-Math.min(layer.firstElementChild.getBoundingClientRect().top,layer.lastElementChild.getBoundingClientRect().top)})
 };
 measure();
 return {buttons,reset,measure,geometry}
}
const time=v=>v>0?v.toFixed(1)+'s':'';
function status(item,name,t='',ready=false){
 if(!item)return;
 const {b,label,value}=item;
 if(name!==label.textContent)label.textContent=name;
 if(t!==value.textContent){value.textContent=t;b.classList.toggle('has-value',!!t)}
 b.classList.toggle('ready',!!ready)
}
export function updatePad(pad,a,training,tech=false){
 const keys=pad.buttons,guard=a.nodes&&a.guard;
 for(let i=0;i<3;i++){
   const key=keys['aux'+(i+1)];
   if(!key)continue;
   const cell=a.rack?.cells[i];
   status(key,'装备'+(i+1),cell?time(cell.cd):'空',!!cell&&!cell.cd)
 }
 status(keys.awaken,'觉醒',a.awake?'发动':Math.floor(a.resolve)+'%',a.awake||a.resolve>=100);
 status(keys.rail,a.st.zeta?(a.wr?'还原':'变形'):a.st.sf?'电磁炮':a.st.unicorn?'火箭筒':a.st.sword?'连结':a.st.dragon?'专武':'特殊');
 status(keys.cut,'分子剑',a.st.pt30?Math.floor(a.cutGauge)+'%':'',a.cutGauge>=100);
 if(a.st.zeta){
   status(keys.shieldBeam,'扰乱',time(a.confuse));
   status(keys.missile,'钢索',time(a.wire));
 }
 status(keys.gatling,a.st.zeta?'突刺':a.st.sword?'短刀':a.st.dragon?'冰牙弹':'机枪',time(a.gatling));
 status(keys.lock,training?'换靶':'切换');
 const swing=a.act?.kind==='slash',link=a.comboWait&&a.chain;
 status(keys.melee,a.desk?'键盘':'格斗',swing?(a.act.step+1)+'/'+a.st.melee.length:link?'接 '+(a.chain+1):'',swing||link);
 if(a.desk){
   status(keys.fire,'创业',a.reload?'装填':a.mag+' / '+a.st.mag);
   status(keys.ult,'拍板',Math.floor(a.gauge)+'%',a.gauge>=100);
   status(keys.sub,'兼容',time(a.sub));status(keys.ex,'求真',time(a.ex));
 }
 const escape=a.escapeWindow&&!a.escapeCD&&!a.dash&&!a.act;
 status(keys.dash,tech?'受身':escape?'脱身':!a.sprint?'松开':'冲刺',tech||escape?'':a.sprinting||a.sprint<1?Math.ceil(a.sprint*100)+'%':time(a.dashCD),tech||escape||a.sprinting);
 if(a.desk)return;
 status(keys.fire,guard?'盾炮':'射击',guard?time(a.guardBeam):a.reload?'装填':a.mag+' / '+a.st.mag);
 const gauge=a.st.pt30&&a.guard?a.cutGauge:a.gauge;
 status(keys.ult,a.st.pt30?(a.guard?'分子剑':'黑洞炮'):'必杀',a.overdrive?time(a.overdrive):Math.floor(gauge)+'%',gauge>=100);
 status(keys.ex,guard?'导弹':'特殊',time(guard?a.silo:a.ex));
 status(keys.sub,a.nodes?(a.field?'收盾':guard?'屏障':'浮游炮'):'副武器',a.nodes?(a.field?time(a.field):Math.floor(a.bank)+'%'):time(a.sub));
}
