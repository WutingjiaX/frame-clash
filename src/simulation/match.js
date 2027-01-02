import { zetaName } from '../zeta/combat.js';
import { HINU } from '../content/roster.js';
import { dragonWeapon } from '../dragon.js';
import { modules } from '../modules.js';
import { formation, soloSeats, soloBadge } from '../formation.js';
import { ARMADA } from '../content/modes.js';

export { modes, difficulties, dummies, watchFormats } from '../content/modes.js';

// Group firing modes by weapon. Several chassis share a projectile type.
export const moveSlot = {
  longRifle: 0,
  xiphias: 5,
  dragoon: 2,
  calidus: 3,
  wheel: 2,
  gravity: 3,
  collapseRifle: 4,
  salvo30: 4,
  singularity: 4,
  overShot: 5,
  pink: 2,
  gold: 2,
  blue: 2,
  facts: 3,
  stamp: 4,
  bolt: 0,
  charged: 0,
  pellet: 0,
  shell: 0,
  slash: 1,
  drone: 2,
  node: 2,
  missile: 2,
  mortar: 2,
  unibeam: 2,
  thrust: 3,
  rail: 3,
  ult: 4,
  artillery: 4,
  salvo: 4,
  legion: 4
};
export const auxiliary = {
  vulcan: '头部火神炮',
  gatling: '右臂机枪',
  shieldBeam: '盾内光束炮',
  missile: '盾载四联导弹'
};
export function weaponName(a, kind) {
  if(a.st?.zeta){const name=zetaName(a,kind);if(name)return name;}
  if (a.st?.unicorn) {
    if(kind==='vulcan')return '60mm 头部火神炮';
    const slot=({charged:0,slash:1,node:2,dragoon:2,gatling:a.act?.rx===4?4:2,thrust:a.act?.rx===5?5:3,ult:4,shell:5})[kind];
    if(slot!=null)return (kind==='shell'||kind==='gatling'&&slot===2?a.st.moves:
      kind==='node'||kind==='dragoon'||(a.act?.nt??a.awake)?a.st.ascended:a.st.moves)[slot];
  }
  if (a.st?.dragon) {
    const name = dragonWeapon(a, kind);
    if (name) return name;
  }
  if (a.st?.sword) {
    if (kind === 'vulcan') return 'MMI-GAU25A 20mm胸部近防机关炮';
    if (kind === 'gatling' || (kind === 'slash' && a.act?.knife)) return 'M71-AAK 折叠式反装甲短刀';
    if (kind === 'slash' && a.act?.spin) return a.st.moves[5];
    if (kind === 'slash' && a.act?.over) return a.st.moves[4];
  }
  if (a.st?.sf && kind === 'vulcan') return '头部机关炮';
  if (kind === 'fireSupport') return '旗舰火力支援';
  if (kind === 'escort') return '量产机射击';
  if (kind === 'naval') return '舰炮';
  if (kind.startsWith('aux') && modules[kind.slice(3)]) return modules[kind.slice(3)].name;
  if (a.procNames?.[kind]) return a.procNames[kind];
  if (kind === 'slash' && a.act?.over) return a.st.moves[5];
  if (a.id === HINU) {
    if (kind === 'shell') return a.st.moves[3];
    if (auxiliary[kind]) return auxiliary[kind];
  }
  return a.st.moves[moveSlot[kind]] ?? '其他伤害';
}
export function weaponResults(actors) {
  return actors
    .flatMap((a, unit) => Object.entries(a.weaponDamage).map(([name, damage]) => ({ unit, name, damage })))
    .sort((a, b) => b.damage - a.damage);
}
// The seat order also determines the camera shortcuts and the scoreboard.
export function seatInfo(format, i) {
  const paired = format === '2v2' || format === 'fleet',
    team = format === 'fleet' ? i % 2 : paired ? Math.floor(i / 2) : i;
  const badge = soloBadge(team) + (paired ? String(1 + (format === 'fleet' ? Math.floor(i / 2) : i % 2)) : '');
  return { team, badge, tint: ['#64e4ff', '#ff7669', '#ffcc52', '#c594ff', '#88ed93', '#ff97d6', '#679aff', '#ff994f'][team] };
}
export function seats(format, c) {
  if (format === 'fleet') return formation({ ...c, mode: ARMADA }).map((s) => s.key);
  if (format === 'ffa') return soloSeats(c);
  if (format === 'relay' || format === 'free' || format === 'raid' || (format === 'training' && c)) return formation(c).map((s) => s.key);
  return format === 'campaign'
    ? ['slot']
    : ['1v1', 'training'].includes(format)
      ? ['slot', 'enemy']
      : format === '2v2'
        ? ['slot', 'ally', 'enemy', 'other']
        : ['slot', 'enemy', 'ally', 'other'];
}
