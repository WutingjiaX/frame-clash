import {T,V,sat,TAU,rng,group,smoothstep} from './common.js';

// Open shock surface in the flight frame. Bow, skirt and turbulent wake have
// different radii. Flowing noise breaks the leeward edge into hot filaments.
function shock(noise){
 const mat=new T.ShaderMaterial({
   uniforms:{map0:{value:noise},power:{value:0},film:{value:0},t:{value:0},bank:{value:0},cabin:{value:0}},
   transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.NormalBlending,toneMapped:false,
   vertexShader:`
    uniform float power,t,bank;
    varying vec2 v;
    varying float rim;
    void main(){
       v=uv;
       float phi=uv.x*6.28318531,u=uv.y;
       vec2 radial=vec2(cos(phi),sin(phi));
       float radius=5.94*sqrt(1.-exp(-u*12.))+u*2.72;
       float ripple=sin(phi*7.+u*9.-t*8.)+.65*sin(phi*13.+t*14.-u*32.);
       radius+=power*ripple*u*.52;
       vec3 p=vec3(radius*radial,26.*u-6.3);
       p.x+=u*u*bank*3.31;
       vec4 view=modelViewMatrix*vec4(p,1.);
       vec3 normal=vec3(radial,mix(-1.43,-.136,smoothstep(.02,.22,u)));
       rim=pow(clamp(1.-abs(dot(normalize(normalMatrix*normal),normalize(view.xyz))),0.,1.),2.);
       gl_Position=projectionMatrix*view;
    }`,
   fragmentShader:`
    uniform sampler2D map0;
    uniform float power,film,t,cabin;
    varying float rim;
    varying vec2 v;
    float n(vec2 p){
       vec2 f=fract(p);
       return texture2D(map0,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r;
    }
    void main(){
       float u=v.y;
       vec2 p=vec2(v.x*127.,u*5.2-t*4.26);
       float streak=.53*n(p)+.26*n(p*2.1)+.15*n(p*4.6)+.06*n(p*9.);
       float edge=1.-smoothstep(.124,.782,u+.69*(.5-streak));
       float ridge=exp(-abs(u-.189)*33.);
       float skin=smoothstep(.017,.172,u)*(1.-smoothstep(.176,.45,u));
       float curl=smoothstep(.29,.85,streak);
       float sparks=smoothstep(.69,.85,streak)*pow(1.-u,2.);
       float light=power*edge*(.118*skin+rim*.81+ridge*.26+curl*curl*.89+sparks*1.88);
       vec3 shield=vec3(.093,.644,1.3)*film*(.38*skin*rim+.26*ridge+skin*sparks)*(.45+.7*power);
       float fire=smoothstep(.015,1.,light);
       float clear=mix(1.,.53,film*smoothstep(.25,.55,u)*(1.-rim));
       float opacity=clear*mix(1.,.32,cabin)*clamp(light*1.21+shield.b*.61,0.,.97);
       vec3 c=mix(vec3(.27,.009,.002),vec3(1.73,.185,.004),smoothstep(.08,.61,fire));
       c=mix(c,vec3(3.1,1.17,.071),smoothstep(.44,1.,fire)*(.63+.37*curl));
       c=mix(c,vec3(.047,.745,1.48),smoothstep(.09,.64,shield.b)*(.62-power*.29));
       gl_FragColor=vec4(c,opacity);
       #include <colorspace_fragment>
    }`
 });
 mat.forceSinglePass=true;
 const mesh=new T.Mesh(new T.PlaneGeometry(1,1,112,46),mat);
 mesh.frustumCulled=false;mesh.renderOrder=7;
 return mesh
}

// A second surface sits inside the shock. The rolled lip travels from the
// windward nose towards the shoulders, then the foil ripples under load.
function blanket(uniforms){
 const mat=new T.ShaderMaterial({
   uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
   vertexShader:`
    uniform float t,power,film,bank;
    varying vec2 v;
    varying float fresnel;
    void main(){
       float phi=uv.x*6.28318531,u=uv.y*film;
       vec2 radial=vec2(cos(phi),sin(phi));
       float wave=sin(phi*16.+u*1.2)+sin(phi*5.+u*11.-t*9.)*.45;
       float r=(5.26+u*.82+wave*(.08+power*.041))*sqrt(1.-exp(-u*6.8));
       vec3 p=vec3(r*radial,10.6*u-5.77+.074*wave);
       p.x+=bank*u*u*.56;
       vec4 view=modelViewMatrix*vec4(p,1.);
       vec3 N=normalize(normalMatrix*vec3(radial,-.11-2.2*exp(-u*6.)+.09*wave));
       fresnel=pow(1.-abs(dot(N,normalize(view.xyz))),2.);
       v=uv;
       gl_Position=projectionMatrix*view;
    }`,
   fragmentShader:`
    uniform float film,t,cabin;
    varying vec2 v;
    varying float fresnel;
    void main(){
       float u=v.y,wave=u*film*14.+.3*sin(v.x*18.84956)-t*3.5;
       float reflection=.56+.44*sin(wave);
       float seams=1.-smoothstep(.475,.5,abs(fract(16.*v.x+.024*sin(wave))-.5));
       float glow=exp(-24.*(1.-u));
       float lip=smoothstep(.985,1.,u);
       float ribs=smoothstep(.78,.98,sin(100.53096*v.x+.14*u));
       float strength=.061+.42*fresnel+.43*glow+.38*lip+
          (.13*(1.-seams)+.05*ribs+.05*reflection)*smoothstep(.06,.4,u);
       vec3 c=mix(vec3(.011,.149,.34),vec3(.015,.739,1.44),reflection*.51+fresnel*.38+glow*.52);
       c+=vec3(.61,.86,1.1)*(lip+.44*(1.-seams))*smoothstep(.2,.6,u);
       gl_FragColor=vec4(c,clamp(strength*film,0.,.96)*(1.-cabin));
       #include <colorspace_fragment>
    }`
 });
 mat.forceSinglePass=true;
 const cloth=new T.Mesh(new T.PlaneGeometry(1,1,112,40),mat);
 cloth.frustumCulled=false;cloth.renderOrder=8;
 return cloth
}

