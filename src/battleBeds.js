import {bytes} from './resources/bytes.js';
// Decode only one score and one location.
// Each master has 240 ms of cyclic handles, keeping MP3 padding outside the loop.
import sortie from '../assets/battle/sortie.mp3';
import fleet from '../assets/battle/fleet.mp3';
import dock from '../assets/battle/dock.mp3';
import canyon from '../assets/battle/canyon.mp3';
import relay from '../assets/battle/relay.mp3';
import orbit from '../assets/battle/orbit.mp3';
const tracks={sortie,fleet,dock,canyon,relay,orbit};
const span={sortie:160/3,fleet:56.25};
const locations=['dock','canyon','relay','orbit'];

class Layer{
 constructor(ctx,out){
    this.ctx=ctx;this.out=out;this.offset=0;this.level=0
 }
 select(key){
    this.pause();
    this.offset=0;
    if(this.key===key&&!this.failed)return;
    this.key=key;this.buffer=null;this.failed=false;this.loading=null
 }
 pause(){
    this.level=0;
    if(!this.voice)return;
    const {node,gain,start}=this.voice,t=this.ctx.currentTime;
    this.offset=(this.offset+Math.max(0,t-start))%this.length;
    gain.gain.setTargetAtTime(0,t,.018);
    node.stop(t+.12);
    this.voice=null
 }
 set(level){
    this.level=level;
    if(!level||!this.key){this.pause();return}
    if(this.voice){
       this.voice.gain.gain.setTargetAtTime(level,this.ctx.currentTime,.045);
       return
    }
    if(this.loading||this.failed)return;
    if(!this.buffer){
       const key=this.key;
       // decodeAudioData detaches its input. Keep the original for later sorties.
       const task=this.loading=bytes(tracks[key]).then(data=>this.ctx.decodeAudioData(data.slice().buffer));
       task.then(buffer=>{
          if(this.loading!==task)return;
          this.loading=null;this.buffer=buffer;
          this.length=span[key]||6;
          this.set(this.level)
       }).catch(err=>{
          if(this.loading!==task)return;
          this.failed=true;this.loading=null;
          console.warn('战场音轨解码失败',key,err)
       });
       return
    }
    const c=this.ctx,start=c.currentTime,node=c.createBufferSource(),gain=c.createGain();
    node.buffer=this.buffer;node.loop=true;
    node.loopStart=(this.buffer.duration-this.length)/2;
    node.loopEnd=node.loopStart+this.length;
    gain.gain.value=0;gain.gain.setTargetAtTime(level,start,.09);
    node.connect(gain).connect(this.out);
    node.onended=()=>{node.disconnect();gain.disconnect()};
    node.start(start,node.loopStart+this.offset);
    this.voice={node,gain,start}
 }
}

export class BattleBeds{
 constructor(ctx,music,mix){
    this.score=new Layer(ctx,music);
    this.field=new Layer(ctx,mix)
 }
 select(map,epic){
    this.score.select(epic?'fleet':'sortie');
    this.field.select(locations[map]||'dock')
 }
 update(active,s,cabin){
    this.score.set(active&&s.music?1:0);
    this.field.set(active?(s.ambience??26)/100*(cabin?.55:1):0)
 }
}
