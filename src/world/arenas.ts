import type { Arena } from './kit';
import { buildRooftopArena } from './arena';
import { buildCanalArena } from './canal';
import { buildShrineArena } from './shrine';

export interface ArenaInfo { id: string; name: string; blurb: string; build: () => Arena; }

export const ARENAS: ArenaInfo[] = [
  { id: 'skydeck', name: 'SHIBUYA SKYDECK', blurb: 'Golden-hour rooftop bowl • rail ring • wall boards • drones', build: buildRooftopArena },
  { id: 'canal', name: 'CANAL UNDERPASS', blurb: 'Rainy night storm drain • giant banks • pipe gap rails • currents • geyser', build: buildCanalArena },
  { id: 'shrine', name: 'MATSURI SHRINE', blurb: 'Festival night • torii beam rails • stair rails • taiko drums (hit them on the beat) • parade float', build: buildShrineArena },
];

const cache = new Map<string, Arena>();
export function getArena(id: string): Arena {
  let a = cache.get(id);
  if (!a) { a = ARENAS.find((x) => x.id === id)!.build(); cache.set(id, a); }
  return a;
}
