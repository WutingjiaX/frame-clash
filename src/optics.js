import {monitor,surface} from './panorama.js';
import {T,clamp,sat} from './common.js';
const vertexShader=`
varying vec2 uv0;
void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const filter=`
varying vec2 uv0;
uniform sampler2D src,emission;
uniform float hasEmission;
uniform vec2 stepUV;
uniform float bright;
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
  gl_FragColor=vec4(c,1.);
}`;
const composite=`
#ifndef PANORAMA
varying vec2 uv0;
#endif
uniform sampler2D src,depthTex,nearBloom,farBloom,emission;
uniform float hasEmission,clock;
uniform vec4 projection,lightStart,lightEnd,lightColor;
uniform vec2 pixel,planes;
uniform float speed,shock,stage,cabin;
#ifdef PANORAMA
${surface}
#endif
float distanceAt(vec2 p){
  float d=texture2D(depthTex,p).x;
  return planes.x*planes.y/(planes.y-d*(planes.y-planes.x));
}
float occ(vec2 p,float z,vec2 off){
  float delta=z-distanceAt(p+off);
  return smoothstep(.024,.32,delta)*(1.-smoothstep(.5,1.95,delta));
}
float pairAO(vec2 p,float z,vec2 off){
  float a=z-distanceAt(p+off),b=z-distanceAt(p-off);
  float wall=smoothstep(.035,.21,a+b);
  return wall*(occ(p,z,off)+occ(p,z,-off));
}
void main(){
  #ifdef PANORAMA
  vec2 p=gl_FragCoord.xy*pixel;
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
  vec3 c=texture2D(src,sampleAt).rgb;
  if(lightColor.a>0.){
    // Reconstruct the visible receiver from depth. A capsule light follows
    // the finite beam, including the muzzle when its length is zero.
    vec3 receiver=vec3((p*2.-1.+projection.zw)*projection.xy,-1.)*z;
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
    c*=max(.59,1.-ao*.144);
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
  vec3 glow=texture2D(nearBloom,p).rgb*.225+texture2D(farBloom,p).rgb*.355;
  glow+=(texture2D(farBloom,p+vec2(.03,0.)).rgb+texture2D(farBloom,p-vec2(.03,0.)).rgb)*.061;
  c+=glow*(stage==3.?.34:.62);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,stage==0.?.89:.945);
  c*=mix(vec3(.84,.976,1.11),vec3(1.065,1.008,.931),smoothstep(.04,.65,l));
  c*=1.04-.44*edge;
  c+=vec3(.0018,.003,.005);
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
  gl_FragColor.rgb+=grain*.009;
}`;
// Everything lives for the lifetime of the renderer, including across retries.
export class Optics{
 constructor(renderer){
   this.r=renderer;this.enabled=renderer.extensions.has('EXT_color_buffer_float');
   this.velocity=0;this.shock=0;
   if(!this.enabled)return;
   const target=(extra={})=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:false,...extra});
   this.color=target({depthBuffer:true,depthTexture:new T.DepthTexture(4,4,T.UnsignedIntType)});
   this.small=target();this.wide=target();this.emission=target();
   const pass=(shader,values)=>new T.ShaderMaterial({vertexShader,fragmentShader:shader,depthTest:false,depthWrite:false,
      uniforms:Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}]))});
   this.blur=pass(filter,{src:null,stepUV:new T.Vector2(),bright:0,emission:this.emission.texture,hasEmission:0});
   this.mix=pass(composite,{src:this.color.texture,depthTex:this.color.depthTexture,nearBloom:this.small.texture,farBloom:this.wide.texture,
     pixel:new T.Vector2(),planes:new T.Vector2(),speed:0,shock:0,stage:0,cabin:0,
     emission:this.emission.texture,hasEmission:0,clock:0,projection:new T.Vector4(),
     lightStart:new T.Vector4(),lightEnd:new T.Vector4(),lightColor:new T.Vector4()});
   this.cam=new T.OrthographicCamera(-1,1,1,-1,0,1);
   this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.blur);this.quad.frustumCulled=false;
 }
 monitor(texture){
   this.screen??=monitor(composite,this.mix?.uniforms,texture);
   return this.screen.raw
 }
 draw(scene,cam,settings,sim,dt,beams=null,cabin=null){
   const r=this.r,quality=settings.quality;
   const canvas=r.domElement,w=canvas.width,h=canvas.height;
   if(!quality||!this.enabled){
      if(!cabin){r.render(scene,cam);return}
      const frame=this.simple??=new T.WebGLRenderTarget(w,h);
      frame.setSize(w,h);
      try{
         r.setRenderTarget(frame);r.render(scene,cam)
      }finally{r.setRenderTarget(null)}
      const panel=cabin.panel.material=this.screen.raw;
      panel.uniforms.src.value=frame.texture;panel.uniforms.pixel.value.set(1/w,1/h);
      panel.uniforms.clock.value=sim.t;
      r.render(cabin.interior,cam);
      return
   }
   const {color,small,wide,quad}=this;
   if(color.width!==w||color.height!==h||this.quality!==quality){
      if(this.quality!==quality)color.dispose();
      this.quality=quality;color.samples=quality===2?4:2;
      color.setSize(w,h);small.setSize(Math.ceil(w/4),Math.ceil(h/4));wide.setSize(Math.ceil(w/10),Math.ceil(h/10));
   }
   const active=!!beams?.layer.visible;
   try{
     if(active)beams.layer.visible=false;
     r.setRenderTarget(color);r.render(scene,cam);
     if(active){
        // Depth is resolved before it is sampled. No feedback loop on the
        // multisample scene target and no second traversal of the stage.
        beams.layer.visible=true;
        beams.sampleDepth(color);
        this.emission.setSize(w,h);
        r.setRenderTarget(this.emission);r.render(beams.layer,cam);
     }
     quad.material=this.blur;
     const b=this.blur.uniforms;
     b.hasEmission.value=active?1:0;
     b.src.value=color.texture;b.stepUV.value.set(1.18/w,1.18/h);b.bright.value=1;
     r.setRenderTarget(small);r.render(quad,this.cam);
     b.hasEmission.value=0;
     b.src.value=small.texture;b.stepUV.value.set(6.9/w,6.9/h);b.bright.value=0;
     r.setRenderTarget(wide);r.render(quad,this.cam);
     const u=this.mix.uniforms;
     u.hasEmission.value=active?1:0;
     u.clock.value=beams?.time||0;u.cabin.value=cabin?1.52:0;
     const source=active&&beams.light,projection=cam.projectionMatrix.elements;
     u.lightColor.value.w=0;
     if(source?.gain>0){
        u.projection.value.set(1/projection[0],1/projection[5],projection[8],projection[9]);
        u.lightStart.value.copy(source.a).applyMatrix4(cam.matrixWorldInverse).w=source.radius;
        u.lightEnd.value.copy(source.b).applyMatrix4(cam.matrixWorldInverse).w=source.power;
        u.lightColor.value.set(source.color.r,source.color.g,source.color.b,source.gain)
     }
     u.pixel.value.set(1/w,1/h);u.planes.value.set(cam.near,cam.far);u.stage.value=sim.entry?.ground?1:sim.cfg.map;
     const a=sim.player,v=sat((Math.max(a.speed,Math.abs(a.v.y))-a.st.speed*1.08)/65);
     this.velocity+= (v-this.velocity)*(1-Math.exp(-dt*(v>this.velocity?35:10)));
     u.speed.value=settings.shake?this.velocity:0;u.shock.value=settings.shake?this.shock:0;
     this.shock*=Math.exp(-dt*22);
     r.setRenderTarget(null);
     if(cabin){
        cabin.panel.material=this.screen.enhanced;
        u.clock.value=sim.t;
        r.render(cabin.interior,cam)
     }else{quad.material=this.mix;r.render(quad,this.cam)}
   }finally{
     if(active){beams.layer.visible=true;beams.sampleDepth(null)}
     r.setRenderTarget(null)
   }
 }
}
