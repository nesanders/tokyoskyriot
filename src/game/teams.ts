import { COLORS } from '../config';
import type { Perk, SkaterDef, SkaterStats } from './skater';
import { CREW_TRICKS, type TrickStyle } from './tricks';
import type { Outfit } from './character';

// Six original crews, one rooted at each court. Stats are multipliers around 1.0 and every
// crew totals the same, so picks change the feel of a match rather than its odds.

export interface TeamColors { main: number; accent: number; dark: number; css: string; }
export interface Team {
  id: string; name: string; short: string; home: string; motto: string; style: string;
  colors: TeamColors; members: SkaterDef[];
  /** signature ability shared by the whole crew */
  perk: { id: Perk; name: string; desc: string };
  outfit: Outfit;
  /** body size and torso bulk per member [flash, bruiser, sniper] */
  builds: [number, number, number]; bulks: [number, number, number];
}

const W = 0xffffff, INK = 0x14082b;

export const TEAMS: Team[] = [
  {
    id: 'raiders', name: 'RHYTHM RAIDERS', short: 'RAIDERS', home: 'skydeck',
    motto: 'Own the roof, own the beat.', style: 'Balanced rooftop b-boys with a trick-happy point man',
    colors: { main: 0xffd400, accent: 0xff2e88, dark: 0x2a1a6e, css: '#ffd400' },
    perk: { id: 'groove', name: 'ON THE ONE', desc: 'Shoot on the beat: a 75% wider perfect-release window.' }, outfit: 'bboy', builds: [0.97, 1.1, 0.95], bulks: [1.0, 1.18, 0.95],
    members: [
      { name: 'KAZE', role: 'flash', stats: { speed: 1.05, shooting: 1.0, handling: 1.05, defense: 0.95, tricks: 1.1 },
        look: { skin: 0xf2c49b, hair: 0x1ee3ff, jacket: 0xffd400, jacketAlt: 0xff2e88, pants: 0x2a1a6e, skate: W, wheel: 0xff2e88, hairStyle: 'spikes', headphones: true, goggles: false, number: 7, eyes: 0xff2e88, brow: 0.35, mouth: 'grin' } },
      { name: 'BOOMBOX', role: 'bruiser', stats: { speed: 0.95, shooting: 0.9, handling: 0.95, defense: 1.15, tricks: 0.95 },
        look: { skin: 0x8d5a3b, hair: INK, jacket: 0xff2e88, jacketAlt: 0xffd400, pants: 0x3b2a8a, skate: 0xffd400, wheel: 0x1ee3ff, hairStyle: 'afro', headphones: true, goggles: false, number: 33, eyes: 0x5a3a1a, brow: 0.1, mouth: 'smirk' } },
      { name: 'MIKAN', role: 'sniper', stats: { speed: 1.0, shooting: 1.15, handling: 1.0, defense: 1.0, tricks: 1.0 },
        look: { skin: 0xffd9b8, hair: 0xff6a00, jacket: 0xffd400, jacketAlt: INK, pants: 0xff2e88, skate: 0x1ee3ff, wheel: 0xffd400, hairStyle: 'buns', headphones: false, goggles: true, number: 3, eyes: 0x1ea0ff, brow: -0.1, mouth: 'grin' } },
    ],
  },
  {
    id: 'koi', name: 'CHROME KOI', short: 'KOI', home: 'canal',
    motto: 'Swim upstream. Never stop.', style: 'Storm-drain speedsters: fastest crew on the flat',
    colors: { main: 0x1ee3ff, accent: 0xff4d2e, dark: 0x16304f, css: '#1ee3ff' },
    perk: { id: 'slipstream', name: 'SLIPSTREAM', desc: '5% faster top speed, and boost drains 40% slower.' }, outfit: 'drysuit', builds: [0.98, 1.04, 1.0], bulks: [0.88, 1.0, 0.88],
    members: [
      { name: 'VOLT', role: 'flash', stats: { speed: 1.1, shooting: 0.95, handling: 1.05, defense: 0.95, tricks: 1.05 },
        look: { skin: 0xe8b48a, hair: 0xfffbe0, jacket: 0x1ee3ff, jacketAlt: 0xff4d2e, pants: 0x16304f, skate: 0xff4d2e, wheel: 0xfffbe0, hairStyle: 'spikes', headphones: false, goggles: true, number: 11, eyes: 0xff4d2e, brow: 0.4, mouth: 'smirk' } },
      { name: 'TORA', role: 'bruiser', stats: { speed: 1.0, shooting: 0.9, handling: 0.95, defense: 1.1, tricks: 1.0 },
        look: { skin: 0xc68a5e, hair: 0xff4d2e, jacket: 0x16304f, jacketAlt: 0x1ee3ff, pants: 0x1ee3ff, skate: INK, wheel: 0xff4d2e, hairStyle: 'mohawk', headphones: true, goggles: false, number: 0, eyes: 0xffb000, brow: 0.45, mouth: 'flat' } },
      { name: 'SUZU', role: 'sniper', stats: { speed: 1.02, shooting: 1.13, handling: 1.0, defense: 1.0, tricks: 1.0 },
        look: { skin: 0xf6cfae, hair: 0x7a2cff, jacket: 0x1ee3ff, jacketAlt: W, pants: 0x16304f, skate: W, wheel: 0x7a2cff, hairStyle: 'cap', headphones: true, goggles: false, number: 24, eyes: 0x7a2cff, brow: 0.0, mouth: 'smirk' } },
    ],
  },
  {
    id: 'foxes', name: 'LANTERN FOXES', short: 'FOXES', home: 'shrine',
    motto: 'Nine tails, zero mercy.', style: 'Festival tricksters: big air and flashy dunks',
    colors: { main: 0xff3344, accent: 0xfff2d8, dark: 0x3a0a1a, css: '#ff3344' },
    perk: { id: 'kitsune', name: 'KITSUNE SPIN', desc: 'Spins rotate 35% faster and every trick scores 30% more.' }, outfit: 'happi', builds: [0.92, 1.12, 0.94], bulks: [0.95, 1.2, 0.92],
    members: [
      { name: 'KON', role: 'flash', stats: { speed: 1.05, shooting: 0.95, handling: 1.0, defense: 0.9, tricks: 1.2 },
        look: { skin: 0xf4cba4, hair: 0xff9a2e, jacket: 0xff3344, jacketAlt: 0xfff2d8, pants: 0x3a0a1a, skate: 0xfff2d8, wheel: 0xffc94a, hairStyle: 'spikes', headphones: false, goggles: false, number: 9, eyes: 0xffb000, brow: 0.5, mouth: 'grin', foxMask: true, headband: 0xfff2d8 } },
      { name: 'DAIKO', role: 'bruiser', stats: { speed: 0.92, shooting: 0.9, handling: 0.95, defense: 1.18, tricks: 1.0 },
        look: { skin: 0xb07850, hair: INK, jacket: 0xfff2d8, jacketAlt: 0xff3344, pants: 0x3a0a1a, skate: 0x3a0a1a, wheel: 0xff3344, hairStyle: 'topknot', headphones: false, goggles: false, number: 55, eyes: 0x3a1a0a, brow: 0.5, mouth: 'flat', headband: 0xff3344, shirt: 0xff3344 } },
      { name: 'HOTARU', role: 'sniper', stats: { speed: 1.0, shooting: 1.15, handling: 1.0, defense: 0.95, tricks: 1.05 },
        look: { skin: 0xffe0c8, hair: 0x1a1030, jacket: 0xff3344, jacketAlt: 0xffc94a, pants: 0xfff2d8, skate: 0xff3344, wheel: 0xc8ff5a, hairStyle: 'bob', headphones: false, goggles: false, number: 8, eyes: 0x5cff6a, brow: -0.05, mouth: 'smirk', foxMask: true } },
    ],
  },
  {
    id: 'shutters', name: 'SHUTTERBUGS', short: 'SHUTTERS', home: 'street',
    motto: 'Last shop open on the block.', style: 'Shopping-street hustlers: tough defense, sure hands',
    colors: { main: 0x3ee87a, accent: 0xffe9b0, dark: 0x0e3a2a, css: '#3ee87a' },
    perk: { id: 'lockdown', name: 'LOCKDOWN', desc: '30% longer steal reach, better steal odds, and harder to strip.' }, outfit: 'shopkeep', builds: [0.94, 1.08, 0.96], bulks: [1.0, 1.14, 1.0],
    members: [
      { name: 'RAMUNE', role: 'flash', stats: { speed: 1.05, shooting: 0.95, handling: 1.07, defense: 1.0, tricks: 1.03 },
        look: { skin: 0xf0c098, hair: 0x5ac8ff, jacket: 0x3ee87a, jacketAlt: 0xffe9b0, pants: 0x0e3a2a, skate: 0xffe9b0, wheel: 0x5ac8ff, hairStyle: 'twintails', headphones: true, goggles: false, number: 2, eyes: 0x2a8aff, brow: 0.15, mouth: 'grin' } },
      { name: 'GEN', role: 'bruiser', stats: { speed: 0.95, shooting: 0.92, handling: 1.0, defense: 1.15, tricks: 0.95 },
        look: { skin: 0x9a6a48, hair: 0x2a2a2a, jacket: 0x0e3a2a, jacketAlt: 0x3ee87a, pants: 0x4a4a3a, skate: 0x3ee87a, wheel: 0xffe9b0, hairStyle: 'beanie', headphones: false, goggles: false, number: 44, eyes: 0x4a2a1a, brow: 0.3, mouth: 'flat', scarf: 0xffe9b0 } },
      { name: 'MOMO', role: 'sniper', stats: { speed: 1.0, shooting: 1.12, handling: 1.03, defense: 1.0, tricks: 0.98 },
        look: { skin: 0xffd8c0, hair: 0xff7ab8, jacket: 0xffe9b0, jacketAlt: 0x3ee87a, pants: 0x0e3a2a, skate: W, wheel: 0xff7ab8, hairStyle: 'ponytail', headphones: false, goggles: false, number: 14, eyes: 0xff4a8a, brow: 0.0, mouth: 'smirk', shirt: 0x3ee87a } },
    ],
  },
  {
    id: 'kites', name: 'CLOUD KITES', short: 'KITES', home: 'isle',
    motto: 'The ground is optional.', style: 'High flyers: floaty air game and long-range shooting',
    colors: { main: 0xb48cff, accent: 0xfffbe8, dark: 0x2a2060, css: '#b48cff' },
    perk: { id: 'tailwind', name: 'TAILWIND', desc: 'Fall 20% slower in the air, and long threes barely lose accuracy.' }, outfit: 'flight', builds: [1.04, 1.07, 1.05], bulks: [0.9, 1.0, 0.88],
    members: [
      { name: 'HAYATE', role: 'flash', stats: { speed: 1.08, shooting: 0.98, handling: 1.0, defense: 0.92, tricks: 1.12 },
        look: { skin: 0xf2c8a2, hair: 0xd8d8f0, jacket: 0xb48cff, jacketAlt: 0xfffbe8, pants: 0x2a2060, skate: 0xfffbe8, wheel: 0x5ae0ff, hairStyle: 'spikes', headphones: false, goggles: false, number: 1, eyes: 0x5ae0ff, brow: 0.3, mouth: 'grin', aviator: true, scarf: 0xff6a4a } },
      { name: 'KUMO', role: 'bruiser', stats: { speed: 0.95, shooting: 0.92, handling: 0.95, defense: 1.13, tricks: 1.05 },
        look: { skin: 0xd8a070, hair: 0xfffbe8, jacket: 0xfffbe8, jacketAlt: 0xb48cff, pants: 0x5a4aa0, skate: 0xb48cff, wheel: 0xfffbe8, hairStyle: 'afro', headphones: false, goggles: false, number: 30, eyes: 0x6a4aff, brow: 0.05, mouth: 'smirk', aviator: true } },
      { name: 'SORA', role: 'sniper', stats: { speed: 1.0, shooting: 1.18, handling: 1.0, defense: 0.92, tricks: 1.0 },
        look: { skin: 0xfce0cc, hair: 0x3a6aff, jacket: 0xb48cff, jacketAlt: 0x2a2060, pants: 0xfffbe8, skate: 0x2a2060, wheel: 0xb48cff, hairStyle: 'ponytail', headphones: true, goggles: false, number: 12, eyes: 0x3a6aff, brow: -0.1, mouth: 'grin', scarf: 0x5ae0ff } },
    ],
  },
  {
    id: 'glory', name: 'MORNING GLORY', short: 'GLORY', home: 'daybreak',
    motto: 'First on the court, last to leave.', style: 'Hill-town grinders: rail kings with a deadly bruiser',
    colors: { main: 0xff8a2a, accent: 0x6a3aff, dark: 0x3a1a4a, css: '#ff8a2a' },
    perk: { id: 'railrush', name: 'RAIL RUSH', desc: 'Grinds keep their speed and refill boost; only a full-speed body check knocks them loose.' }, outfit: 'track', builds: [0.95, 1.18, 0.97], bulks: [1.0, 1.3, 0.96],
    members: [
      { name: 'HINATA', role: 'flash', stats: { speed: 1.05, shooting: 1.0, handling: 1.05, defense: 0.95, tricks: 1.1 },
        look: { skin: 0xf6d0aa, hair: 0xffc94a, jacket: 0xff8a2a, jacketAlt: 0x6a3aff, pants: 0x3a1a4a, skate: 0xffc94a, wheel: 0x6a3aff, hairStyle: 'bob', headphones: true, goggles: false, number: 6, eyes: 0xff8a2a, brow: 0.2, mouth: 'grin', headband: 0x6a3aff } },
      { name: 'GENKI', role: 'bruiser', stats: { speed: 0.97, shooting: 0.88, handling: 0.95, defense: 1.2, tricks: 0.95 },
        look: { skin: 0x7a4a30, hair: 0x1a1a1a, jacket: 0x6a3aff, jacketAlt: 0xff8a2a, pants: 0x2a2a3a, skate: 0xff8a2a, wheel: 0xffc94a, hairStyle: 'buzz', headphones: true, goggles: false, number: 99, eyes: 0x3a2a1a, brow: 0.4, mouth: 'grin' } },
      { name: 'YUZU', role: 'sniper', stats: { speed: 1.0, shooting: 1.15, handling: 1.0, defense: 0.98, tricks: 0.97 },
        look: { skin: 0xffe2c8, hair: 0x8a5a2a, jacket: 0xff8a2a, jacketAlt: 0xfffbe8, pants: 0x6a3aff, skate: W, wheel: 0xff8a2a, hairStyle: 'beanie', headphones: false, goggles: false, number: 21, eyes: 0x8a5a2a, brow: -0.1, mouth: 'smirk', scarf: 0x6a3aff } },
    ],
  },
];

