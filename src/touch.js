// The visual key and its hit area are the same element. Only the stick tracks movement.
const glyph={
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
const keys=[['lock','切换'],['block','格挡'],['sub','副武器'],['ex','特殊'],['ult','必杀'],['up','飞行'],['dash','冲刺'],['melee','格斗'],['down','下降'],['fire','射击']];
const render=([k,t])=>`<button type="button" class="touch-${k}" data-touch="${k}" aria-label="${t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${glyph[k]}"/></svg><span>${t}</span><small></small></button>`;
export function buildPad(input,layer){
 layer.innerHTML='<div class="touch-left">'+keys.slice(0,2).map(render).join('')+'<div class="stick-zone"><i></i></div></div><div class="touch-right">'+keys.slice(2).map(render).join('')+'</div>';
 const buttons={};
 for(const b of layer.querySelectorAll('button')){
   const key=b.dataset.touch;
   buttons[key]={b,label:b.querySelector('span'),value:b.querySelector('small')};
   b.onpointerdown=e=>{
     e.preventDefault();b.setPointerCapture(e.pointerId);input.touchBindings.set(e.pointerId,b);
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
   e.preventDefault();if(finger!==null)return;
   stick.setPointerCapture(e.pointerId);finger=e.pointerId;move(e)
 };
 stick.onpointermove=move;
 stick.onpointercancel=stick.onpointerup=stick.onlostpointercapture=e=>{if(e.pointerId===finger)reset()};
 // Read safe-area offsets once on mount or resize, never in the render loop.
 const geometry={};
 const measure=()=>{
   const r=layer.getBoundingClientRect();
   Object.assign(geometry,{left:r.left,right:innerWidth-r.right,top:r.top,bottom:innerHeight-layer.lastElementChild.getBoundingClientRect().top})
 };
 measure();
 return {buttons,reset,measure,geometry}
}
const time=v=>v>0?v.toFixed(1)+'s':'';
function status({b,label,value},name,t='',ready=false){
 if(name!==label.textContent)label.textContent=name;
 if(t!==value.textContent){value.textContent=t;b.classList.toggle('has-value',!!t)}
 b.classList.toggle('ready',!!ready)
}
export function updatePad(pad,a,training,tech=false){
 const keys=pad.buttons,guard=a.nodes&&a.guard;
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
