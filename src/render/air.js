import { weatherField } from './clouds.js';

// Reconstruct a receiver from the depth of the opaque world. Clouds and low
// haze are stationary in world coordinates as the camera moves. Emission,
// lens glow, cockpit panels and the HUD are composited after this stage.
export const atmosphere = `
uniform mat4 viewToWorld;
uniform sampler2D skyCells;
uniform float skyClock;

${weatherField}
vec3 groundAir(vec3 c,vec3 eyePoint){
   vec3 world=(viewToWorld*vec4(eyePoint,1.)).xyz;
   vec3 light=mat3(viewToWorld)*keyView;
   float range=length(eyePoint);
   // Integrate exponential ground haze along the view ray, including low
   // skimming cameras. The analytic limit is used at the horizon.
   float h=max(world.y,0.),e=max(0.,viewToWorld[3].y);
   float rate=stage==1.?.054:.084;
   float density=abs(h-e)<.01?exp(-rate*e):
      (exp(-rate*e)-exp(-rate*h))/(rate*(h-e));
   float forward=max(dot(normalize(eyePoint),keyView),0.);
   float haze=1.-exp(-max(0.,range-8.)*density*(stage==1.?.0037:.00295));
   vec3 air=stage==1.?vec3(.81,.40,.168):stage==0.?vec3(.295,.46,.675):vec3(.063,.13,.31);
   // Sample the light ray at the same cloud altitude for all surfaces.
   if(stage<1.5){
      vec2 sky=world.xz+light.xz*(cloudBase+8.-world.y)/max(.16,light.y);
      float shade=smoothstep(.355,.685,coverage(skyCells,sky,skyClock))*(1.-smoothstep(154.,420.,range));
      float direct=1.-smoothstep(.82,2.8,max(c.r,max(c.g,c.b)));
      c*=mix(vec3(1.),mix(vec3(1.105,1.064,1.014),vec3(.695,.769,.88),shade),direct);
      air+=vec3(.64,.42,.19)*(1.-shade)*(.08+.68*pow(forward,7.));
   }else{
      float fog=cloudCell(skyCells,world.xz*.018+skyClock*.005);
      air*=.78+.54*fog;
   }
   return mix(c,air,haze*(1.-smoothstep(175.,560.,range))*.75);
}
`;
