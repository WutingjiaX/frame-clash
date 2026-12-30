// Consolidate attribute storage in the decoder. Individual geometry views
// still address the same bytes for motion trails, inspection and cockpit masks.
// A reused link keeps its extra instances as separate draws.
export function platePool(meshes) {
  if (!meshes.length || meshes.length > 255) return null;
  const first = meshes[0].attributes;
  const sizes = [],
    offsets = [];
  let total = 0;
  for (const mesh of meshes) {
    if (!mesh.lods || mesh.attributes.length !== first.length) return null;
    const size = mesh.attributes[0][1][0].length / mesh.attributes[0][1][1];
    for (const [i, [key, [array, stride, norm]]] of mesh.attributes.entries()) {
      const [name, [stream, d, flag]] = first[i];
      if (
        key !== name ||
        stream.constructor !== array.constructor ||
        stride !== d ||
        flag !== norm ||
        array.length !== size * stride
      )
        return null;
    }
    sizes.push(size);
    offsets.push(total);
    total += size;
  }
  const attributes = first.map(([key, [source, stride, norm]], i) => {
    const stream = new source.constructor(total * stride);
    for (const [j, m] of meshes.entries()) {
      const field = m.attributes[i][1],
        start = offsets[j] * stride;
      stream.set(field[0], start);
      field[0] = stream.subarray(start, start + sizes[j] * stride);
    }
    return [key, [stream, stride, norm]];
  });
  const link = new Uint8Array(total);
  for (let i = 0; i < sizes.length; i++) link.fill(i, offsets[i], offsets[i] + sizes[i]);
  attributes.push(['plateId', [link, 1, false]]);
  for (let i = 0; i < meshes.length; i++) {
    // A cockpit or breached shell draws links individually. Keep exactly
    // the same local id without allocating a second vertex stream.
    const view = link.subarray(offsets[i], offsets[i] + sizes[i]);
    meshes[i].attributes.push(['plateId', [view, 1, false]]);
  }
  const tiers = [];
  let level = meshes.map((m) => m.index[0]);
  for (let i = 0; i < 3; i++) {
    const joined = new Uint32Array(level.reduce((n, a) => n + a.length, 0));
    let cursor = 0;
    for (let j = 0; j < level.length; j++) {
      const array = level[j],
        base = offsets[j];
      for (let k = 0; k < array.length; k++) joined[cursor++] = base + array[k];
      level[j] = meshes[j].lods[i] || array;
    }
    tiers.push(joined);
  }
  return { attributes, tiers, count: meshes.length };
}