// Crew identity: everyone wears the uniform and carries the perk, and stat leanings are pushed
// further from the mean (the sum of deviations is the same for every crew, so balance holds).
const SPREAD = 1.8;
const amplify = (st: SkaterStats): SkaterStats => Object.fromEntries(Object.entries(st).map(([k, v]) => [k, +(1 + (v - 1) * SPREAD).toFixed(3)])) as unknown as SkaterStats;
// zero-sum crew leanings layered on top of each player's role
const LEAN: Record<string, Partial<SkaterStats>> = {
  raiders: { handling: 0.05, shooting: 0.03, defense: -0.08 },
  koi: { speed: 0.1, shooting: -0.05, defense: -0.05 },
  foxes: { tricks: 0.07, shooting: -0.03, defense: -0.04 },
  shutters: { defense: 0.06, handling: 0.06, speed: -0.06, tricks: -0.06 },
  kites: { shooting: 0.08, tricks: 0.02, defense: -0.06, handling: -0.04 },
  glory: { defense: 0.06, handling: 0.02, shooting: -0.02, speed: -0.06 },
};
// signature tricks, one per skater
const SIGNATURE: Record<string, string> = {
  KAZE: 'airflare', BOOMBOX: 'heelclick', MIKAN: 'spin', VOLT: 'cork', TORA: 'rocket', SUZU: 'barrel',
  KON: 'backflip', DAIKO: 'kick', HOTARU: 'daffy', RAMUNE: 'indy', GEN: 'stalefish', MOMO: 'tail',
  HAYATE: 'layout', KUMO: 'christ', SORA: 'spread', HINATA: 'japan', GENKI: 'toetouch', YUZU: 'mute',
};
const FLIPS = ['backflip', 'frontflip', 'layout', 'misty', 'cork', 'barrel', 'airflare'];
function trickStyle(t: Team, m: SkaterDef): TrickStyle {
  const crew = CREW_TRICKS[t.id] ?? { weights: {}, grab: 'mute' as const };
  const weights = { ...crew.weights };
  const hash = [...m.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const role = m.role;
  // bruisers tuck tight, rotate slower and prefer grabs; flashes flip more and move loose
  for (const f of FLIPS) weights[f] = (weights[f] ?? 1) * (role === 'bruiser' ? 0.6 : role === 'flash' ? 1.35 : 1);
  return {
    weights, signature: SIGNATURE[m.name] ?? 'spin', grab: crew.grab,
    mirror: hash % 3 === 0,
    flair: role === 'flash' ? 0.85 : role === 'bruiser' ? 0.3 : 0.55,
    tight: role === 'bruiser' ? 1.2 : role === 'flash' ? 0.9 : 1,
    rotSpeed: (role === 'bruiser' ? 0.88 : role === 'flash' ? 1.12 : 1) * (0.95 + (hash % 10) / 100),
  };
}
for (const t of TEAMS) {
  t.members.forEach((m, i) => {
    m.tricks = trickStyle(t, m);
    m.stats = amplify(m.stats);
    for (const [k, v] of Object.entries(LEAN[t.id] ?? {})) m.stats[k as keyof SkaterStats] += v as number;
    m.perk = t.perk.id;
    m.look.outfit = t.outfit;
    m.look.build = t.builds[i];
    m.look.bulk = t.bulks[i];
  });
}

/** Crew average of each stat, for the select-screen bars. */
export const teamStats = (t: Team): SkaterStats => {
  const keys = Object.keys(t.members[0].stats) as (keyof SkaterStats)[];
  return Object.fromEntries(keys.map((k) => [k, t.members.reduce((a, m) => a + m.stats[k], 0) / t.members.length])) as unknown as SkaterStats;
};

export const teamById = (id: string | undefined) => TEAMS.find((t) => t.id === id) ?? TEAMS[0];
export const homeTeam = (arenaId: string) => TEAMS.find((t) => t.home === arenaId) ?? TEAMS[0];

/** Point the shared team-colour slots (HUD, hoops, tags, effects) at the chosen crews. */
export function applyTeams(a: Team, b: Team) {
  Object.assign(COLORS.teamA, a.colors, { name: a.name, short: a.short });
  Object.assign(COLORS.teamB, b.colors, { name: b.name, short: b.short });
}

/** Sum of a crew's stats, used to keep the six crews balanced. */
export const teamPower = (t: Team) => t.members.reduce((s, m) => s + Object.values(m.stats).reduce((a, b) => a + b, 0), 0);
