// Storage transforms only. All of these have an exact Float32 inverse,
// including signed zero. Never quantize animation, damage or mount data here.
const grids = {
  position: [Int32Array, 65536, -2147483648],
  normal: [Int16Array, 8192, -32768]
};

function gridField(source, [Type, scale, negativeZero]) {
  const data = new Type(source.length);
  for (let i = 0; i < data.length; i++) {
    const value = source[i] * scale;
    if (Object.is(value, -0)) data[i] = negativeZero;
    else {
      data[i] = value;
      if (data[i] !== value || value === negativeZero) return;
    }
  }
  return { data, grid: scale };
}

function paletteField(source) {
  // Key by bits. JS Map would otherwise merge +0 and -0. Material values
  // recur across the whole part, even where baked per-vertex occlusion varies.
  const bits = new Uint32Array(source.buffer, source.byteOffset, source.length);
  const ids = new Map();
  const data = new Uint8Array(bits.length);
  for (let i = 0; i < bits.length; i++) {
    const key = bits[i];
    if (!ids.has(key)) {
      if (ids.size === 256) return;
      ids.set(key, ids.size);
    }
    data[i] = ids.get(key);
  }
  if (data.byteLength + ids.size * 4 >= bits.byteLength) return;
  return { data, palette: new Float32Array(Uint32Array.from(ids.keys()).buffer) };
}

export function storeField(name, source, width) {
  const stride = width * source.BYTES_PER_ELEMENT;
  if (source instanceof Float32Array && source.length >= 128) {
    const packed = Object.hasOwn(grids, name)
      ? gridField(source, grids[name])
      : name === 'color' || name === 'finish'
        ? paletteField(source)
        : null;
    if (packed) {
      // Meshopt's attribute codec uses four-byte groups. The final unpaired
      // component can stay in the ordinary gzip stream without padding it.
      const stride = packed.data.BYTES_PER_ELEMENT * width;
      return { ...packed, stride: stride % 4 === 0 ? stride : 4 };
    }
  }
  return { data: source, stride };
}