export class EntryWake{
 constructor(parent,noise){
    this.root=group(parent);this.mesh=shock(noise);
    this.cloth=blanket(this.mesh.material.uniforms);
    this.root.add(this.mesh,this.cloth);
    this.light=new T.PointLight(0xff6026,0,23,1.65);
    this.root.add(this.light);this.light.position.set(-2,-1,-4.9);
    this.axis=V(0,0,1);this.tail=V();
    this.soundAt=0;this.sirenAt=0;
    const rand=rng(7019);
    this.lines=Array.from({length:430},(_,i)=>({offset:rand(),angle:rand()*TAU,
       radius:i<170?4.81+rand()*1.61:9+rand()*39,length:.26+rand()**3*6,rate:1+rand()*.86}))
 }
 draw(app,s,dt){
    const e=s.entry,p=s.player,fx=app.fx,t=s.t,audio=app.audio;
    const hot=sat(e.flux*1.34),cold=1-smoothstep(e.altitude,25,48);
    const k=e.solo?smoothstep(e.altitude,3,12):0;
    const cabin=app.cockpit.active;
    this.root.visible=!e.ground&&(hot>.005||e.film>.02||k>0);
    if(!this.root.visible)return;
    this.root.position.copy(p.p);this.root.position.y+=4.46;
    this.tail.set(e.cross*.108,.871,-.53).normalize();
    this.root.quaternion.setFromUnitVectors(this.axis,this.tail);
    this.root.scale.setScalar(p.nodes||p.st.pt30?1.14:1);
    this.light.intensity=hot*(201+36*Math.sin(t*39));
    const u=this.mesh.material.uniforms;
    u.t.value=t;u.power.value=hot;u.bank.value=e.cross;u.film.value=e.film*(1-cold);u.cabin.value=cabin?1:0;
    this.cloth.visible=u.film.value>.02&&!cabin;
    if(u.film.value>.98&&!this.sealed){
       this.sealed=true;
       if(audio.playing&&dt>0){
          audio.pulse('noise',5110,455,.56,.089);
          audio.pulse('sine',522,1044,.21,.054);
          audio.pulse('sine',1318,1318,.36,.033,.12)
       }
    }else if(u.film.value<.26)this.sealed=false;
    this.root.updateMatrixWorld();
    const count=[148,294,430][app.s.quality],m=this.root.matrixWorld;
    const camera=app.camera;
    fx.cameraQ.copy(camera.quaternion);
    const head=V(),end=V(),white=0xd3ecff;
    for(let i=0;i<count;i++){
       const l=this.lines[i],near=i<170;
       const age=(l.offset+t*l.rate*(near?1.49:.87))%1;
       const radius=l.radius+(near?age*(age*4+1.29):0);
       const z=near?age*30-5.5:age*84-41;
       const angle=l.angle+.08*Math.sin(age*6+l.angle*6);
       head.set(Math.cos(angle)*radius,Math.sin(angle)*radius,z).applyMatrix4(m);
       end.copy(head).addScaledVector(this.tail,l.length*(.52+age*.61));
       const strength=(1-Math.abs(2*age-1)**3)*(near?hot:hot*.62+cold*.37*k);
       if(strength<.057)continue;
       const color=hot<.25?white:i%5===0?0xffeed2:i%2===0?0xff9e31:0xff4a12;
       fx.sparks.segment(head,end,near?.022:.044,color,strength*1.72);
       fx.flares.segment(head,end,near?.056:.089,color,strength*.69);
       if(near&&i%4===0)fx.glow(head,.8,color,strength)
    }
    if(audio.playing&&dt>0&&t>=this.soundAt){
       this.soundAt=t+.23;
       audio.pulse('noise',144+460*hot,127+344*hot,.56,.044+.196*hot,0,e.drift*.24,null,0,.09);
       audio.pulse('noise',1554+1204*hot,2216,.51,.016+.046*hot,.043,-e.drift*.23,null,0,.081);
       audio.pulse('sine',61+14*hot,48,.48,.055+.103*hot,0,0,null,0,.116);
       if(e.heat>=78&&t>=this.sirenAt){
          this.sirenAt=t+.78;
          audio.pulse('triangle',611,922,.24,.069);audio.pulse('triangle',611,922,.22,.069,.32)
       }
    }
 }
}
