import { DataTexture, FloatType, Matrix3, Mesh, MeshDepthMaterial, RGBAFormat, RGBADepthPacking } from 'three';

// A rigid shell has one (and only one) joint per vertex. The palette carries
// the actual world matrix and inverse-transpose normal matrix, including all
// non-uniform armour and weapon scales. Never infer positions from a pose.
const lookup = `
attribute float plateId;
uniform highp sampler2D platePose;
vec3 poseColumn(int col){
 return texelFetch(platePose,ivec2(col,int(plateId)),0).xyz;
}
`;
function materialFor(source, palette, depth = false) {
  const material = depth ? new MeshDepthMaterial({ depthPacking: RGBADepthPacking }) : source.clone();
  material.customProgramCacheKey = () => (depth ? 'plates-shadow' : source.customProgramCacheKey() + '-plates');
  material.onBeforeCompile = (shader, r) => {
    if (!depth) source.onBeforeCompile(shader, r);
    shader.uniforms.platePose = { value: palette };
    shader.vertexShader =
      lookup +
      shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `
          vec3 transformed=mat3(poseColumn(0),poseColumn(1),poseColumn(2))*position+poseColumn(3);
          ${depth ? 'transformed*=texelFetch(platePose,ivec2(3,int(plateId)),0).w;' : ''}
       `
        )
        .replace(
          '#include <defaultnormal_vertex>',
          `
          objectNormal=mat3(poseColumn(4),poseColumn(5),poseColumn(6))*objectNormal;
          #include <defaultnormal_vertex>
       `
        );
  };
  return material;
}
function visible(obj) {
  for (let p = obj; p; p = p.parent) if (!p.visible) return false;
  return true;
}

// One world draw and one inexpensive shadow draw per suit, sharing the
// prepacked buffers across pilots and between passes. Individual mesh
// objects remain the source of truth for hardpoints, damage and cameras.
export function plateBatch(rig, scene) {
  const source = rig.studio?.material ?? rig.motion?.material;
  if (!source) return null;
  let pool;
  const parts = [];
  rig.root.traverse((o) => {
    if (o.material !== source) return;
    const info = o.geometry?.userData;
    if (!info?.pool) return;
    pool ??= info.pool;
    if (info.pool === pool && !parts[info.plate]) parts[info.plate] = { mesh: o, mask: 0, show: false };
  });
  if (!pool || parts.length !== pool.count || parts.includes(undefined)) return null;
  const data = new Float32Array(parts.length * 28),
    normal = new Matrix3();
  const palette = new DataTexture(data, 7, parts.length, RGBAFormat, FloatType);
  const shell = new Mesh(pool.geometry[0], materialFor(source, palette));
  shell.name = 'Armour / ' + rig.id;
  shell.matrixAutoUpdate = false;
  shell.frustumCulled = false;
  shell.castShadow = true;
  shell.receiveShadow = true;
  shell.visible = false;
  shell.customDepthMaterial = materialFor(source, palette, true);
  scene.add(shell);
  let dirty = true,
    restore;
  function upload() {
    if (!dirty) return;
    dirty = false;
    let dst = 0;
    for (const part of parts) {
      const obj = part.mesh;
      if (part.show) {
        obj.matrixWorld.toArray(data, dst);
        data[dst + 15] = obj.castShadow ? 1 : 0;
        const e = normal.getNormalMatrix(obj.matrixWorld).elements;
        for (let c = 0; c < 3; c++) {
          const i = dst + 16 + 4 * c;
          data[i] = e[c * 3];
          data[i + 1] = e[c * 3 + 1];
          data[i + 2] = e[c * 3 + 2];
        }
      } else data.fill(0, dst, dst + 28);
      dst += 28;
    }
    palette.needsUpdate = true;
  }
  shell.onBeforeRender = upload;
  shell.onBeforeShadow = (_r, _o, _c, _s, g) => {
    upload();
    restore = g.index;
    g.index = pool.geometry[2].index;
  };
  shell.onAfterShadow = (_r, _o, _c, _s, g) => {
    g.index = restore;
  };
  return {
    shell,
    palette,
    begin(level) {
      for (const part of parts) {
        const o = part.mesh;
        part.mask = o.layers.mask;
        part.show = !!(part.mask & 1) && visible(o);
        o.layers.mask = 0;
      }
      dirty = true;
      shell.geometry = pool.geometry[level];
      shell.visible = true;
    },
    select(level) {
      shell.geometry = pool.geometry[level];
    },
    end() {
      if (!shell.visible) return;
      for (const part of parts) part.mesh.layers.mask = part.mask;
      shell.visible = false;
    },
    dispose() {
      this.end();
      shell.removeFromParent();
      palette.dispose();
      shell.material.dispose();
      shell.customDepthMaterial.dispose();
    }
  };
}
