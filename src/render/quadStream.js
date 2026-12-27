import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferGeometry,
  InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh } from 'three';

// Both the optics and the ballistic effects use camera-facing quads.
// A beam's X is distance along the segment [0, 1], while sprites are
// centred on their origin [-1, 1]. Each attribute is one vec4 per instance.
export function quadStream(parent, material, { name, order, limit, fields, left = -1 }) {
  const geo = new InstancedBufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([left,-1,0, 1,-1,0, 1,1,0, left,1,0], 3));
  geo.setIndex([0,1,2, 0,2,3]);
  geo.instanceCount = 0;
  const stride = 4 * fields.length;
  const instances = new InstancedInterleavedBuffer(new Float32Array(limit * stride), stride)
    .setUsage(DynamicDrawUsage);
  fields.forEach((key, i) =>
    geo.setAttribute(key, new InterleavedBufferAttribute(instances, 4, 4 * i))
  );
  const mesh = new Mesh(geo, material);
  mesh.name = name;
  mesh.renderOrder = order;
  mesh.visible = mesh.frustumCulled = false;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const height = renderer.getRenderTarget()?.height || renderer.domElement.height;
    material.uniforms.pixel.value = 2 / (height * camera.projectionMatrix.elements[5]);
  };
  parent.add(mesh);
  return { mesh, instances };
}
