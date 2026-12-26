import {T} from './common.js';

// Same planet for the live descent and the chart in the operations room.
// A ray/sphere intersection keeps the limb curved even when the pilot rolls.
export function entrySky(noise){
 const mat=new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,toneMapped:false,
   uniforms:{uNoise:{value:noise},alt:{value:166},clock:{value:0},flow:{value:0},chart:{value:0}},
   vertexShader:`varying vec3 ray;
    void main(){
       ray=position;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
       gl_Position.z=.999995*gl_Position.w;
    }`,
   fragmentShader:`
    uniform sampler2D uNoise;
    uniform float alt,clock,flow,chart;
    varying vec3 ray;
    const mat2 spin=mat2(1.773,1.253,-1.253,1.773);
    float n(vec2 x){
       vec2 i=floor(x),f=fract(x);
       f=f*f*(3.-f*2.);
       return texture2D(uNoise,(i+f+.5)/256.).r;
    }
    float fb(vec2 p){
       float f=.473*n(p);p=spin*p;f+=.274*n(p);p=spin*p;
       f+=.141*n(p);p=spin*p;f+=.072*n(p);p=spin*p;
       f+=.04*n(p);return f;
    }
    float star(vec2 uv,float f,float gain){
       vec2 t=uv*f;
       return exp(-length(fract(t)-.5)*gain)*smoothstep(.981,1.,texture2D(uNoise,(floor(t)+.5)/256.).r);
    }
    vec3 sea(vec3 rd,vec3 nadir,float h,float hit,float limb,float sunSpread,float q){
       vec3 norm=normalize(rd*(hit-sqrt(max(0.,hit*hit-limb*limb)))-nadir);
       vec3 ex=normalize(cross(nadir,vec3(0.,0.,1.)));
       vec3 ez=cross(ex,nadir);
       vec2 p=vec2(dot(norm,ex),dot(norm,ez))*mix(20.,6.,q);
       p.y+=min(2.,clock*.011)+flow*.48;
       float coast=fb(p*1.68+3.*fb(p*.69))+.036*n(p*205.);
       float land=smoothstep(.515,.569,coast);
       float shallows=smoothstep(.42,.54,coast);
       vec3 ocean=mix(vec3(.003,.039,.113),vec3(.007,.125,.195),shallows);
       vec3 terrain=mix(vec3(.047,.104,.075),vec3(.262,.176,.106),smoothstep(.48,.87,coast));
       vec3 ground=mix(ocean,terrain,land);
       float cities=pow(n(p*293.),5.)*smoothstep(.57,.785,fb(p*42.))*(1.-smoothstep(.008,.166,abs(coast-.546)));
       vec2 advection=vec2(fb(p*1.3),fb(5.52-p*1.96));
       vec2 vortex=p-vec2(-.16,1.68);
       vec2 cloudP=p+advection*.94+vec2(-vortex.y,vortex.x)*exp(-length(vortex)*.96)*3.8;
       float mass=fb(cloudP*vec2(3.5,8.45)+.1);
       float detail=fb(p*vec2(56.,101.)+advection*6.);
       float fine=fb(p*vec2(285.,510.)+detail);
       float cloud=smoothstep(.405,.746,mass*.77+detail*.21+fine*.12);
       vec3 top=vec3(.53,.675,.865)*(.57+detail*.36+fine*.59);
       vec3 day=mix(ground*(1.-cloud*.76),top,cloud);
       float exposure=smoothstep(-.61,.69,.19+rd.x*.94+.55*rd.z-.42*chart);
       vec3 dark=vec3(.003,.008,.031)+day*vec3(.037,.053,.11)+cities*vec3(1.66,.718,.195)*(1.-.76*cloud);
       vec3 lit=mix(dark,day,exposure*exposure);
       lit+=vec3(.012,.088,.31)*exp(-h*7.)*(1.+exposure);
       lit+=vec3(.22,.135,.056)*exp(-h*15.-sunSpread*1.7);
       return lit;
    }
    void main(){
       vec3 rd=normalize(ray);
       float q=smoothstep(19.,165.,alt);
       vec3 nadir=normalize(vec3(mix(-.02,.16,q),-1.,mix(.13,.39,q)));
       float limb=mix(.057,.505,q),hit=dot(rd,nadir),h=hit-limb;
       float airmass=1.-smoothstep(20.,112.,alt);
       float light=mix(-.53,.228,chart);
       vec3 sun=normalize(vec3(light,.032-.09*chart,1.));
       float d=length(rd-sun),glint=exp(-d*5.);
       vec2 coord=vec2(atan(rd.x,rd.z),asin(clamp(rd.y,-1.,1.)));
       float filaments=exp(-abs(rd.y+.41*rd.x-.16)*3.);
       float dust=fb(coord*vec2(3.,8.)+3.);
       vec3 night=vec3(.00085,.0021,.0076)+vec3(.068,.123,.27)*pow(dust,3.1)*filaments;
       night+=vec3(.76,.91,1.)*(star(coord,242.,14.)*3.7+star(coord,98.,9.)*1.75);
       vec3 twilight=mix(vec3(.02,.16,.47),vec3(.19,.51,1.),exp(-abs(h)*9.));
       vec3 col=mix(night,twilight,airmass);
       if(h>0.)col=mix(col,sea(rd,nadir,h,hit,limb,d,q),smoothstep(0.,.011,h));
       float edge=abs(h);
       vec3 blue=mix(vec3(.041,.247,1.),vec3(.387,.804,1.),exp(-edge*108.));
       col+=blue*(.7*exp(-edge*32.)+1.28*exp(-edge*227.))*(1.+.55*glint);
       col+=vec3(.055,.218,.699)*exp(-edge*9.)*(.36+airmass*1.4);
       col+=vec3(.93,.316,.053)*glint*exp(-edge*7.)*1.26;
       col+=vec3(1.,.675,.346)*(.0039/(d*d+.003)+exp(-d*52.)*4.4+4.*(1.-smoothstep(.017,.019,d)));
       if(alt<63.){
          // Two cloud decks cross at different rates. The closest deck
          // completely obscures the surface while ground geometry comes in.
          vec2 uv=rd.xz/(.28+abs(rd.y));
          vec2 p=uv*(1.26+flow*.021)+vec2(.13,flow*.33);
          float field=fb(p);
          float shadow=fb(p*3.+.79*field);
          float billow=fb(p*13.+shadow*2.);
          float cover=smoothstep(.32,.82,.48*field+.32*shadow+.2*billow);
          vec3 vapor=mix(vec3(.235,.365,.542),vec3(1.,.91,.754),cover);
          vapor+=vec3(.32,.28,.206)*(billow-.43)+vec3(.37,.225,.064)*glint;
          float haze=1.-smoothstep(2.,18.,alt);
          float layer=(1.-smoothstep(14.,63.,alt))*smoothstep(-.13,.19,-rd.y+cover*.24);
          col=mix(col,vapor,max(haze,layer));
       }
       float heatBand=(1.-smoothstep(71.,112.,alt))*smoothstep(31.,58.,alt);
       col*=mix(vec3(.76,.81,.93),vec3(.54,.31,.28),heatBand)*(1.-chart)+vec3(chart);
       gl_FragColor=vec4(mix(col,pow(col,vec3(1.27))*.69,chart),1.);
       #include <colorspace_fragment>
    }`
 });
 const sky=new T.Mesh(new T.SphereGeometry(1000,48,24),mat);
 sky.renderOrder=-12;sky.frustumCulled=false;
 return sky
}
