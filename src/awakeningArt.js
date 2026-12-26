import {T,V,UP,sat,TAU,rand} from './common.js';

// One translucent surface for all four wing pairs. Geometry is rebuilt from
// the moving pivots, not the detachable DRAGOON pods or the camera.
function lace(root){
 const geometry=new T.BufferGeometry(),uv=[],indices=[];
 for(let pair=0;pair<4;pair++){
    const i=pair*4;
    uv.push(0,0,1,0,0,1,1,1);
    indices.push(i,i+1,i+2,i+1,i+3,i+2)
 }
 geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(48),3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 const mat=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,
    uniforms:{clock:{value:0},power:{value:0}},
    vertexShader:`varying vec2 st;
       void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;uniform float clock,power;
       float noise(float x){return fract(sin(x*91.321)*931.11);}
       float tooth(float x){
          float i=floor(x);return mix(noise(i),noise(i+1.),fract(x));
       }
       void main(){
          float r=st.y,u=st.x,phase=clock*2.1;
          float v=u+.037*sin(r*5.1-phase+u*2.7)+.011*sin(phase*1.7+r*10.+u*9.);
          float edge=min(u,1.-u);
          float shards=.21*tooth(v*17.)+.11*tooth(v*45.)+.045*tooth(v*98.);
          float tip=.63+shards+.085*cos(v*16.+phase*.6);
          float reach=tip*power;
          float radius=reach-r;
          if(radius<0.)discard;
          float filaments=pow(tooth(v*126.),4.)*(.58+.42*sin(phase*4.-r*29.+v*56.));
          float fringe=pow(.5+.5*cos(61.*v+4.*r-phase),6.);
          float flash=exp(-abs(fract(.78*r-clock*.65+v*.22)-.5)*34.);
          vec3 hue=.54+.45*cos(vec3(3.0,1.4,0.)+r*5.6-3.7+v*2.7+sin(phase+v*8.)*.48);
          vec3 rgb=mix(vec3(.05,.19,.95),vec3(.08,.94,1.),.5+.5*cos(15.*v+phase*.63-r*8.));
          rgb=mix(rgb,hue,.38+fringe*.48);
          rgb=mix(rgb,vec3(.48,.28,1.),.88*exp(-radius*21.));
          rgb=pow(max(rgb,vec3(.0)),vec3(3.4,2.15,1.45))*vec3(.63,.71,1.);
          rgb+=vec3(.09,.49,.98)*(filaments*1.1+fringe*.23+flash*.57);
          rgb+=vec3(1.,.64,.19)*(.83*exp(-r*8.)+.44*exp(-edge*39.));
          float opacity=(.69+.17*filaments+.1*fringe+.1*flash+.18*exp(-radius*21.))*smoothstep(0.,.07,r)*smoothstep(0.,.02,radius);
          gl_FragColor=vec4(rgb,opacity*power);
       }`});
 const mesh=new T.Mesh(geometry,mat);mesh.frustumCulled=false;mesh.renderOrder=3;root.add(mesh);
 return mesh
}
function unfold(fx,rec,t,k){
 const sheet=rec.lace??=lace(fx.root),attr=sheet.geometry.attributes.position;
 sheet.visible=true;sheet.material.uniforms.clock.value=t;sheet.material.uniforms.power.value=k;
 const tips=rec.tips??=Array.from({length:8},()=>V()),base=V();
 for(const [j,{wing,s}] of rec.rig.feathers.entries()){
    const offset=4*Math.floor(j/2)+j%2;
    wing.updateWorldMatrix(true,false);
    base.set(.35*s,0,-.05).applyMatrix4(wing.matrixWorld);
    const tip=tips[j].set(s*(7.35+.25*Math.sin(t*2+j)),0,-1.1).applyMatrix4(wing.matrixWorld);
    attr.setXYZ(offset,base.x,base.y,base.z);attr.setXYZ(offset+2,tip.x,tip.y,tip.z);
    fx.glow(base,2.25,0xffac23,.77*k);
    fx.flares.segment(base,base.clone().lerp(tip,.57*k),.062,0xffcf54,k*.98)
 }
 attr.needsUpdate=true
}

