// Colours belong to the emitter, independent of pilot, team and firing mode.
// Full burst channels: 2 rifles, 2 railguns, the abdominal cannon, 8 pods.
export const sfLight=Object.freeze({
   rifle:0x0dff32,rail:0xffcf08,plasma:0xff0923,head:0xffdb74
});
export function sfBeam(kind,index){
   switch(kind){
      case 'bolt':case 'longRifle':case 'dragoon':return sfLight.rifle;
      case 'calidus':return sfLight.plasma;
      case 'xiphias':return sfLight.rail;
      case 'vulcan':return sfLight.head;
      case 'ult':
         if(index===4)return sfLight.plasma;
         if(index===2||index===3)return sfLight.rail;
         if(index!=null)return sfLight.rifle;
   }
}
