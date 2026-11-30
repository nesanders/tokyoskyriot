import { TEAMS, teamById, type Team } from './teams';
import { COURT_SITES, courtKm } from '../ui/japanmap';

// Road Trip: take your crew across the map and beat each of the other five crews on their own
// court, then defend your home court in a final rematch. Pure data + persistence; main.ts drives
// the menus and matches.

export type TwistId = 'opener' | 'margin' | 'crowd' | 'sprint' | 'showdown' | 'homecoming';
export interface Twist {
  id: TwistId; name: string; desc: string;
  /** added to the AI difficulty (0..1 scale) */
  diff: number;
  /** match length override, seconds */
  length?: number;
  /** required winning margin */
  margin?: number;
}

export const TWISTS: Record<TwistId, Twist> = {
  opener: { id: 'opener', name: 'OPENING NIGHT', desc: 'Just win.', diff: 0 },
  margin: { id: 'margin', name: 'PROVE IT', desc: 'Win by 5 or more.', diff: 0, margin: 5 },
  crowd: { id: 'crowd', name: 'HOSTILE CROWD', desc: 'The home crew plays a level up.', diff: 0.25 },
  sprint: { id: 'sprint', name: 'LAST TRAIN', desc: 'Two-minute game: catch the last train out.', diff: 0.1, length: 120 },
  showdown: { id: 'showdown', name: 'SHOWDOWN', desc: 'A level up, and win by 3.', diff: 0.25, margin: 3 },
  homecoming: { id: 'homecoming', name: 'HOMECOMING', desc: 'Rematch on your home court against your toughest rival. A level up.', diff: 0.3 },
};
const ORDER: TwistId[] = ['opener', 'margin', 'crowd', 'sprint', 'showdown'];

export interface StopResult { score: [number, number]; attempts: number }
export interface Stop { court: string; rival: string; twist: TwistId; result?: StopResult }
export interface Trip { crew: string; stops: Stop[]; idx: number; attempts: number }

const KEY = 'tsr.roadtrip';
const DONE_KEY = 'tsr.roadtrip.done';

/** Nearest-neighbour route from home through the other five home courts, then home for the final. */
export function planTrip(crewId: string): Trip {
  const crew = teamById(crewId);
  const left = TEAMS.filter((t) => t.id !== crew.id && COURT_SITES[t.home]);
  const stops: Stop[] = [];
  let at = crew.home;
  while (left.length) {
    left.sort((a, b) => courtKm(at, a.home) - courtKm(at, b.home));
    const next = left.shift()!;
    stops.push({ court: next.home, rival: next.id, twist: ORDER[stops.length] });
    at = next.home;
  }
  // the final's opponent is decided when you get there (your closest call so far)
  stops.push({ court: crew.home, rival: '', twist: 'homecoming' });
  return { crew: crew.id, stops, idx: 0, attempts: 0 };
}

/** Rival for a stop. The homecoming rival is the crew that came closest to beating you. */
export function stopRival(trip: Trip, i = trip.idx): Team {
  const s = trip.stops[i];
  if (s.rival) return teamById(s.rival);
  let best: Stop | null = null;
  for (const p of trip.stops.slice(0, -1)) {
    if (!p.result) continue;
    const m = p.result.score[0] - p.result.score[1];
    const bm = best?.result ? best.result.score[0] - best.result.score[1] : 1e9;
    if (!best || m < bm || (m === bm && p.result.attempts > best.result!.attempts)) best = p;
  }
  return teamById(best?.rival ?? trip.stops[0].rival);
}

export function judge(trip: Trip, score: [number, number]): { passed: boolean; reason: string } {
  const tw = TWISTS[trip.stops[trip.idx].twist];
  const margin = score[0] - score[1];
  if (margin <= 0) return { passed: false, reason: 'You lost this one.' };
  if (tw.margin && margin < tw.margin) return { passed: false, reason: `Won by ${margin}, but this stop needs ${tw.margin}.` };
  return { passed: true, reason: tw.margin ? `Won by ${margin}.` : 'Stop cleared.' };
}

/** Record a finished match. Returns whether the stop was cleared. */
export function recordResult(trip: Trip, score: [number, number]) {
  trip.attempts++;
  const v = judge(trip, score);
  const s = trip.stops[trip.idx];
  if (v.passed) {
    if (!s.rival) s.rival = stopRival(trip).id; // lock in the homecoming opponent
    s.result = { score, attempts: trip.attempts };
    trip.idx++;
    trip.attempts = 0;
  }
  saveTrip(trip);
  if (finished(trip)) markDone(trip.crew);
  return v;
}

export const finished = (trip: Trip) => trip.idx >= trip.stops.length;

export function loadTrip(): Trip | null {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Trip | null;
    if (t && Array.isArray(t.stops) && TEAMS.some((x) => x.id === t.crew)) return t;
  } catch { /* corrupt or blocked */ }
  return null;
}
export function saveTrip(trip: Trip | null) {
  try { if (trip) localStorage.setItem(KEY, JSON.stringify(trip)); else localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** Crews that have finished a road trip. */
export function tripsDone(): string[] {
  try { return JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]'); } catch { return []; }
}
function markDone(crew: string) {
  const d = new Set(tripsDone()); d.add(crew);
  try { localStorage.setItem(DONE_KEY, JSON.stringify([...d])); } catch { /* ignore */ }
}
