// The sky pass and surface lighting share one low-frequency weather field.
// World XZ is in simulation metres. The first layer stays above the flight
// ceiling, so even a pilot near the top of the arena sees motion parallax.
export const weatherField = `
const float cloudBase = 118.;
float cloudCell(sampler2D tex,vec2 p){
  vec2 cell=floor(p),t=fract(p);
  return texture2D(tex,(cell+.5+t*t*(3.-2.*t))/256.).r;
}
float coverage(sampler2D tex,vec2 ground,float clock){
  vec2 p=ground*.016+vec2(.028,-.009)*clock;
  mat2 twist=mat2(1.62,1.19,-1.19,1.62);
  float primary=cloudCell(tex,p+vec2(24.,74.));
  p=twist*p;
  float middle=cloudCell(tex,p+primary*.86);
  p=twist*p;
  float wisps=cloudCell(tex,p+middle*.9);
  return .57*primary+.29*middle+.14*wisps;
}
`;

// Short front-to-back integration with light transmittance from the sunward
// side. The optical depth is continuous in angle. No screen-space jitter,
// history buffer or ghosting when the player darts in front of the horizon.
export const cloudLayer = `
${weatherField}
uniform bool uVolume;
vec3 cloudLight(vec3 sky,vec3 ray,inout float direct){
  float fade=smoothstep(.035,.248,ray.y);
  if(fade<=0.)return sky;
  // Roll off projection near the horizon. Projecting every layer onto a
  // flat, infinite plane undersamples the field and leaves striped edges.
  float curve=1.-smoothstep(.08,.43,ray.y);
  vec2 slope=ray.xz*inversesqrt(ray.y*ray.y+.016*curve*curve);
  vec2 start=cameraPosition.xz+slope*(cloudBase-cameraPosition.y);
  vec2 sun=sunDir.xz/max(.12,sunDir.y);
  float phase=pow(direct,7.);
  float glare=pow(direct,62.);
  float stride=uVolume?.2:.5;
  float stepOptical=stride*3.55/(.72+.28*ray.y);
  vec3 lit=vec3(0.);
  float trans=1.;
  for(int i=0;i<5;i++){
    float h=(float(i)+.5)*stride;
    if(h>=1.||trans<.025)break;
    vec2 p=start+slope*(h*16.);
    float envelope=1.-pow(abs(h*2.-1.),2.);
    float base=coverage(uNoise,p,uTime);
    vec2 wind=p*.103+vec2(.19,-.061)*uTime;
    float billow=cloudCell(uNoise,wind+vec2(h*2.,h));
    float small=cloudCell(uNoise,wind*2.19+billow*2.-h*1.3);
    float detail=uVolume?cloudCell(uNoise,wind*5.16+small*2.86-h*1.7):small;
    float erosion=(.155*billow+.092*small+.045*detail-.146)*(.5+.5*fade);
    float density=smoothstep(.472,.664,base+erosion+.106*(envelope-.68));
    if(density<.004)continue;
    float alpha=1.-exp(-stepOptical*density);
    float over=coverage(uNoise,p+sun*(6.4-3.2*h),uTime);
    float forward=cloudCell(uNoise,wind+sun*.3);
    float local=max(0.,over+.12*forward-.487);
    float energy=exp(-6.9*local*(1.-.58*h));
    float edge=1.-smoothstep(.22,.94,density);
    vec3 shade=mix(horizon*.34,vec3(.26,.34,.52),.38+.41*h);
    vec3 scatter=sunTint*(.48+.45*phase+1.47*glare)*(.15+.88*energy);
    vec3 rim=sunTint*(.93*edge*energy)*(.42+.55*phase+1.9*glare);
    vec3 localLight=shade*(.43+.31*energy)+scatter+rim;
    lit+=trans*alpha*localLight*(.69+.36*billow+.19*detail+.22*(1.-forward));
    trans*=1.-alpha;
  }
  direct*=1.-(1.-trans)*fade*.072;
  vec3 cirrus=vec3(fb(start*vec2(.009,.043)+.031*uTime));
  sky+=smoothstep(.48,.74,cirrus)*.061*fade;
  return mix(sky,sky*trans+lit,fade);
}
`;
