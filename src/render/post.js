import { atmosphere } from './air.js';
import { surface } from '../panorama.js';
export const vertexShader = `
varying vec2 uv0;
void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
export const filter = `
varying vec2 uv0;
uniform sampler2D src,emission;
uniform float hasEmission;
uniform vec2 stepUV;
uniform float bright;
uniform sampler2D depthTex;
uniform vec3 sunScreen;
// At quarter resolution, integrate visibility towards the projected sun.
// The bloom buffer has a spare alpha channel, so shafts need no extra pass.
float shafts(vec2 p){
  if(bright<.5||sunScreen.z<=0.)return 0.;
  vec2 delta=sunScreen.xy-p;
  float falloff=max(0.,1.-length(delta)*1.36);
  if(falloff<=0.)return 0.;
  float jitter=fract(dot(gl_FragCoord.xy,vec2(.75487767,.56984029)));
  float transmission=0.;
  for(int i=0;i<10;i++){
     float u=(float(i)+jitter)*.095;
     vec2 uv=p+delta*u;
     float depth=texture2D(depthTex,clamp(uv,.001,.999)).x;
     transmission+=smoothstep(.99930,.99995,depth)*(1.-u*.57);
  }
  return sunScreen.z*falloff*falloff*transmission*.133;
}
vec3 sampleLight(vec2 p){
  vec3 c=min(texture2D(src,p).rgb,vec3(8.));
  if(hasEmission>.5)c+=clamp(texture2D(emission,p).rgb,vec3(0.),vec3(3.5))*.56;
  float peak=max(c.r,max(c.g,c.b));
  return c*mix(1.,smoothstep(1.05,2.9,peak),bright);
}
void main(){
  vec2 p=uv0,d=stepUV;
  vec3 c=sampleLight(p)*.2;
  c+=(sampleLight(p+d)+sampleLight(p-d)+sampleLight(p+vec2(d.x,-d.y))+sampleLight(p+vec2(-d.x,d.y)))*.12;
  c+=(sampleLight(p+vec2(d.x*2.,0.))+sampleLight(p-vec2(d.x*2.,0.))+sampleLight(p+vec2(0.,d.y*2.))+sampleLight(p-vec2(0.,d.y*2.)))*.08;
  gl_FragColor=vec4(c,shafts(p));
}`;
export const composite = `
#ifndef PANORAMA
varying vec2 uv0;
#endif
uniform sampler2D src,depthTex,nearBloom,farBloom,emission;
uniform float hasEmission,clock;
uniform vec4 projection,lightStart,lightEnd,lightColor;
uniform vec2 pixel,outputPixel,planes;
uniform float speed,shock,stage,cabin,detail,sharpness;
uniform vec3 keyView;
${atmosphere}
#ifdef PANORAMA
${surface}
#endif
float distanceAt(vec2 p){
  float d=texture2D(depthTex,p).x;
  return planes.x*planes.y/(planes.y-d*(planes.y-planes.x));
}
float occ(float delta){
  return smoothstep(.024,.32,delta)*(1.-smoothstep(.5,1.95,delta));
}
float pairAO(vec2 p,float z,vec2 off){
  float a=z-distanceAt(p+off),b=z-distanceAt(p-off);
  float wall=smoothstep(.035,.21,a+b);
  return wall*(occ(a)+occ(b));
}
// Inspect short segments along the key-light vector at the depth of this
// pixel. The thickness test rejects silhouettes across a large depth gap.
float contact(vec2 p,float z){
  vec2 eye=(p*2.-1.+projection.zw)*projection.xy;
  vec2 delta=(keyView.xy+keyView.z*eye)*.5/projection.xy;
  float shadow=0.;
  float radius=clamp(z*.022,.18,.74);
  for(int i=1;i<=6;i++){
     float t=radius*(float(i)*float(i)+2.)/38.;
     float expected=z-t*keyView.z;
     vec2 at=p+delta*(t/expected);
     float dz=expected-distanceAt(at);
     float thickness=.075+t*.56;
     float hit=smoothstep(.013+t*.074,.045+t*.16,dz)*(1.-smoothstep(thickness,thickness+.09,dz));
     shadow=max(shadow,hit*(1.-.095*float(i)));
  }
  return shadow*(1.-smoothstep(35.,72.,z));
}
vec3 resolveColor(vec3 c,vec2 uv){
   vec3 h=texture2D(src,uv+vec2(pixel.x,0.)).rgb+texture2D(src,uv-vec2(pixel.x,0.)).rgb;
   vec3 v=texture2D(src,uv+vec2(0.,pixel.y)).rgb+texture2D(src,uv-vec2(0.,pixel.y)).rgb;
   vec3 lap=c-.25*(h+v);
   // Limit halos on white armour against a very dark sky.
   vec3 limit=.022+c*.22;
   return max(vec3(0.),c+clamp(lap*sharpness,-limit,limit));
}
void main(){
  #ifdef PANORAMA
  vec2 p=gl_FragCoord.xy*outputPixel;
  #else
  vec2 p=uv0;
  #endif
  vec2 axis=p-.5;
  float edge=dot(axis,axis);
  float z=distanceAt(p);
  vec4 beam=hasEmission>.5?texture2D(emission,p):vec4(0.);
  vec2 sampleAt=p;
  if(speed>.02&&z>cabin){
     vec2 radial=axis*vec2(pixel.y/pixel.x,1.);
     float r=length(radial);
     float wave=exp(-abs(r-.30-.18*speed-.023*sin(clock*23.))*32.);
     vec2 turbulence=sin(radial.yx*55.+clock*vec2(13.,-11.));
     sampleAt+=speed*wave*(axis*.024+turbulence*.0026);
  }
  if(beam.a>.008){
    // The emissive pass holds the strength of the hot boundary layer.
    // Bend only the scene behind it. The core and HUD stay sharp.
    vec2 uv=(p-.5)*vec2(pixel.y/pixel.x,1.);
    vec2 ripple=sin(uv.yx*91.+clock*vec2(17.,-21.)+sin(uv*58.-clock*6.)*2.);
    sampleAt+=ripple*clamp(beam.a*.0029,.0,.004)*vec2(pixel.x/pixel.y,1.);
  }
  vec4 base=texture2D(src,sampleAt);
  bool studio=stage<0.;
  if(studio&&base.a<.001){gl_FragColor=vec4(0.);return;}
  vec3 c=base.rgb;
  if(sharpness>0.&&z<160.&&base.a>.99)c=resolveColor(c,sampleAt);
  if(studio)c/=max(.03,base.a);
  vec3 receiver=vec3((p*2.-1.+projection.zw)*projection.xy,-1.)*z;
  if(detail>.5&&skyClock>=0.&&stage>=0.&&stage<3.&&z<550.)c=groundAir(c,receiver);
  if(lightColor.a>0.){
    // Reconstruct the visible receiver from depth. A capsule light follows
    // the finite beam, including the muzzle when its length is zero.
    vec3 normal=cross(dFdx(receiver),dFdy(receiver));
    vec3 path=lightEnd.xyz-lightStart.xyz;
    float along=clamp(dot(receiver-lightStart.xyz,path)/max(.0001,dot(path,path)),0.,1.);
    vec3 incoming=lightStart.xyz+along*path-receiver;
    float rr=dot(incoming,incoming);
    if(rr<lightStart.w*lightStart.w&&z<530.){
       vec3 N=normal*inversesqrt(max(.0000001,dot(normal,normal)));
       vec3 L=incoming*inversesqrt(max(.0001,rr));
       float att=1.-smoothstep(.0,lightStart.w,sqrt(rr));
       float lambert=clamp(dot(N,L),0.,1.);
       vec3 H=L-normalize(receiver);
       float spec=max(0.,dot(N,H)*inversesqrt(max(.00001,dot(H,H))));
       float arc=.96+lightEnd.w*.13*sin(along*31.-clock*42.);
       vec3 lit=lightColor.rgb*att*att*lightColor.w*arc;
       c+=lit*((.22+1.3*c)*(.08+lambert)+pow(spec,20.)*1.84*lambert);
    }
  }
  if(z<92.){
    vec2 rad=vec2(pixel.x/pixel.y,1.)*clamp(.17/z,.001,.026);
    float ao=pairAO(p,z,rad*vec2(.42,.08))+pairAO(p,z,rad*vec2(-.08,.42))+
     pairAO(p,z,rad*vec2(.78,-.62))+pairAO(p,z,rad*vec2(.62,.78));
    c*=max(.46,1.-ao*(studio?.226:.183));
    if(detail>.5&&z>1.5)c*=1.-contact(p,z)*(studio?.33:.245);
  }
  if(stage==3. && z<520.){
    // Wider contact shadows at fleet scale.
    vec2 delta=vec2(pixel.x/pixel.y,1.)*clamp(.85/z,.002,.019);
    float obstruction=0.;
    for(int i=0;i<6;i++){
      float a=2.39996*float(i);
      vec2 offset=vec2(cos(a),sin(a))*delta*(.49+.21*float(i));
      float h=z-distanceAt(p+offset);
      float opposite=z-distanceAt(p-offset);
      float convex=smoothstep(.055,.32,h+opposite);
      obstruction+=convex*(smoothstep(.1,.45,h)*(1.-smoothstep(1.1,4.6,h))+
                          smoothstep(.1,.45,opposite)*(1.-smoothstep(1.1,4.6,opposite)));
    }
    c*=max(.5,1.-obstruction*.082);
  }
  // Keep the aim point sharp. Only the peripheral image streaks during acceleration.
  float blur=(speed*.078+shock*.047)*smoothstep(.035,.37,edge);
  if(blur>.001&&z>cabin){
    vec2 d=axis*blur;
    c=c*.43+texture2D(src,p-d*.20).rgb*.25+texture2D(src,p-d*.5).rgb*.19+texture2D(src,p-d).rgb*.13;
  }
  vec4 halo=texture2D(nearBloom,p);
  vec3 glow=halo.rgb*.225+texture2D(farBloom,p).rgb*.355;
  glow+=(texture2D(farBloom,p+vec2(.03,0.)).rgb+texture2D(farBloom,p-vec2(.03,0.)).rgb)*.061;
  c+=glow*(studio?.31:stage==3.?.29:.52);
  vec3 scattering=stage==1.?vec3(1.,.48,.2):stage==2.?vec3(.43,.62,1.):vec3(1.,.84,.59);
  c+=scattering*halo.a*mix(.064,.235,smoothstep(2.,125.,z));
  if(!studio){
    // A little blue air in the middle distance separates overlapping hulls.
    vec3 air=stage==3.?vec3(.026,.065,.146):stage==1.?vec3(.41,.205,.092):vec3(.105,.2,.37);
    float depth=smoothstep(24.,stage==3.?265.:165.,z)*(1.-smoothstep(320.,610.,z));
    c=mix(c,air,.13*depth);
  }
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,studio?1.02:stage==0.?.963:1.012);
  // Preserve the colour of the map's own light. Let warm keys and cool
  // bounce coexist instead of applying the same blue curve to every deck.
  vec3 dark=studio?vec3(.79,.891,1.04):stage==1.?vec3(.77,.865,1.085):
    stage==2.?vec3(.76,.885,1.02):vec3(.81,.906,1.02);
  vec3 sunlit=studio?vec3(1.02,1.,.97):stage==2.?vec3(1.04,1.,.94):vec3(1.055,1.012,.96);
  c*=mix(dark,sunlit,smoothstep(.018,.46,l));
  c*=studio?.94:1.01-.48*edge;
  c+=vec3(.0008,.0016,.0029);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  // Map emission independently. Deep-blue wavelengths do not collapse to
  // white when a bright metal surface or a second ray sits behind them.
  if(hasEmission>.5){
    float absorption=clamp(-beam.b,0.,1.);
    beam.b=max(0.,beam.b);
    gl_FragColor.rgb*=1.-absorption;
    float peak=max(max(beam.r,beam.g),beam.b);
    vec3 glowRGB=1.-exp2(-beam.rgb*1.94);
    glowRGB*=.68+.32*glowRGB;
    float opacity=.79*smoothstep(.13,1.37,peak);
    gl_FragColor.rgb=glowRGB+gl_FragColor.rgb*(1.-glowRGB)*(1.-opacity);
  }
  #ifdef PANORAMA
  gl_FragColor.rgb=displaySignal(gl_FragColor.rgb);
  #endif
  #include <colorspace_fragment>
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
  gl_FragColor.rgb+=grain*.006;
  if(studio)gl_FragColor=vec4(gl_FragColor.rgb*base.a,base.a);
}`;
