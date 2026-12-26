import {T,V,rng} from './common.js';

// Low deck reflection. The reflected camera clips everything below the water film.
export class DeckMirror{
 constructor(){
    this.rt=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType});
    this.cam=new T.PerspectiveCamera();this.transform=new T.Matrix4();
    this.uniforms={deckMirror:{value:this.rt.texture},deckMatrix:{value:this.transform},deckWet:{value:0}}
 }
 refresh(cam,level){
    if(!level||!this.uniforms.deckWet.value||!this.lastPosition||this.cool<=0)return true;
    // Reuse only the last reflected view-projection. Never reproject an old
    // texture through a new camera, even for a rapidly moving pilot.
    if(this.lastPosition.distanceToSquared(cam.position)>1||
       Math.abs(this.lastRotation.dot(cam.quaternion))<.9998)return true;
    this.cool--;return false
 }
 draw(r,scene,cam,q,refresh=true,scale=1){
    const u=this.uniforms;
    if(q&&!refresh&&cam.position.y>=.2)return;
    u.deckWet.value=0;
    if(!q||cam.position.y<.2||!r.extensions.has('EXT_color_buffer_float'))return;
    this.cool=scale>.85?1:2;
    (this.lastPosition??=V()).copy(cam.position);
    (this.lastRotation??=new T.Quaternion()).copy(cam.quaternion);
    const c=this.cam;
    c.position.copy(cam.position);c.position.y*=-1;
    const at=cam.getWorldDirection(V());at.y*=-1;
    c.up.set(0,1,0).applyQuaternion(cam.quaternion);c.up.y*=-1;
    c.lookAt(at.add(c.position));c.updateMatrixWorld();
    c.projectionMatrix.copy(cam.projectionMatrix);
    const plane=new T.Plane(V(0,1,0),-.071).applyMatrix4(c.matrixWorldInverse);
    const v=new T.Vector4(...plane.normal.toArray(),plane.constant);
    const far=new T.Vector4(Math.sign(v.x),Math.sign(v.y),1,1).applyMatrix4(cam.projectionMatrixInverse);
    v.multiplyScalar(2/v.dot(far));
    const e=c.projectionMatrix.elements;
    e[2]=v.x;e[6]=v.y;e[10]=v.z+1;e[14]=v.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.transform.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    const width=Math.max(1,Math.ceil(scale*Math.min(q===1?480:850,r.domElement.width*.46)));
    this.rt.setSize(width,Math.ceil(width/cam.aspect));
    const auto=r.shadowMap.autoUpdate;
    try{
       r.shadowMap.autoUpdate=false;
       this.deck.visible=false;
       r.setRenderTarget(this.rt);r.render(scene,c);
    }finally{r.setRenderTarget(null);r.shadowMap.autoUpdate=auto;this.deck.visible=true}
    u.deckWet.value=1
 }
 dispose(){this.rt.dispose()}
}

export function atmosphere(root,id,clock){
 const rand=rng(870+id),count=id===0?4200:1750;
 const geo=new T.BufferGeometry(),p=[],strength=[];
 for(let i=0;i<count;i++){
   p.push(rand(),rand(),rand());strength.push(rand())
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
 geo.setAttribute('weight',new T.Float32BufferAttribute(strength,1));
 const mat=new T.ShaderMaterial({uniforms:{time:clock},defines:{STAGE:id},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`
    attribute float weight;uniform float time;varying float gain;
    void main(){
      vec3 extent=vec3(96.,57.,96.);
      vec3 wind=vec3(12.,-1.8,1.2);
      #if STAGE==0
        wind=vec3(-6.,-42.,-1.);
      #elif STAGE==2
        wind=vec3(1.2,-.42,-.4);
      #endif
      vec3 local=mod(position*extent+time*wind*(.77+.37*weight)-cameraPosition,extent)-.5*extent;
      vec4 view0=viewMatrix*vec4(local+cameraPosition,1.);
      float dist=length(local);
      gain=(1.-smoothstep(22.,48.,dist))*smoothstep(1.,6.,dist)*(.07+.41*weight);
      gl_Position=projectionMatrix*view0;
      gl_PointSize=clamp((2.+weight*2.)*24./dist,1.,9.);
      #if STAGE==0
        gl_PointSize*=2.4;
      #endif
    }`,
 fragmentShader:`
    varying float gain;
    void main(){
      vec2 p=gl_PointCoord-.5;
      #if STAGE==0
        float line=abs(p.x-.18*p.y);
        float k=(1.-smoothstep(.007,.065,line))*(1.-smoothstep(.17,.5,abs(p.y)));
        gl_FragColor=vec4(.69,.84,1.,gain*k*.43);
      #elif STAGE==1
        gl_FragColor=vec4(1.,.49,.146,gain*(1.-smoothstep(.08,.47,length(p))));
      #else
        gl_FragColor=vec4(.46,.73,1.,gain*(1.-smoothstep(.047,.44,length(p))));
      #endif
      #include <colorspace_fragment>
    }`});
 const particles=new T.Points(geo,mat);particles.frustumCulled=false;particles.renderOrder=6;root.add(particles)
}
