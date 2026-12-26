import {asset} from './foundry.js';
import {siteFor,stageGeometry} from './sites.js';
import {nuSurface} from './nuSurface.js';

// Local Z and Y at the four independent traversing rings of both hulls.
export const turrets=[[-7,7.24],[6,6.44],[22,5.24],[35,4.52]];
export const battery=()=>asset('fleet','TwinMount');
export const warship=team=>asset('fleet',team?'Petrel':'Bastion');

export function shipyard(parent,rock){
 const {meshes,batches}=stageGeometry(parent,siteFor(3),{rock});
 return {
   setDetail(lean){meshes.Meteor.count=lean?Math.min(96,meshes.Meteor.instanceMatrix.count):meshes.Meteor.instanceMatrix.count},
   update(t){meshes.Meteor.rotation.y=t*.0038;meshes.Berth.rotation.y=t*.014;meshes.Axle.rotation.y=-t*.007},
   dispose(){for(const batch of batches)batch.dispose()}
 }
}


// Offset expansion joints in adjacent strakes. Local coordinates keep the
// plating registered to each hull while its instanced transform changes.
export function hullPaint(){
 const mat=nuSurface({value:0}),parent=mat.onBeforeCompile;
 mat.name='Foundry / naval hull';mat.envMapIntensity=.71;
 mat.userData.shared=false;
 mat.customProgramCacheKey=()=>'Foundry-hull-1';
 mat.onBeforeCompile=shader=>{
    parent(shader);
    shader.fragmentShader=shader.fragmentShader.replace('float weather=',`
       vec3 face=abs(normalize(cross(dFdx(vPanel),dFdy(vPanel))));
       vec2 plate=face.z>.77?vPanel.xy:face.y>.65?vPanel.zx:vPanel.zy;
       plate/=vec2(5.34,1.682);
       plate.x+=.36*mod(floor(plate.y),3.);
       vec2 width=max(fwidth(plate),vec2(.002));
       vec2 ink=abs(fract(plate+.5)-.5)/width;
       float line=1.-smoothstep(.05,.82,min(ink.x,ink.y));
       float randNu=fract(sin(dot(floor(plate),vec2(7.47,35.97)))*3578.86);
       float detail=(1.-smoothstep(.11,.61,max(width.x,width.y)))*(1.-step(.15,vMetal.z));
       diffuseColor.rgb*=1.+((randNu-.58)*.28-line*.43)*detail;
       float weather=`);
 };
 return mat
}