// World-space birth positions keep old sparks behind when the suit boosts.
// Ballistic fall, flicker and the star-shaped highlights run on the GPU.
function swarm(root,gold,n){
 const geo=new T.BufferGeometry();
 const pos=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);
 const vel=new T.BufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage);
 geo.setAttribute('position',pos);geo.setAttribute('velocity',vel);
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:gold?T.AdditiveBlending:T.NormalBlending,
    uniforms:{clock:{value:0},gold:{value:gold?1:0},gain:{value:0}},
    vertexShader:`uniform float clock,gold,gain;attribute vec4 velocity;varying float shine,hot;
       void main(){
          float age=clock-velocity.w;
          hot=fract(abs(velocity.x*13.41+velocity.z*2.9));
          float life=.48+hot*.79;
          float f=age/life;
          vec3 p=position+velocity.xyz*age*(1.-.32*age);
          p.y+=mix(2.65,-4.2,gold)*age*age;
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          float twinkle=pow(.5+.5*cos(clock*16.+hot*69.),6.);
          shine=velocity.w<=0.?0.:gain*(.64+.91*twinkle)*smoothstep(0.,.045,f)*(1.-smoothstep(.35,1.,f));
          gl_PointSize=clamp((43.+66.*hot+twinkle*77.+(1.-gold)*62.)/max(2.,-view.z),1.,15.);
       }`,
    fragmentShader:`uniform float gold;varying float shine,hot;
       void main(){
          vec2 q=abs(gl_PointCoord*2.-1.);
          float r=dot(q,q);
          float s=exp(-r*6.)+.23*exp(-r*2.6)+.5*exp(-q.x*q.y*58.-r*3.);
          vec3 blue=mix(vec3(.015,.045,.78),vec3(.015,.46,1.),pow(hot,3.));
          vec3 amber=mix(vec3(1.,.115,.0),vec3(1.,.50,.002),hot);
          vec3 rgb=mix(blue,amber,gold)+mix(vec3(.17,.65,1.),vec3(.061,.02,0.),gold)*exp(-r*22.);
          gl_FragColor=vec4(rgb,min(1.,shine*s*mix(1.95,1.18,gold)));
       }`});
 const points=new T.Points(geo,mat);points.renderOrder=6;points.frustumCulled=false;root.add(points);
 return {points,pos,vel,index:0,credit:0,n}
}
export function signature(fx,rec,a,t,dt,inside){
 const gold=!!a.st.sf;
 if(!gold&&!a.nodes)return;
 const active=a.awake&&!inside&&!a.dead;
 if(rec.lace)rec.lace.visible=false;
 if(rec.dust)rec.dust.points.visible=!!active;
 if(!active)return;
 const k=sat((12-a.awake)*4.7)*sat(a.awake*3.6);
 if(gold&&rec.rig.feathers)unfold(fx,rec,t,k);
 const size=gold?2210:1040;
 const d=rec.dust??=swarm(fx.root,gold,Math.round(size*(a.isPlayer?1:.44)*[.48,.8,1][fx.quality??1]));
 const u=d.points.material.uniforms;u.clock.value=t;u.gain.value=k;
 d.credit+=d.n*Math.min(dt,.075)*1.26;
 const p=V(),origin=a.p.clone().addScaledVector(UP,5.3);
 while(d.credit>=1){
    d.credit--;
    const j=d.index,angle=Math.random()*TAU,rad=rand(.6,2.3);
    p.copy(origin);
    if(gold&&rec.tips&&Math.random()<.91)p.lerp(rec.tips[j%8],rand(.07,.85));
    else p.y+=rand(-3.9,1.25);
    p.x+=Math.cos(angle)*rad*(gold?.58:1.7);p.z+=Math.sin(angle)*rad*(gold?.58:1.7);
    const x=(p.x-origin.x)*(gold?.92:1.16),z=(p.z-origin.z)*(gold?.92:1.16);
    d.pos.setXYZ(j,p.x,p.y,p.z);
    d.vel.setXYZW(j,x+rand(-3.5,3.5),gold?rand(-4.6,2.6):rand(1.2,8.8),z+rand(-3.5,3.5),t-Math.random()*Math.min(dt,.075));
    d.index=(j+1)%d.n
 }
 d.pos.needsUpdate=d.vel.needsUpdate=true
}
