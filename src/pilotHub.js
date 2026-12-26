import {api} from './online.js';
import {FlightTape,launchData} from './flightTape.js';
import {fresh,credit,validBuild,rank,total,earnsXP,maxSkill} from './career.js';
import {authPage,panel,badge,report} from './pilotView.js';

const guestKey='local-arena-v1-guest-pilot',queueKey='local-arena-v1-flight-';
const guest=()=>{
 try{
   const p=JSON.parse(localStorage.getItem(guestKey));
   if(p&&[p.xp,p.battles,p.wins,p.revision].every(n=>Number.isSafeInteger(n)&&n>=0)&&
      validBuild(p.points,p.xp)&&Array.isArray(p.history)&&p.history.length<=6&&
      p.history.every(row=>row&&Number.isSafeInteger(row.xp)&&Number.isSafeInteger(row.at)))return p
 }catch{}
 return fresh()
};
const get=id=>document.getElementById(id);
const retryable=e=>!e.status||e.status>=500||[425,429].includes(e.status);
export class PilotHub{
 constructor(app){
    this.app=app;this.name=null;this.profile=guest();this.epoch=0;this.sending=new Set();
    this.network=/^https?:$/.test(location.protocol);
    document.addEventListener('click',e=>{
       const el=e.target.closest('[data-pt]');if(!el||el.disabled)return;
       this.app.audio.ui('pilot');
       this.action(...el.dataset.pt.split(':'))
    });
    document.addEventListener('submit',e=>{
       if(e.target.id!=='pt-auth')return;
       e.preventDefault();this.auth(e.target)
    });
    window.addEventListener('online',()=>this.retrySaved());
    window.addEventListener('focus',()=>{
       if(app.screen==='home'&&!app.ui.modal&&!this.saving&&!app.restoring)this.restore()
    })
 }
 get level(){return rank(this.profile.xp).level}
 get dirty(){return this.draft.some((n,i)=>n!==this.profile.points[i])}
 badge(){return badge(this)}
 report(sim){
    const receipt=sim.payout?.receipt||sim.result?.receipt;
    const animate=!!receipt&&!sim.shownXP;
    if(animate){
       sim.shownXP=true;
       if(receipt.levels)[74,81,86].forEach((m,i)=>{
          const hz=440*2**((m-69)/12);
          this.app.audio.pulse('sine',hz,hz,.42,.105,1+i*.074)
       })
    }
    return report(this,sim,animate)
 }
 paint(){
    if(this.app.ui.modal==='campaign')this.app.board.draw();
    if(get('pilot-hub'))get('pilot-hub').innerHTML=this.badge();
    if(get('pilot-receipt')&&this.app.sim)get('pilot-receipt').innerHTML=this.report(this.app.sim)
 }
 accept({name,profile}){
    if(name&&!profile)return;
    if(name===this.name&&name&&profile.revision<this.profile.revision)return;
    const changed=this.name!==name;
    this.epoch++;this.name=name;this.profile=name?profile:(this.temporaryGuest||guest());
    if(changed)this.draft=this.profile.points.slice();
    this.paint();
    if(changed&&name)this.retrySaved()
 }
 async restore(){
    const epoch=this.epoch;
    if(!this.network){this.accept({name:null});return}
    try{
       const data=await api('pilot',null,2400);
       if(this.epoch===epoch&&!this.saving)this.accept(data)
    }catch{
       if(this.name===null&&this.epoch===epoch)this.app.ui.toast('账号服务暂不可用，当前使用本机游客档案')
    }
 }
 local(profile){
    this.profile=profile;
    try{localStorage.setItem(guestKey,JSON.stringify(profile));this.temporaryGuest=null}
    catch{this.temporaryGuest=profile;this.app.ui.toast('浏览器未能保存档案，本次进度仅在当前页面有效')}
    this.paint()
 }
 launch(sim){
    if(sim.cfg.online||!earnsXP(sim.cfg)||sim.watching)return;
    const account=this.name;
    sim.payout={account};
    if(!account)return;
    const payload={...launchData(sim),account,points:sim.cfg.ratings[0]};
    sim.tape=new FlightTape();
    // The local battle never waits for a network frame.
    sim.ticket=this.registerFlight(sim,payload)
 }
 async registerFlight(sim,payload){
    for(let attempt=0;;attempt++){
       try{return await api('pilot/launch',payload,3200)}
       catch(error){
          if(!retryable(error)||attempt===3||this.name!==payload.account||
             (sim!==this.app.sim&&!sim.result)){
             if(retryable(error))error.message='暂时无法连接账号服务，请在下一次出击前确认网络';
             if(sim===this.app.sim&&!sim.result)this.app.ui.toast('出击未登记，本局无法获得账号经验。'+error.message,5500);
             return {error}
          }
          await new Promise(done=>setTimeout(done,500*2**attempt))
       }
    }
 }
 finish(sim){
    const p=sim.payout;
    if(!p||p.started||!sim.result)return;
    p.started=true;
    if(!p.account){
       const latest=guest();
       const previous=latest.revision>this.profile.revision?latest:this.profile;
       const {profile,receipt}=credit(previous,'guest-'+Date.now(),sim.cfg,sim.result);
       p.receipt=receipt;this.local(profile);return
    }
    p.status='正在核对战果…';
    sim.ticket.then(({id,error})=>{
       if(error){
         p.status='出击未登记 · '+error.message;
         if([401,409].includes(error.status))this.restore();
         this.paint();return
       }
       p.record={id,account:p.account,rows:sim.tape.rows};
       sim.tape=null;
       try{localStorage.setItem(queueKey+id,JSON.stringify(p.record));p.stored=true}catch{}
       this.submit(p)
    })
 }
 async submit(p){
    const record=p.record;
    if(!record||this.sending.has(record.id)||record.account!==this.name)return;
    this.sending.add(record.id);p.status='正在核对战果…';p.retry=false;
    const clear=()=>{try{localStorage.removeItem(queueKey+record.id)}catch{}};
    try{
       const data=await api('pilot/settle',record,45000);
       clear();p.receipt=data.receipt;p.record=null;
       if(this.name===record.account){
         this.accept({name:this.name,profile:data.profile});
         if(this.app.ui.modal==='pilot'&&!this.saving&&['build','history'].includes(this.tab))this.draw()
       }
    }catch(e){
       p.retry=retryable(e);p.status=p.retry?(p.stored?'等待同步 · 战果已暂存':'等待同步 · 请保留当前页面'):e.message;
       if(p.retry&&(p.retries||0)<4){
          p.retries=(p.retries||0)+1;
          setTimeout(()=>this.submit(p),1500*(2**(p.retries-1)))
       }
       if(!p.retry&&![401,409].includes(e.status))clear();
       if(e.status===401||e.status===409)this.restore()
    }finally{this.sending.delete(record.id);if(this.app.sim?.payout===p)this.paint()}
 }
 async retrySaved(){
    if(!this.name)return;
    const live=this.app.sim?.payout;
    if(live?.record&&!live.stored)await this.submit(live);
    try{
       for(const key of Object.keys(localStorage).filter(k=>k.startsWith(queueKey))){
          let record;
          try{record=JSON.parse(localStorage.getItem(key))}catch{continue}
          if(record?.account!==this.name||key!==queueKey+record.id)continue;
          await this.submit(live?.record?.id===record.id?live:{record,account:this.name,stored:true})
       }
    }catch{}
 }
 open(view){
    const app=this.app;
    if(!['home','result'].includes(app.screen)||app.ui.modal)return;
    if(app.restoring){app.restored.then(()=>this.open(view));return}
    this.unit=app.sim?.player?.id??app.cfg.slot;
    this.tab=view==='login'&&!this.name&&this.network?'login':'build';
    this.draft=this.profile.points.slice();this.selected=0;this.scale=app.sim?.cfg.online ? .5 : 1;
    app.input.clear();this.draw()
 }
 close(){
    if(this.saving)return;
    this.app.ui.close();this.paint()
 }
 status(msg){const el=get('pt-status');if(el)el.textContent=msg}
 draw(msg='',focus=''){
    const ui=this.app.ui,auth=['login','register'].includes(this.tab);
    const scroll=ui.layer.querySelector('.pt-panel')?.scrollTop||0;
    const html=auth?authPage(this):panel(this);
    if(ui.modal==='pilot'&&!!ui.layer.querySelector('.pt-login')===auth){
       ui.layer.querySelector('.panel-body').innerHTML=html
    }else ui.dialog('pilot',auth?'驾驶员账号':'驾驶员档案',auth?'PILOT ACCESS':'PILOT PROFILE',html,'pt-panel'+(auth?' pt-login':''));
    this.status(msg);
    if(auth)get('pt-name')?.focus({preventScroll:true});
    if(focus)ui.layer.querySelector('[data-pt="'+focus+'"]')?.focus({preventScroll:true});
    ui.layer.querySelector('.pt-panel').scrollTop=scroll
 }
 lock(busy){
    this.saving=busy;
    const body=this.app.ui.layer.querySelector('.pt-panel .panel-body');
    if(body)body.inert=busy;
    if(busy)this.status('正在同步…')
 }
 async auth(form){
    if(this.saving)return;
    const fields=new FormData(form),name=fields.get('name').trim(),password=fields.get('password');
    if(this.tab==='register'&&fields.get('repeat')!==password){this.status('两次输入的密码不一致');return}
    this.lastName=name;this.lock(true);
    try{
       let data;
       try{data=await api(this.tab,{name,password},10000)}
       catch(e){
          if(e.status!==409&&!retryable(e))throw e;
          // A response can be lost after the browser received the session cookie.
          data=await api('pilot').catch(()=>null);
          if(!data?.name)throw e
       }
       this.accept(data);
       this.tab='build';this.draft=this.profile.points.slice();this.draw('账号已登录，档案已同步')
    }catch(e){this.status(e.message)}
    finally{this.lock(false)}
 }
 async save(){
    if(!this.dirty||!validBuild(this.draft,this.profile.xp))return;
    const points=this.draft.slice(),revision=this.profile.revision;
    this.lock(true);
    try{
       if(this.name)this.accept(await api('pilot/save',{points,revision,account:this.name}));
       else{
          if(guest().revision>revision)throw Object.assign(new Error('其他窗口已更新游客档案，请重新确认加点'),{status:409});
          this.local({...this.profile,points,revision:revision+1})
       }
       this.draft=this.profile.points.slice();
       this.draw('加点已保存，下次出击生效')
    }catch(e){
       if([401,409].includes(e.status)){
          this.lock(false);await this.restore();this.draft=this.profile.points.slice();
          if(this.app.ui.modal==='pilot')this.draw(e.message)
       }else this.status(e.message)
    }finally{this.lock(false)}
 }
 async action(key,value){
    if(key==='retry')return this.submit(this.app.sim.payout);
    if(this.saving||this.app.ui.modal!=='pilot')return;
    if(key==='logout'){
       this.lock(true);
       try{
          this.accept(await api('logout',{account:this.name}));
          this.tab='login';this.draw('已退出，账号进度保存在服务器')
       }catch(e){this.status(e.message)}
       finally{this.lock(false)}
       return
    }
    if(key==='save')return this.save();
    if(['login','register','build','history'].includes(key)){
       if(get('pt-name'))this.lastName=get('pt-name').value;
       this.tab=key
    }
    if(key==='solo'||key==='versus')this.scale=key==='solo'?1:.5;
    if(key==='reset')this.draft.fill(0);
    if(key==='undo')this.draft=this.profile.points.slice();
    if(value!=null){
       const i=this.selected=Number(value);
       if(key==='plus'&&this.draft[i]<maxSkill&&total(this.draft)<rank(this.profile.xp).budget)this.draft[i]++;
       if(key==='minus'&&this.draft[i]>0)this.draft[i]--
    }
    this.draw('',value!=null?key+':'+value:key)
 }
}
