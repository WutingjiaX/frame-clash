import * as T from 'three';

// Generate coverage and view-angle information only while the Bio-Sensor is active.
// Mip levels give the outer light a soft falloff without blurring the model itself.
export function sensor(renderer, scene, camera) {
  const mask = new T.WebGLRenderTarget(1, 1, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  const rim = new T.ShaderMaterial({
    vertexShader: `varying vec3 vNormal;
      void main(){
        vNormal = normalMatrix * normal;
        gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `varying vec3 vNormal;
      void main(){
        float edge = 1. - abs(normalize(vNormal).z);
        gl_FragColor=vec4(1.,edge*edge,0.,1.);
      }`
  });
  const fx = new T.Scene();
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const time = { value: 0 },
    scale = { value: 0 };
  const overlay = new T.ShaderMaterial({
    uniforms: { stencilMap: { value: mask.texture }, time, scale },
    depthTest: false,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
    vertexShader: `varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D stencilMap;
      uniform float time,scale;
      float blur(float level,vec2 pos){
        return textureLod(stencilMap,pos,max(0.,level+scale)).r;
      }
      void main(){
        vec2 m=textureLod(stencilMap,st,0.).rg;
        float pulse=sin(time*3.6);
        float wave=sin(st.y*47.-time*5.+2.*sin(st.x*50.));
        vec2 drift=vec2(.004*sin(st.y*56.-time*4.),-.011-.005*wave);
        float nearEdge=blur(1.7,st);
        float mid=blur(3.6,st+drift*.17);
        float farEdge=blur(5.3,st+drift);
        float core=abs(m.r-nearEdge);
        float plume=blur(5.9,st+drift*vec2(1.4,3.2));
        // Pale pink at the outline, fading to violet outside. Retain the painted armour.
        float aura=(.54*nearEdge+.78*mid+.8*farEdge+.58*plume)*(.9+.14*pulse+.12*wave);
        float reflected=.025+.12*m.g+.14*(1.-mid)+.55*core;
        float alpha=mix(min(aura,.86),min(reflected,.46),m.r);
        vec3 color=mix(vec3(.76,.32,.94),vec3(1.,.48,.75),smoothstep(.05,.62,aura));
        color=mix(color,vec3(1.,.90,.97),smoothstep(.04,.55,core+.13*nearEdge));
        gl_FragColor=vec4(color,alpha);
      }`
  });
  fx.add(new T.Mesh(new T.PlaneGeometry(2, 2), overlay));
  return {
    resize() {
      const { width, height } = renderer.domElement;
      mask.setSize(width, height);
      scale.value = Math.log2(height / 960);
    },
    render(active) {
      renderer.render(scene, camera);
      if (!active) return;
      time.value = performance.now() * 0.001;
      const target = renderer.getRenderTarget(),
        material = scene.overrideMaterial,
        clear = renderer.autoClear;
      scene.overrideMaterial = rim;
      renderer.setRenderTarget(mask);
      renderer.render(scene, camera);
      scene.overrideMaterial = material;
      renderer.setRenderTarget(target);
      renderer.autoClear = false;
      renderer.render(fx, ortho);
      renderer.autoClear = clear;
    }
  };
}
