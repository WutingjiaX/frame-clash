import * as zeta from './units/zeta.js';
import * as ranger from './units/ranger.js';
import * as siege from './units/siege.js';
import * as raptor from './units/raptor.js';
import * as hinu from './units/hinu.js';
import * as comet from './units/comet.js';
import * as clerk from './units/clerk.js';
import * as huckebein from './units/huckebein.js';
import * as viewfinder from './units/viewfinder.js';
import * as freedom from './units/freedom.js';
import * as impulse from './units/impulse.js';
import * as unicorn from './units/unicorn.js';
import * as wataru from './units/wataru.js';
export { impulseReach } from './units/impulse.js';

// Stable indices are written to local saves, authoritative seats and tapes.
// Append new entries. Do not sort the registry by display name or role.
const roster = [ranger, siege, raptor, hinu, comet, clerk, huckebein, viewfinder, freedom, impulse, wataru, unicorn, zeta];
export const units = roster.map((frame) => frame.unit);
export const chassis = roster.map((frame) => frame.art);
// Group the knobs by consumer. Scripted NPCs and custom slots inherit the
// baseline frame when they don't supply their own handling or pose.
export function handlingFor(id) {
  return roster[id]?.handling ?? ranger.handling;
}
export function tacticsFor(id) {
  return roster[id]?.tactics ?? ranger.tactics;
}
export function poseFor(id) {
  return roster[id]?.pose ?? ranger.pose;
}
export const RANGER = roster.indexOf(ranger),
  SIEGE = roster.indexOf(siege),
  RAPTOR = roster.indexOf(raptor);
export const HINU = roster.indexOf(hinu),
  CLERK = roster.indexOf(clerk);
export const MARK42 = roster.indexOf(comet),
  PT30 = roster.indexOf(huckebein),
  XFRAME = roster.indexOf(viewfinder);
export const SF = roster.indexOf(freedom),
  SI = roster.indexOf(impulse),
  ZETA = roster.indexOf(zeta),
  RX0 = roster.indexOf(unicorn),
  WATARU = roster.indexOf(wataru);
