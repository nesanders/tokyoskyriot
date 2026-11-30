import * as THREE from 'three';
import { nearFadeTree } from '../render/toon';
import { COLORS } from '../config';
import type { Arena } from './kit';
import { buildRooftopArena } from './arena';
import { buildCanalArena } from './canal';
import { buildShrineArena } from './shrine';
import { buildStreetArena } from './street';
import { buildIsleArena } from './isle';
import { buildDaybreakArena } from './daybreak';

export interface ArenaInfo { id: string; name: string; short: string; blurb: string; build: () => Arena; }

export const ARENAS: ArenaInfo[] = [
  { id: 'skydeck', name: 'SHIBUYA SKYDECK', short: 'SKYDECK', blurb: 'Golden-hour rooftop bowl • rail ring • wall boards • drones', build: buildRooftopArena },
  { id: 'canal', name: 'CANAL UNDERPASS', short: 'CANAL', blurb: 'Rainy night storm drain • giant banks • pipe gap rails • currents • geyser', build: buildCanalArena },
  { id: 'shrine', name: 'MATSURI SHRINE', short: 'SHRINE', blurb: 'Festival night • torii beam rails • stair rails • taiko drums (hit them on the beat) • parade float', build: buildShrineArena },
  { id: 'street', name: 'HARBOR SHOTENGAI', short: 'SHOTENGAI', blurb: 'Evening shopping street • wall-ride the shopfronts • awning rails • seawall bowls • delivery truck on the cross street', build: buildStreetArena },
  { id: 'isle', name: 'CLOUDREACH ISLE', short: 'CLOUDREACH', blurb: 'Floating island above the clouds • grassy banks • updrafts onto rock mesas • rope rails • wind gusts • sky-skiff', build: buildIsleArena },
  { id: 'daybreak', name: 'DAYBREAK HEIGHTS', short: 'DAYBREAK', blurb: 'Hillside town at sunrise • grassy bank and stair handrails • rideable retaining wall • sloping streets up to the terrace guardrail • delivery van', build: buildDaybreakArena },
];

// Arenas bake the current crews' colours and names into hoops, tag spots and signs, so the
// cache is keyed by crew pairing; switching crews drops the arenas built for the old pairing.
const cache = new Map<string, Arena>();
let cachePair = '';
export function getArena(id: string): Arena {
  const pair = `${COLORS.teamA.short}|${COLORS.teamB.short}`;
  if (pair !== cachePair) {
    for (const a of cache.values()) a.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    cache.clear();
    cachePair = pair;
  }
  let a = cache.get(id);
  if (!a) {
    a = (ARENAS.find((x) => x.id === id) ?? ARENAS[0]).build();
    // fences, truss, tubes and props dissolve when the chase camera gets right up against them
    nearFadeTree(a.group);
    cache.set(id, a);
  }
  return a;
}
export const arenaKey = (id: string) => `${id}|${COLORS.teamA.short}|${COLORS.teamB.short}`;
