// Indices match the environment strip exported by Blender. The orbital
// backdrop uses a procedural probe, so it doesn't require a download.
export const probeWidth = 384,
  probeHeight = 192,
  probeCount = 6;
export const probeBytes = probeWidth * probeHeight * 4;
export const probeFor = (map = 0, lobby = false, sector = false) =>
  lobby ? 0 : map === 3 ? null : sector ? 5 : map + 1;
