export const orbitSky = `
 uniform bool uEarthOrbit;
 vec3 earthOrbit(vec3 rd,vec3 c){
   vec3 earth=normalize(vec3(.26,-1.,.505));
   float dotP=dot(rd,earth);
   float h=dotP-.625;
   float day=clamp(.55-.78*rd.x+.18*rd.z,0.,1.);
   c+=vec3(.065,.34,1.)*exp(-abs(h)*25.)*(.35+day);
   c+=vec3(.54,.8,1.)*exp(-abs(h)*178.)*(.2+day)*1.6;
   if(h>0.){
     vec3 normal=normalize(rd*(dotP-sqrt(max(0.,dotP*dotP-.390625)))-earth);
     vec2 uv=vec2(dot(normal,vec3(.968,.252,0.)),dot(normal,vec3(-.11,.43,.897)));
     float land=fb(uv*8.+fb(uv*3.)*3.);
     vec2 wind=uv*vec2(11.,28.)+vec2(.008,-.003)*uTime+1.9*fb(uv*6.);
     float storm=fb(wind);
     float fine=uLean?storm:fb(uv*vec2(48.,97.)+storm*4.+vec2(.021,-.008)*uTime);
     vec3 sea=mix(vec3(.007,.044,.18),vec3(.037,.19,.29),smoothstep(.47,.55,land));
     vec3 continent=mix(sea,vec3(.07,.15,.145),smoothstep(.52,.58,land));
     float clouds=smoothstep(.405,.68,storm*.7+fine*.3);
     float incidence=max(0.,dot(normal,sunDir));
     if(!uLean){
        // A separate, sunward offset sample casts the cloud layer onto the ocean.
        vec2 toLight=vec2(dot(sunDir,vec3(.968,.252,0.)),dot(sunDir,vec3(-.11,.43,.897)));
        float shade=fb(wind+toLight*vec2(.096,.22));
        float seaGlint=max(0.,dot(reflect(rd,normal),sunDir));
        continent+=vec3(1.,.78,.51)*(.29*pow(seaGlint,12.)+1.71*pow(seaGlint,138.))*(1.-smoothstep(.47,.54,land));
        continent*=1.-.49*smoothstep(.42,.62,shade);
        fine=clamp(fine+(storm-shade)*1.24,0.,1.);
     }
     vec3 lit=mix(continent,vec3(.67,.84,1.)*(.45+.88*fine),clouds);
     lit+=vec3(.021,.11,.29)*(1.-incidence)*exp(-h*14.);
     float city=smoothstep(.69,.84,n(uv*525.))*smoothstep(.55,.74,fine)*(1.-smoothstep(.025,.10,abs(land-.56)));
     vec3 night=vec3(.005,.011,.044)+city*vec3(1.,.46,.08)*1.55+clouds*vec3(.016,.021,.06);
     vec3 surface=mix(night,lit,smoothstep(.19,.83,day))*.72;
     surface+=vec3(.42,.144,.045)*exp(-abs(day-.29)*15.)*(.22+.78*clouds);
     c=mix(c,surface+vec3(.01,.06,.23)*exp(-h*9.),smoothstep(0.,.029,h));
   }
   float r=length(rd-sunDir);
   return c+vec3(1.,.66,.36)*(.012/(.013+r*r)+3.*exp(-r*45.)+6.*(1.-smoothstep(.024,.026,r)));
 }
 vec3 space(vec3 rd){
   vec2 st=vec2(rd.x+.38*rd.z,rd.y-.13*rd.z);
   float band=rd.y+.32*rd.x-.16*rd.z;
   float dust=fb(st*vec2(3.,7.)+1.3);
   float cloud=uLean?dust:fb(st*vec2(5.,13.)+dust*2.8);
   float veil=exp(-abs(band+dust*.32-.18)*5.2);
   vec3 c=vec3(.0015,.003,.007)+mix(vec3(.018,.046,.064),vec3(.078,.055,.073),dust)*veil*pow(cloud*1.16,3.);
   if(uEarthOrbit){
      c=vec3(.0008,.0022,.009)+mix(vec3(.026,.075,.19),vec3(.155,.054,.18),dust)*veil*pow(cloud*1.28,3.);
      c+=vec3(.022,.08,.18)*pow(cloud,3.);
   }
   for(int j=0;j<3;j++){
      vec3 proj=j==0?rd.xyz:j==1?rd.zyx:rd.xzy;
      vec2 p=proj.xy*(j==0?236.:j==1?158.:190.);
      float visibility=smoothstep(.38,.78,abs(proj.z));
      float b=texture2D(uNoise,(floor(p)+.5)/256.).r;
      float d=length(fract(p)-.5);
      c+=visibility*vec3(.76,.87,1.)*smoothstep(.977,1.,b)*exp(-d*(j==0?13.:14.))*(j==0?2.1:3.4);
   }
   if(uEarthOrbit)return earthOrbit(rd,c);
   vec3 planet=normalize(vec3(.94,-.15,.27))*1.36;
   vec3 axis=normalize(vec3(.63,.74,-.24)),sun=sunDir;
   float radius=.43,along=dot(planet,rd),disc=radius*radius-dot(planet,planet)+along*along;
   float nearHit=along-sqrt(max(0.,disc));
   bool globe=along>0.&&disc>0.;
   if(along>0.)c+=vec3(.57,.29,.119)*exp(-abs(disc)*188.)*.58;
   if(globe){
     vec3 normal=normalize(rd*nearHit-planet);
     float lat=dot(normal,axis),lon=dot(normal,vec3(.26,.34,.89));
     vec2 uv=vec2(lon*3.,lat*10.);
     float warp=uLean?n(uv*.67):fb(uv*.67);
     float eddy=fb(uv+warp*1.7),wisps=uLean?eddy:fb(uv*vec2(1.8,3.8)+eddy*3.);
     float belt=sin(lat*24.+eddy*3.+.48*sin(lat*45.));
     float turbulence=uLean?wisps:n(vec2(lon*21.,lat*140.)+eddy*3.+warp*4.);
     belt+=.15*(turbulence-.5)+.09*sin(lat*124.+wisps*7.);
     vec3 gas=mix(vec3(.206,.097,.052),vec3(.79,.61,.39),smoothstep(-.76,.78,belt));
     gas=mix(gas,vec3(.29,.35,.36),smoothstep(.52,.87,cos(lat*14.+.65+eddy))*.67);
     gas*=.73+.38*wisps+.075*sin(114.*lat+eddy*6.);
     float lit=smoothstep(-.16,.94,dot(normal,sun));
     // Intersect the light ray with the same tilted ring plane as the sky.
     float slope=dot(sun,axis);
     if(abs(slope)>.002&&lat*slope<0.){
        float shadowRadius=length(normal-sun*(lat/slope));
        float shade=smoothstep(1.12,1.28,shadowRadius)*(1.-smoothstep(1.86,1.98,shadowRadius));
        lit*=1.-shade*(.22+.46*smoothstep(.01,.056,abs(shadowRadius-1.64)));
     }
     vec3 surface=gas*(.045+.78*lit)+vec3(.017,.023,.031)*(1.-lit);
     c=mix(c,surface+vec3(.46,.32,.20)*exp(-disc*76.),smoothstep(0.,.0012,disc));
   }
   float angle=dot(rd,axis);
   if(abs(angle)>.005){
     float reach=dot(planet,axis)/angle;
     if(reach>0.&&(!globe||reach<nearHit)){
       vec3 offset=rd*reach-planet;float span=length(offset)/radius;
       float annulus=smoothstep(1.18,1.24,span)*(1.-smoothstep(1.88,1.94,span));
       if(annulus>.001){
         float grain=n(vec2(span*74.,6.));float gap=smoothstep(.014,.031,abs(span-1.64));
         float ridges=.5+.5*cos(span*143.);float stripes=.55+.27*grain+.16*ridges;
         float shade=dot(offset,sun)<0.?smoothstep(.88,1.04,length(cross(offset,sun))/radius):1.;
         vec3 ring=mix(vec3(.23,.21,.18),vec3(.88,.73,.51),grain)*(.22+.62*shade);
         c=mix(c,ring,annulus*stripes*gap);
       }
     }
   }
   float r=length(rd-sun);
   c+=vec3(1.,.75,.47)*(.003/(.018+r*r)+1.3*exp(-r*52.)+2.2*(1.-smoothstep(.018,.021,r)));
   return c;
 }`;
