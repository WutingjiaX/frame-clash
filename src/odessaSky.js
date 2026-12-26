import {T,PI} from './common.js';

const turbulence=`
 uniform sampler2D uNoise;
 float field(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return texture2D(uNoise,(i+f+.5)/256.).r;
 }
 float fb(vec2 p){
    const mat2 m=mat2(1.69,1.19,-1.19,1.69);
    float f=.49*field(p);p=m*p;f+=.258*field(p);p=m*p;
    f+=.14*field(p);p=m*p;f+=.073*field(p);p=m*p;
    return f+.039*field(p);
 }`;

// The same mine at the end of the supply flight, during the night sortie
// and at the start of the general offensive. All lighting is in linear space.
const weather=[
 {sun:0xffdfac,sky:0x32689a,fog:0xcbd5da,power:3.1,ambient:0xc2e2ff,ground:0xbaa38a,
  light:[-.63,.52,.86],cloud:0x667f94,rim:0xffdcac,earth:0x8f784c},
 {sun:0xadcaff,sky:0x090e22,fog:0x4a5575,power:1.85,ambient:0xa2c9ff,ground:0x655577,
  light:[.56,.42,.82],cloud:0x1b2541,rim:0x849aff,earth:0x584e44},
 {sun:0xffbf72,sky:0x29466c,fog:0xe3a378,power:3.36,ambient:0xc8d7f7,ground:0xc58665,
  light:[-.47,.2,.87],cloud:0x554958,rim:0xff9963,earth:0x755844}
];
export function lightFront(root,g,o,settings){
 const night=o.trio,c=settings||weather[o.convoy?0:night?1:2];
 const scene=g.scene,hemi=scene.children.find(l=>l.isHemisphereLight);
 const [rim,fill]=scene.children.filter(l=>l.isDirectionalLight&&l!==g.sun);
 g.sky.visible=false;g.root.visible=false;
 g.sunDir.set(...c.light).normalize();
 g.sun.color.set(c.sun);g.sun.intensity=c.power;
 hemi.color.set(c.ambient);hemi.groundColor.set(c.ground);hemi.intensity=night?.98:1.26;
 rim.position.set(.7,.44,-.66);rim.color.set(night?0xb18bff:0xe3ecff);rim.intensity=night?1.45:1.52;
 fill.position.set(-.66,.14,-.37);fill.color.set(night?0x769eff:0xffdaae);fill.intensity=night?.68:.82;
 scene.environmentIntensity=night?.23:.54;
 scene.fog.color.set(c.fog);scene.fog.density=night?.00385:o.final?.00328:.00292;
 const noise=g.sky.material.uniforms.uNoise;
 const sky=new T.Mesh(new T.SphereGeometry(970,40,20),new T.ShaderMaterial({
  uniforms:{uNoise:noise,uTime:{value:0},dir:{value:g.sunDir},night:{value:+night},mist:{value:scene.fog.color},
   zenith:{value:new T.Color(c.sky)},beam:{value:new T.Color(c.sun)},cloud:{value:new T.Color(c.cloud)},edge:{value:new T.Color(c.rim)}},
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_Position.z=.99999*gl_Position.w;}`,
  fragmentShader:`
   ${turbulence}
   varying vec3 ray;
   uniform float uTime,night;
   uniform vec3 dir,zenith,beam,cloud,edge,mist;
   void main(){
      vec3 rd=normalize(ray);
      float h=max(0.,rd.y);
      float mu=max(dot(dir,rd),0.);
      vec2 p=rd.xz/(.106+h)*vec2(1.8,2.4)+vec2(.009,-.004)*uTime;
      float shape=fb(p);
      float shelf=fb(p*3.7+.46*shape);
      float thick=smoothstep(.403,.695,shape*.81+shelf*.29+.057*night);
      float roll=fb(p+dir.xz*.25+shape*.053);
      float glow=pow(mu,34.)*.57+pow(mu,5.)*.17;
      vec3 air=mix(mist,zenith,pow(smoothstep(.0,.83,h),.39));
      air+=beam*glow;
      vec3 dust=mix(cloud,mist,mix(.21,.62,smoothstep(.17,.78,shelf)));
      dust=mix(dust,cloud,smoothstep(.52,.77,roll));
      dust+=edge*(1.-smoothstep(.27,.56,roll))*(.44+glow*1.6);
      dust+=edge*smoothstep(.08,.33,shape-roll)*.42;
      float veil=smoothstep(.00,.102,h);
      vec3 rgb=mix(air,dust,thick*veil);
      float streak=smoothstep(.49,.71,fb(rd.xz/(h+.035)*vec2(1.8,5.16)+uTime*.006));
      rgb+=mist*streak*.14*veil;
      float disc=smoothstep(.99964,.99974,mu)*mix(4.51,1.72,night);
      rgb+=beam*(disc+pow(mu,780.)*1.67+pow(mu,101.)*.35)*(1.-.87*thick);
      rgb=mix(mist,rgb,smoothstep(-.004,.092,h)*.84+.16);
      gl_FragColor=vec4(rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
   }`
 }));
 sky.renderOrder=-500;root.add(sky);
 if(!settings)soil(root,c,night,noise);
 return sky
}

function soil(root,c,night,noise){
 // Keep the collision playing field flat. Beyond it, cut benches into
 // the foothills so the ore towers sit against a stepped horizon.
 const ground=new T.PlaneGeometry(1360,1360,224,224);
 ground.rotateX(-PI*.5);
 const pos=ground.attributes.position;
 for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),d=Math.hypot(x,z);
    if(d<191)continue;
    const a=Math.atan2(z,x),u=Math.min(1,(d-191)/204);
    const r=Math.sin(4*a+.016*d)*.21+Math.sin(8*a-.031*d)*.12+Math.cos(19*a)*.071+
       Math.sin(x*.037+Math.cos(z*.03))*.067+Math.cos(x*.117-z*.076)*.043;
    const h=Math.max(0,(r+.39)*94*u);
    pos.setY(i,Math.floor(h/5.2)*5.2+.23*Math.sin(x+z))
 }
 ground.computeVertexNormals();
 const mat=new T.MeshStandardMaterial({color:c.earth,roughness:.88,metalness:.065});
 mat.customProgramCacheKey=()=>'odessa-soil-'+Number(night);
 mat.onBeforeCompile=sh=>{
    sh.uniforms.uNoise=noise;
    sh.vertexShader='varying vec3 yard;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n yard=position;');
    sh.fragmentShader='varying vec3 yard;\n'+turbulence+'\n'+sh.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       vec2 p=yard.xz;
       vec2 w=vec2(p.x*1.43,p.y*.84);
       float grade=fb(p*.064);
       float grain=field(w*8.)*.6+field(w*19.)*.4;
       float silt=field(p*1.6)*.52+grain*.48;
       float shale=smoothstep(.44,.73,grade+.116*(silt-.5));
       float roughYard=field(p*.57)*.42+silt*.43+grade*.15;
       vec3 earth=mix(diffuseColor.xyz,diffuseColor.ggr*vec3(.63,.56,.44),shale);
       earth*=.37+roughYard*.94+grain*.29;
       float pathDist=min(abs(p.x+.037*p.y),abs(p.y+.43*p.x+54.));
       float road=1.-smoothstep(5.72,8.2,pathDist+grade*1.61+grain*.19);
       float treads=1.-smoothstep(.52,.68,abs(mod(pathDist+.447,3.7)-1.85));
       float scuff=field(p*vec2(2.,.057));
       vec3 ruts=vec3(.095,.087,.081)*(.47+grain*.59+silt*.52+scuff*.49);
       ruts*=1.-treads*(.22+.13*step(.35,fract(p.y*1.29)));
       diffuseColor.xyz=mix(earth,ruts,road*.83);
       float wet=smoothstep(.61,.69,grade+.08*(scuff-.5)+.044*grain)*${night?'1.':'.3'};
       diffuseColor.xyz*=1.-.36*wet;
       vec2 wall=abs(p)-106.;
       float edge=max(wall.x,wall.y);
       float rim=1.-smoothstep(.0,.32,abs(edge));
       float dash=step(.28,fract((p.x+p.y)*.14));
       diffuseColor.xyz=mix(diffuseColor.xyz,vec3(.97,.42,.094),rim*dash*.83);
    `).replace('#include <roughnessmap_fragment>',`
       float roughnessFactor=clamp(.8+.39*(grain-.5)-wet*.53,.16,1.);
    `).replace('#include <normal_fragment_maps>',`
       #include <normal_fragment_maps>
       vec2 dh=vec2(dFdx(silt),dFdy(silt));
       normal=normalize(normal+vec3(dh*.42,0.)*(1.-.78*wet));
    `).replace('#include <emissivemap_fragment>',`
       totalEmissiveRadiance+=vec3(.91,.24,.02)*rim*dash;
    `)
 };
 const mesh=new T.Mesh(ground,mat);mesh.receiveShadow=true;root.add(mesh)
}
