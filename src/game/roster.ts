import { COLORS } from '../config';
import type { SkaterDef } from './skater';

// Two original crews. Stats are multipliers around 1.0.

export const RAIDERS: SkaterDef[] = [
  {
    name: 'KAZE', role: 'flash',
    stats: { speed: 1.05, shooting: 1.0, handling: 1.05, defense: 0.95, tricks: 1.1 },
    look: { skin: 0xf2c49b, hair: 0x1ee3ff, jacket: COLORS.teamA.main, jacketAlt: COLORS.teamA.accent, pants: 0x2a1a6e, skate: 0xffffff, wheel: 0xff2e88, hairStyle: 'spikes', headphones: true, goggles: false, number: 7, eyes: 0xff2e88, brow: 0.35, mouth: 'grin' },
  },
  {
    name: 'BOOMBOX', role: 'bruiser',
    stats: { speed: 0.95, shooting: 0.9, handling: 0.95, defense: 1.15, tricks: 0.95 },
    look: { skin: 0x8d5a3b, hair: 0x14082b, jacket: COLORS.teamA.accent, jacketAlt: COLORS.teamA.main, pants: 0x3b2a8a, skate: 0xffd400, wheel: 0x1ee3ff, hairStyle: 'afro', headphones: true, goggles: false, number: 33, eyes: 0x5a3a1a, brow: 0.1, mouth: 'smirk' },
  },
  {
    name: 'MIKAN', role: 'sniper',
    stats: { speed: 1.0, shooting: 1.15, handling: 1.0, defense: 0.95, tricks: 1.0 },
    look: { skin: 0xffd9b8, hair: 0xff6a00, jacket: COLORS.teamA.main, jacketAlt: 0x14082b, pants: COLORS.teamA.accent, skate: 0x1ee3ff, wheel: 0xffd400, hairStyle: 'buns', headphones: false, goggles: true, number: 3, eyes: 0x1ea0ff, brow: -0.1, mouth: 'grin' },
  },
];

export const KOI: SkaterDef[] = [
  {
    name: 'VOLT', role: 'flash',
    stats: { speed: 1.08, shooting: 0.95, handling: 1.05, defense: 0.95, tricks: 1.1 },
    look: { skin: 0xe8b48a, hair: 0xfffbe0, jacket: COLORS.teamB.main, jacketAlt: COLORS.teamB.accent, pants: 0x16304f, skate: 0xff4d2e, wheel: 0xfffbe0, hairStyle: 'spikes', headphones: false, goggles: true, number: 11, eyes: 0xff4d2e, brow: 0.4, mouth: 'smirk' },
  },
  {
    name: 'TORA', role: 'bruiser',
    stats: { speed: 0.95, shooting: 0.9, handling: 0.95, defense: 1.15, tricks: 0.95 },
    look: { skin: 0xc68a5e, hair: COLORS.teamB.accent, jacket: 0x16304f, jacketAlt: COLORS.teamB.main, pants: COLORS.teamB.main, skate: 0x14082b, wheel: 0xff4d2e, hairStyle: 'mohawk', headphones: true, goggles: false, number: 0, eyes: 0xffb000, brow: 0.45, mouth: 'flat' },
  },
  {
    name: 'SUZU', role: 'sniper',
    stats: { speed: 1.0, shooting: 1.15, handling: 1.0, defense: 1.0, tricks: 1.0 },
    look: { skin: 0xf6cfae, hair: 0x7a2cff, jacket: COLORS.teamB.main, jacketAlt: 0xffffff, pants: 0x16304f, skate: 0xffffff, wheel: 0x7a2cff, hairStyle: 'cap', headphones: true, goggles: false, number: 24, eyes: 0x7a2cff, brow: 0.0, mouth: 'smirk' },
  },
];
