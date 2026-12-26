import {T,V,rng} from './common.js';
import {library} from './foundry.js';

// A small tiling material sample. Mipmapped in local space so the brushed
// grain, scratches and suit weave do not crawl with subpixel head travel.
function grain(){
   const random=rng(17591),n=256,data=new Uint8Array(n*n*4);
   for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=4*(y*n+x);
      data[i]=random()*255;data[i+1]=0;
      data[i+2]=((x+y)%4===0?220:65)+random()*26;
      data[i+3]=random()*255
   }
   for(let j=0;j<190;j++){
      const x=random()*n,y=random()*n,slope=(random()-.5)*.65,length=3+random()**3*76;
      const height=40+random()*215;
      for(let k=0;k<length;k++){
         if(random()<.161)continue;
         const X=Math.floor(x+k)%n,Y=Math.floor(y+k*slope+n)%n;
         data[4*(Y*n+X)+1]=height*Math.sin(k/length*Math.PI)
      }
   }
   const tex=new T.DataTexture(data,n,n);
   tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;
   tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
   tex.needsUpdate=true;return tex
}

// Extend the ventral feed over the opaque station during a deep glance.
// The same screen-space scan clears hull, pilot and instrument fragments,
// preserving their shared depth relationships at every intermediate angle.
const scan=`
uniform vec2 ventral;
float scanLine(){
   if(ventral.x<=0.)return 0.;
   float d=1.014-gl_FragCoord.y*ventral.y-1.028*ventral.x;
   if(d<0.)discard;
   return 1.-smoothstep(0.,.007,d);
}`;

export function flightDeck(){
   return new T.ShaderMaterial({
      uniforms:{ventral:{value:new T.Vector2()},cell:{value:new T.Matrix4()},grain:{value:grain()},sun:{value:V()},spill:{value:V()},
         lightPos:{value:[V(),V()]},radiance:{value:[V(),V()]},
         beam:{value:V()},side:{value:0},horizon:{value:0},fire:{value:0},alarm:{value:0},orbit:{value:0}},
      toneMapped:false,vertexColors:true,
      vertexShader:`
        uniform mat4 cell;
        attribute vec4 finish;
        varying vec4 surface;
        varying vec3 albedo, N, eye, origin, local;
        void main(){
           albedo=color; surface=finish;
           // Keep the light field anchored in the cabin when the head turns.
           N=mat3(cell)*((normalMatrix*normal)*mat3(viewMatrix));
           vec4 p=modelViewMatrix*vec4(position,1.);
           origin=(cell*modelMatrix*vec4(position,1.)).xyz;
           eye=(cell*vec4(cameraPosition,1.)).xyz-origin;
           local=position;
           gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        ${scan}
        uniform vec3 sun,spill,beam,lightPos[2],radiance[2];
        uniform sampler2D grain;
        uniform float side,fire,alarm,horizon,orbit;
        varying vec4 surface;
        varying vec3 albedo,N,eye,origin,local;
        void main(){
           float scanGlow=scanLine();
           float rough=surface.x,metal=surface.y,ao=.12+.88*surface.w;
           vec2 uv=(local.xy+local.z*vec2(.47,.83))*4.2;
           vec4 detail=texture2D(grain,uv);
           float folds=texture2D(grain,uv*.058).r;
           float cloth=smoothstep(.61,.81,rough);
           float scratch=detail.g*smoothstep(.22,.51,metal);
           vec3 n=normalize(N+(detail.rba-.5)*(.028+.158*cloth));
           vec3 v=normalize(eye),r=reflect(-v,n);
           float fresnel=pow(1.-clamp(dot(v,n),0.,1.),4.);
           float sky=smoothstep(-.25,.74,r.y+horizon*.2);
           vec3 l=mix(vec3(.36,.45,.52),vec3(.16,.225,.34),orbit);
           vec3 key=mix(vec3(1.,.91,.76),vec3(.64,.8,1.),orbit);
           float direct=max(0.,dot(n,sun));
           float window=max(0.,dot(n,normalize(vec3(-origin.x,.32,-.92))));
           float below=smoothstep(-.63,-.18,origin.y);
           vec3 top=mix(vec3(.94,.97,1.05),vec3(.46,.63,1.),orbit);
           vec3 tint=albedo*(.71+detail.r*.28+folds*.23+cloth*(detail.b-.5)*.74);
           vec3 lit=tint*(l*(.39+.61*below)+key*direct*.48+top*window*.79);
           float bevel=pow(max(0.,dot(r,sun)),mix(138.,18.,rough));
           vec3 spec=mix(vec3(.041),tint,metal)*(.12+sky*.62);
           spec+=key*bevel*mix(.69,.025,rough);
           spec+=vec3(.31,.48,.58)*fresnel*(.22+.69*sky)*(.18+.82*metal);
           spec+=vec3(.12,.146,.16)*scratch*(.24+bevel+sky*.42);
           vec3 paint=(lit+spec)*ao;
           // Bounce off the instrument lights and the spherical display.
           float panel=exp(-6.*length(origin.yz-vec2(-.34,-.7)));
           paint+=vec3(.002,.048,.066)*panel*ao*(.19+max(0.,-n.y));
           paint+=vec3(.015,.075,.073)*exp(-17.*length(vec2(abs(origin.x)-.51,origin.y-.48)));
           float lighting=clamp(dot(beam,normalize(vec3(origin.xy,-.5))),0.,1.);
           float rim=pow(max(0.,dot(r,beam)),10.);
           paint+=spill*ao*(.045+.28*lighting*lighting+.34*rim);
           // The brightest two live muzzle or impact lights also strike
           // the inner edges, display bezels, gloves and instrument cowlings.
           for(int j=0;j<2;j++){
              vec3 wi=lightPos[j]-origin;
              float d2=dot(wi,wi);
              vec3 L=wi*inversesqrt(max(.0001,d2));
              float bounce=max(0.,dot(n,L));
              float glint=pow(max(0.,dot(r,L)),mix(62.,7.,rough));
              float fall=1./(1.+d2*.025);
              paint+=radiance[j]*ao*fall*(.026+(.13+tint*1.8)*bounce+
                   glint*(.48+.75*metal)+.088*fresnel);
           }
           float hit=clamp(1.+origin.x*side,.12,1.7);
           paint+=(.085+.5*max(0.,-n.z)+.2*sky)*ao*(vec3(.21,.56,.97)*fire+vec3(.79,.064,.014)*alarm*hit);
           paint+=albedo*surface.z*1.05;
           gl_FragColor=vec4(paint+vec3(.033,.58,.76)*scanGlow,1.);
           #include <colorspace_fragment>
        }`
   })
}

