import { T, units } from '../common.js';
export const white = 0xfaffff,
  hot = 0xff8b16,
  enemy = 0xff3828,
  blue = 0x3be5ff;
export const colorOf = (a) =>
  a.tint ? parseInt(a.tint.slice(1), 16) : a.team ? enemy : a.isPlayer ? units[a.id].glow : 0x42d7ff;
export const plain = (c, opacity = 1, add = false) =>
  new T.MeshBasicMaterial({
    color: c,
    transparent: opacity < 1 || add,
    opacity,
    depthWrite: false,
    blending: add ? T.AdditiveBlending : T.NormalBlending,
    toneMapped: false,
    side: T.DoubleSide,
    forceSinglePass: add
  });
