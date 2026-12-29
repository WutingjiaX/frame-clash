// Fixed-tick attack schedules shared by RX-0 and the perfect pilot's
// threat reader. Times are seconds on the current action, not wall time.
export const rxDuration = (nt) => (nt ? 3.65 : 2.68);
export const rushSpeed = (nt) => (nt ? 129 : 99);
export const gatlingAt = (i) => (i < 16 ? 0.17 + i * 0.062 : Infinity);
export const podAt = (i) => (i < 6 ? 0.47 + i * 0.08 : Infinity);
export const cutAt = (nt, i) => (i < 5 ? (nt ? 1.18 : 0.68) + i * 0.274 : Infinity);
export const cutEnd = (nt) => (nt ? 2.59 : 2.26);
export const magnumAt = 3.04;
export const magnumDelay = (nt, d) => (d <= 16 ? 0.042 : nt ? 0.085 : 0.15);