// Live surfaces attached to the seat and to the display.
export function instrumentInk(map,alpha=1){
   return new T.ShaderMaterial({
      uniforms:{ventral:{value:new T.Vector2()},ink:{value:map},opacity:{value:alpha}},toneMapped:false,
      transparent:alpha<1,depthWrite:alpha===1,
      vertexShader:`
         varying vec2 coord;
         void main(){
            coord=uv;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
         }`,
      fragmentShader:`
         varying vec2 coord;
         ${scan}
         uniform sampler2D ink;
         uniform float opacity;
         void main(){
            float scanGlow=scanLine();
            gl_FragColor=texture2D(ink,coord)*vec4(1.,1.,1.,opacity);
            gl_FragColor.rgb+=vec3(.033,.58,.76)*scanGlow;
            #include <colorspace_fragment>
         }`
   })
}

// A single static set of markings for the trays, switches
// and centre pedestal. Coordinates, orientation and print area come from
// Blender. Both eyes and lettering see the very same depth buffer.
export function stencils(cell){
   const nodes=[...library('cockpit').nodes].filter(([id])=>id.startsWith('Print'));
   const sheet=document.createElement('canvas'),w=1024,h=72;
   sheet.width=w;sheet.height=h*nodes.length;
   const c=sheet.getContext('2d'),pos=[],uv=[],indices=[];
   c.textBaseline='middle';c.textAlign='center';
   for(const [i,[key,{position,quaternion,scale}]] of nodes.entries()){
      const name=key.slice(5),left=name.startsWith('L');
      c.save();c.translate(0,i*h);
      const safe=name.endsWith('Safe');
      const stripe=name==='Breaker'?['BUS','HYD','PWR','GEN','FCS','APU','OXY','AUX']:
         name==='Power'?['EMERGENCY   /   MAIN BUS']:
         safe?[left?'CUTOFF':'JETTISON']:[left?'THRUST':'SELECT'];
      const n=stripe.length;
      c.scale(1,h*scale.x/(scale.y*w));
      const tall=w*scale.y/scale.x;
      c.fillStyle=safe?'#230e06':name==='Power'?'#ffd193':'#c1cfd2';
      c.font=(safe?'900 ':'700 ')+(tall*.74)+'px Arial, sans-serif';
      for(let k=0;k<n;k++){
         const x=w*(k+.5)/n;
         c.fillText(stripe[k],x,tall*.536,w/n*.82);
         if(n>=5&&k>0)c.fillRect(x-w/(2*n),tall*.22,2,tall*.55)
      }
      if(n===1&&!safe){
         for(const x of [.025,.912])c.fillRect(x*w,tall*.46,.061*w,tall*.072)
      }
      c.restore();
      for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
         const p=V(x-.5,y-.5,0).multiply(scale).applyQuaternion(quaternion).add(position);
         pos.push(p.x,p.y,p.z);uv.push(x,1-(i+1-y)/nodes.length)
      }
      const k=i*4;indices.push(k,k+1,k+2,k+2,k+3,k)
   }
   const geometry=new T.BufferGeometry(),texture=new T.CanvasTexture(sheet);
   geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   geometry.setIndex(indices);
   texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
   const print=new T.Mesh(geometry,instrumentInk(texture,.83));
   print.name='Panel legends';cell.add(print)
}
