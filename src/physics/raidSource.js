// The authoritative Node simulation reads just the rigid joint graph, vertices
// and indices. Browser builds take these from the already decoded GLB instead.
// No GLTFLoader, materials, WebGL context or second model generator in a room.
export function nodeRaidSource(name, root) {
  const { readFileSync, existsSync } = process.getBuiltinModule('node:fs');
  const { gunzipSync } = process.getBuiltinModule('node:zlib');
  const source = new URL('assets/foundry/' + name + '.glb.gz', root);
  function published() {
    const files = JSON.parse(readFileSync(new URL('dist/site.json', root), 'utf8'));
    const path = files.find((file) => file.startsWith('assets/' + name + '.glb-') && file.endsWith('.gz'));
    if (!path) throw Error('Missing deployed raid hull ' + name);
    return new URL('dist/' + path, root);
  }
  const raw = gunzipSync(readFileSync(existsSync(source) ? source : published()));
  return rigidSurfaces(raw);
}

// Narrow reader for the unquantized, indexed Blender boss export. Reject
// incompatible future exports at build time rather than shifting hit surfaces.
export function rigidSurfaces(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 ||
      view.getUint32(16, true) !== 0x4e4f534a) throw Error('Expected a binary glTF 2.0 raid model');
  const length = view.getUint32(12, true);
  if (view.getUint32(24 + length, true) !== 0x004e4942) throw Error('Missing raid binary data');
  const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  const base = bytes.byteOffset + 28 + length;
  const types = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  function read(id, coordinates) {
    const a = gltf.accessors[id], v = gltf.bufferViews[a?.bufferView];
    if (!v || !types[a.componentType] || v.buffer !== 0 || v.byteStride || v.extensions || a.sparse || a.normalized ||
        (coordinates ? a.type !== 'VEC3' || a.componentType !== 5126 :
          a.type !== 'SCALAR' || a.componentType === 5126 || a.count % 3))
      throw Error('Raid collision requires plain indexed triangles');
    return new types[a.componentType](bytes.buffer, base + (v.byteOffset || 0) + (a.byteOffset || 0),
      a.count * (coordinates ? 3 : 1));
  }
  function mesh(id) {
    const parts = gltf.meshes[id].primitives.map((p) => {
      if ((p.mode ?? 4) !== 4 || p.targets) throw Error('Expected rigid triangle primitives');
      const xyz = read(p.attributes.POSITION, true), tri = read(p.indices, false);
      if (tri.some((i) => i >= xyz.length / 3) || !xyz.every(Number.isFinite))
        throw Error('Invalid raid triangle ' + id);
      return { xyz, tri };
    });
    const positions = new Float32Array(parts.reduce((n, p) => n + p.xyz.length, 0));
    const indices = new Uint32Array(parts.reduce((n, p) => n + p.tri.length, 0));
    let i = 0, j = 0;
    for (const { xyz, tri } of parts) {
      positions.set(xyz, i);
      for (const index of tri) indices[j++] = i / 3 + index;
      i += xyz.length;
    }
    return { positions, indices };
  }
  const nodes = new Map();
  function visit(index, parent) {
    const { name, translation, rotation, scale, matrix, mesh: id, children } = gltf.nodes[index];
    if (!name || matrix || rotation || scale || nodes.has(name)) throw Error('Expected unique unscaled raid joint ' + name);
    if (id != null && translation?.some(Boolean)) throw Error('Apply plate transforms before exporting ' + name);
    nodes.set(name, { name, parent, offset: translation || [0, 0, 0], surface: id == null ? null : mesh(id) });
    for (const child of children || []) visit(child, name);
  }
  for (const index of gltf.scenes[gltf.scene || 0].nodes) visit(index, '');
  return nodes;
}
