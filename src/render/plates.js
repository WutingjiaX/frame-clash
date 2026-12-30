import {
  Box3,
  Sphere,
  Vector3,
  DataTexture,
  FloatType,
  Mesh,
  MeshDepthMaterial,
  RGBAFormat,
  RGBADepthPacking
} from 'three';

// One rigid joint per vertex. The normal matrix is proportional to the
// cofactor matrix. Compute its columns from the same three fetches as
// position, including the determinant sign for mirrored, non-uniform links.
// Three normalises the result before lighting.
const lookup = `
#define FC_PLATE_PASS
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
          vec3 plateX=poseColumn(0),plateY=poseColumn(1),plateZ=poseColumn(2);
          vec3 plateYZ=cross(plateY,plateZ);
          float handedness=sign(dot(plateX,plateYZ));
          objectNormal=mat3(plateYZ,cross(plateZ,plateX),cross(plateX,plateY))*objectNormal*handedness;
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
  const source = rig.studio?.material ?? rig.motion?.material ?? rig.plateMaterial;
  if (!source) return null;
  let pool;
  const parts = [];
  rig.root.traverse((o) => {
    if (o.material !== source && o.material?.plateBase !== source) return;
    const info = o.geometry?.userData;
    if (!info?.pool) return;
    pool ??= info.pool;
    if (info.pool === pool && !parts[info.plate]) parts[info.plate] = { mesh: o, mask: 0, show: false };
  });
  if (!pool || parts.length !== pool.count || parts.includes(undefined)) return null;
  const data = new Float32Array(parts.length * 16);
  const palette = new DataTexture(data, 4, parts.length, RGBAFormat, FloatType);
  const shell = new Mesh(pool.geometry[0], materialFor(source, palette));
  shell.name = 'Armour / ' + rig.id;
  shell.matrixAutoUpdate = false;
  // Three queries the object bound after updating the scene graph, before
  // culling either the sun or the view. The shell is world-space. Its static
  // geometry bounds cannot account for a moving pilot or an extended weapon.
  const limits = new Box3(),
    center = new Vector3(),
    ext = new Vector3(),
    bound = new Sphere();
  shell.boundingSphere = null;
  shell.computeBoundingSphere = () => {
    limits.makeEmpty();
    for (const { mesh, show } of parts) {
      if (!show) continue;
      const g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      g.boundingBox.getCenter(center).applyMatrix4(mesh.matrixWorld);
      g.boundingBox.getSize(ext).multiplyScalar(0.5);
      // Project half extents once, instead of transforming eight corners.
      const m = mesh.matrixWorld.elements;
      const x = Math.abs(m[0]) * ext.x + Math.abs(m[4]) * ext.y + Math.abs(m[8]) * ext.z;
      const y = Math.abs(m[1]) * ext.x + Math.abs(m[5]) * ext.y + Math.abs(m[9]) * ext.z;
      const z = Math.abs(m[2]) * ext.x + Math.abs(m[6]) * ext.y + Math.abs(m[10]) * ext.z;
      limits.expandByPoint(ext.set(center.x - x, center.y - y, center.z - z));
      limits.expandByPoint(ext.set(center.x + x, center.y + y, center.z + z));
    }
    shell.boundingSphere = limits.getBoundingSphere(bound);
  };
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
      } else data.fill(0, dst, dst + 16);
      dst += 16;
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
        // A breached plate has an individual cutout. Keep it in the
        // scene and omit just this transform from both palette passes.
        const ordinary = o.material === source;
        part.show = ordinary && !!(part.mask & 1) && visible(o);
        if (ordinary) o.layers.mask = 0;
      }
      dirty = true;
      shell.boundingSphere = null;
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
