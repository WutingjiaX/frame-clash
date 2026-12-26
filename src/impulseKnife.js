import {group} from './common.js';

// One art source for both the folded and drawn weapon. The grip moves
// between the hip latch and the palm, the edge turns on its own pin.
export function fitKnife(r){
   const {knifeR:handle,knifeEdge:hinge,knifeCatch}=r.studio.links;
   const port=group(knifeCatch,0,0,.18);
   port.add(handle);
   const point=group(hinge,-.074,1.59,0);
   r.dagger={port,handle,hinge,point}
}
