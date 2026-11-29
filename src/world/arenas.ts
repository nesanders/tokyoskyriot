import type { Arena } from './kit';
import { buildRooftopArena } from './arena';
import { buildCanalArena } from './canal';
import { buildShrineArena } from './shrine';
import { buildStreetArena } from './street';
import { buildIsleArena } from './isle';
import { buildTwilightArena } from './twilight';

export interface ArenaInfo { id: string; name: string; blurb: string; build: () => Arena; }

export const ARENAS: ArenaInfo[] = [
  { id: 'skydeck', name: 'SHIBUYA SKYDECK', blurb: 'Golden-hour rooftop bowl • rail ring • wall boards • drones', build: buildRooftopArena },
  { id: 'canal', name: 'CANAL UNDERPASS', blurb: 'Rainy night storm drain • giant banks • pipe gap rails • currents • geyser', build: buildCanalArena },
  { id: 'shrine', name: 'MATSURI SHRINE', blurb: 'Festival night • torii beam rails • stair rails • taiko drums (hit them on the beat) • parade float', build: buildShrineArena },
  { id: 'street', name: 'HARBOR SHOTENGAI', blurb: 'Evening shopping street • wall-ride the shopfronts • awning rails • seawall bowls • delivery truck on the cross street', build: buildStreetArena },
  { id: 'isle', name: 'CLOUDREACH ISLE', blurb: 'Floating island above the clouds • grassy banks • updrafts onto rock mesas • rope rails • wind gusts • sky-skiff', build: buildIsleArena },
  { id: 'twilight', name: 'TWILIGHT HEIGHTS', blurb: 'Blue-hour rooftops • ramps to the upper roof • billboard scaffold rails • high cables • helipad • fan updrafts', build: buildTwilightArena },
];

const cache = new Map<string, Arena>();
export function getArena(id: string): Arena {
  let a = cache.get(id);
  if (!a) { a = ARENAS.find((x) => x.id === id)!.build(); cache.set(id, a); }
  return a;
}
