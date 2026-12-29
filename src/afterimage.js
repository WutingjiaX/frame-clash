import {T,group} from './common.js';

// Freeze the rigid links in world space. Only the transforms and the
// rim shader are owned by this pool, never the original frame's geometry.
export class Afterimages{
 constructor(parent){this.parent=parent;this.pool=[]}
 stamp(rig,actor,offset,life){
    if(!rig?.cradle)return;
    let rec=this.pool.find(r=>!r.root.visible);
    if(!rec){
       if(this.pool.length>=4)rec=this.pool.reduce((a,b)=>a.left<b.left?a:b);
       else{
          const root=group(this.parent);
          const mat=new T.ShaderMaterial({
             transparent:true,depthWrite:false,blending:T.AdditiveBlending,
             uniforms:{tint:{value:new T.Vector3()},alpha:{value:0}},
             vertexShader:`varying float rim;
               void main(){
                  vec4 p=modelViewMatrix*vec4(position,1.);
                  float edge=1.-abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
                  rim=.085+.91*edge*edge;
                  gl_Position=projectionMatrix*p;
               }`,
             fragmentShader:`varying float rim;uniform float alpha;uniform vec3 tint;
               void main(){gl_FragColor=vec4(tint,rim*alpha);}`
          });
          rec={root,mat};this.pool.push(rec)
       }
    }
    const {root,mat}=rec;
    rec.red=!!(actor.st?.sword||actor.st?.unicorn);
    mat.uniforms.tint.value.set(...(rec.red?[1,.009,.023]:[.12,.84,1]));
    root.visible=true;rec.left=rec.life=life;rec.key=actor.key;
    root.position.copy(offset).sub(rig.root.position);root.position.y-=4.1;
    rig.root.updateWorldMatrix(true,true);
    let n=0;
    rig.cradle.traverseVisible(o=>{
       if(!o.isMesh||o.name.startsWith('micro')||o.isSkinnedMesh||o.isInstancedMesh||o.material.transparent||!o.geometry.attributes.normal)return;
       let m=root.children[n++];
       if(!m){m=new T.Mesh(o.geometry,mat);m.matrixAutoUpdate=false;m.renderOrder=2;root.add(m)}
       m.geometry=o.geometry;m.matrix.copy(o.matrixWorld);m.matrixWorldNeedsUpdate=true
    });
    while(root.children.length>n)root.remove(root.children.at(-1))
 }
 update(dt,hidden){
    for(const r of this.pool)if(r.root.visible){
       r.left-=dt;
       if(r.left<=0||r.key===hidden){r.root.visible=false;r.root.clear()}
       else r.mat.uniforms.alpha.value=(r.red?.89:.53)*(r.left/r.life)**1.4
    }
 }
 destroy(){
    for(const {root,mat} of this.pool){root.removeFromParent();root.clear();mat.dispose()}
    this.pool.length=0
 }
}
