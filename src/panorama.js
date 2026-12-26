import {T} from './common.js';

// The interior has its own depth buffer. Sample the resolved combat view at
// the eye ray for every illuminated pixel, keeping the physical meridians
// fixed on the Blender sphere as the pilot leans and turns their head.
const vertexShader=`
varying vec3 screenPoint;
void main(){
   screenPoint=position;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

export const surface=`
varying vec3 screenPoint;
uniform float pulse,fault,aspect;
uniform sampler2D telemetry;
uniform vec2 focal;
uniform mat3 face;
float hair(float v,float px){
   float w=max(fwidth(v),.00002);
   return 1.-smoothstep(0.,w*px,abs(v));
}
vec3 displaySignal(vec3 color){
   vec3 n=normalize(screenPoint);
   float lat=asin(clamp(n.y,-1.,1.));
   float lon=atan(n.x,-n.z);
   float pole=smoothstep(.025,.24,length(n.xz));
   float meridian=sin(lon*3.+1.5707963);
   float band=cos(lat*3.);
   float seam=hair(meridian,1.2)*pole+hair(band,1.25);
   float trim=hair(abs(meridian)-.011,1.)*pole+hair(abs(band)-.012,1.);
   float node=step(.58,cos(lat*94.))*hair(meridian,2.45)*pole;
   node+=step(.66,cos(lon*112.))*hair(band,2.6)*pole;
   float edge=smoothstep(.21,.74,abs(lat));
   float raster=.5+.5*cos(gl_FragCoord.y*3.14159265);
   float sweep=pow(max(0.,cos(lat*3.2+clock*1.46)),72.);
   vec3 hud=vec3(.13,.89,1.);
   color=mix(color,vec3(.003,.015,.03),min(.56,.38*seam));
   color*=1.-.022*raster-.051*edge;
   color+=hud*(.004+.018*trim+.046*node+.004*sweep);
   color+=edge*vec3(.003,.008,.014);
   // Head-tracked side instruments sit on the shell. Their projected
   // meridians leave the centre of the sphere clear for the lock and bore.
   vec3 v=face*(screenPoint-vec3(0.,.14,0.));
   vec2 p=v.xy*focal/max(.001,-v.z);
   float span=min(.36,.56/aspect);
   float height=min(1.09,span*aspect*1.95);
   float centre=1.-span*.70-.035+.052*p.y*p.y;
   vec2 local=vec2((abs(p.x)-centre)/span+.5,(p.y-.065)/height+.5);
   if(v.z<0.&&min(local.x,local.y)>0.&&max(local.x,local.y)<1.){
      local.x=p.x>0.?.5+.5*local.x:.5-.5*local.x;
      vec4 ink=texture2D(telemetry,local);
      color=mix(color,ink.rgb,ink.a);
   }
   float border=smoothstep(.72,1.03,max(abs(p.x),abs(p.y)));
   // Unstable scan lines follow the damaged periphery. The bore stays clear.
   if(fault>.015){
      float t=floor(clock*32.);
      float band=floor(gl_FragCoord.y/6.);
      float dropout=fract(sin(dot(vec2(band,t),vec2(43.481,19.17)))*3171.41);
      float snow=fract(sin(dot(floor(gl_FragCoord.xy*.5),vec2(27.14,39.82))+t)*4328.62);
      float weight=fault*smoothstep(.38,.92,length(p))*(.22+step(.84,dropout));
      color=mix(color,vec3(.34,.74,.88)*snow,min(.72,weight*.91));
      color*=1.-step(.964,dropout)*min(.92,weight);
   }
   color+=border*(vec3(.45,.025,.006)*fault+vec3(.036,.083,.134)*pulse);
   return color;
}`;

const basic=`
uniform sampler2D src;
uniform vec2 pixel;
uniform float clock;
${surface}
void main(){
    gl_FragColor=texture2D(src,gl_FragCoord.xy*pixel);
    #include <tonemapping_fragment>
    gl_FragColor=vec4(displaySignal(gl_FragColor.rgb),1.);
    #include <colorspace_fragment>
}`;

export function monitor(composite,shared,texture){
   const extra={pulse:{value:0},fault:{value:0},aspect:{value:1},telemetry:{value:texture},
      focal:{value:new T.Vector2()},face:{value:new T.Matrix3()}};
   const material=(fragmentShader,uniforms)=>new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms:{...uniforms,...extra},
      defines:{PANORAMA:1},side:T.BackSide,depthTest:true,depthWrite:true
   });
   const raw=material(basic,{src:{value:null},pixel:{value:new T.Vector2()},clock:{value:0}});
   const enhanced=shared?material(composite,shared):null;
   return {raw,enhanced}
}
