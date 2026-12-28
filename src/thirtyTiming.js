// h.tick counts the ten missile pairs, each rifle, then the dark core.
// Simulation, telegraph reads, model recoil and barrel VFX share this clock.
export const missilePairs = 10;
export const rifleAt = [0.52, 0.77];
export const coreAt = 1.12;
export const coreTick = missilePairs + rifleAt.length;
export const bladeRifleAt = [0.056, 0.182];
