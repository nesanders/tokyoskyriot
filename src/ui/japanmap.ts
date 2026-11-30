import type { Team } from '../game/teams';

// Stylised SVG map of Japan with the six (fictional) courts pinned on it and the trip each
// visiting crew makes to the match court. Coastlines are hand-simplified lon/lat outlines.

type LL = [number, number];

const HOKKAIDO: LL[] = [
  [141.9, 45.5], [142.6, 45.0], [143.5, 44.2], [144.6, 43.95], [145.3, 44.3], [145.1, 43.6], [145.8, 43.4], [145.2, 43.2],
  [144.3, 42.95], [143.3, 42.05], [142.4, 42.4], [141.7, 42.6], [141.2, 42.35], [141.0, 41.8], [140.4, 41.5], [140.0, 41.4],
  [139.9, 42.0], [140.3, 42.4], [140.5, 43.2], [141.3, 43.2], [141.4, 43.8], [141.7, 44.3], [141.6, 45.0], [141.7, 45.4],
];
const HONSHU: LL[] = [
  [140.9, 41.5], [141.5, 41.4], [141.4, 40.6], [141.9, 40.0], [142.05, 39.5], [141.6, 38.7], [141.5, 38.3], [140.95, 38.1],
  [141.0, 37.3], [140.9, 36.9], [140.6, 36.3], [140.85, 35.75], [140.4, 35.25], [139.85, 34.9], [139.85, 35.35], [139.65, 35.15],
  [139.15, 35.25], [139.1, 34.9], [138.8, 34.6], [138.75, 35.05], [138.3, 34.6], [137.3, 34.65], [136.85, 34.75], [136.85, 34.3],
  [136.3, 34.1], [135.8, 33.45], [135.35, 33.65], [135.1, 33.9], [135.15, 34.3], [135.45, 34.65], [134.8, 34.7], [134.2, 34.65],
  [133.6, 34.45], [133.0, 34.35], [132.4, 34.25], [131.9, 33.95], [131.3, 33.95], [130.9, 33.95], [130.95, 34.35], [131.4, 34.45],
  [131.8, 34.75], [132.6, 35.4], [133.3, 35.55], [134.3, 35.55], [135.2, 35.7], [135.8, 35.55], [136.05, 35.95], [136.7, 36.55],
  [136.75, 37.2], [137.3, 37.55], [137.0, 36.85], [137.45, 36.8], [138.3, 37.15], [139.0, 37.9], [139.5, 38.5], [139.85, 39.2],
  [139.75, 39.9], [140.0, 40.6], [140.3, 41.15], [140.65, 40.9],
];
const SHIKOKU: LL[] = [
  [132.55, 32.95], [133.0, 32.75], [133.3, 33.35], [133.65, 33.5], [134.2, 33.25], [134.4, 33.6], [134.7, 33.85], [134.6, 34.2],
  [134.05, 34.35], [133.5, 34.25], [133.0, 33.95], [132.65, 33.85], [132.05, 33.35], [132.4, 33.3],
];
const KYUSHU: LL[] = [
  [130.9, 33.9], [131.5, 33.6], [131.7, 33.2], [131.9, 32.7], [131.5, 31.9], [131.4, 31.4], [131.1, 31.0], [130.75, 31.05],
  [130.65, 31.4], [130.2, 31.25], [130.15, 31.9], [130.55, 32.6], [130.2, 32.85], [129.8, 32.7], [129.65, 33.15], [130.0, 33.45],
  [130.45, 33.6],
];

/** Where each court sits. The courts are fictional; the towns they are modelled on are real. */
export const COURT_SITES: Record<string, { ll: LL; town: string; anchor?: 'start' | 'end' }> = {
  skydeck: { ll: [139.7, 35.66], town: 'Tokyo rooftops' },
  canal: { ll: [135.5, 34.69], town: 'Osaka waterways', anchor: 'end' },
  shrine: { ll: [137.25, 36.14], town: 'Hida mountain festival' },
  street: { ll: [133.2, 34.41], town: 'Seto harbor town', anchor: 'end' },
  isle: { ll: [133.7, 31.7], town: 'adrift over the Hyuga Sea', anchor: 'end' },
  daybreak: { ll: [140.73, 41.77], town: 'Hakodate-style hills' },
};

const W = 420, H = 470;
const LON0 = 129.2, LAT0 = 45.8, K = 24.5;
const proj = ([lon, lat]: LL): [number, number] => [(lon - LON0) * K, (LAT0 - lat) * K * 1.22];
const path = (pts: LL[]) => 'M' + pts.map((p) => proj(p).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z';

/** Great-circle distance in km. */
function km(a: LL, b: LL) {
  const r = Math.PI / 180;
  const h = Math.sin((b[1] - a[1]) * r / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin((b[0] - a[0]) * r / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Straight-line distance between two courts. */
export const courtKm = (a: string, b: string) => km(COURT_SITES[a].ll, COURT_SITES[b].ll);

interface Trip { mode: string; hours: number; km: number }
export function trip(from: string, to: string): Trip {
  const d = km(COURT_SITES[from].ll, COURT_SITES[to].ll);
  if (from === 'isle' || to === 'isle') return { mode: 'SKY-SKIFF', km: d, hours: d / 160 + 0.5 };
  if (d > 750) return { mode: 'RED-EYE FLIGHT', km: d, hours: d / 700 + 2 };
  if (d < 120) return { mode: 'NIGHT BUS', km: d, hours: d / 60 };
  return { mode: 'SHINKANSEN', km: d, hours: d / 230 + 0.3 };
}

export const fmtH = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m`);

/**
 * The map. `mine` and `rival` are the two crews; `court` is the match venue. Any crew not
 * playing at home travels: its route is drawn with a moving marker.
 */
export function japanMap(mine: Team, rival: Team | null, court: string, allTeams: Team[]): string {
  const crews = rival ? [mine, rival] : [mine];
  const [cx, cy] = proj(COURT_SITES[court].ll);
  let routes = '', pins = '', legend = '';
  // all six courts as quiet pins
  for (const t of allTeams) {
    const site = COURT_SITES[t.home];
    if (!site) continue;
    const [x, y] = proj(site.ll);
    const active = crews.includes(t) || t.home === court;
    pins += `<g class="pin${active ? ' on' : ''}" style="--c:${t.colors.css}">`
      + (t.home === 'isle' ? `<ellipse cx="${x}" cy="${y + 4}" rx="11" ry="3.5" class="cloud"/>` : '')
      + `<circle cx="${x}" cy="${y}" r="${active ? 5.5 : 3.5}"/>`
      + `<text x="${x + (site.anchor === 'end' ? -9 : 9)}" y="${y + 3.5}" text-anchor="${site.anchor ?? 'start'}">${t.short}</text></g>`;
  }
  crews.forEach((t, i) => {
    if (t.home === court) {
      legend += `<div class="trow" style="--c:${t.colors.css}"><b>${t.short}</b> play at home</div>`;
      return;
    }
    const tr = trip(t.home, court);
    const [x0, y0] = proj(COURT_SITES[t.home].ll);
    // arc bowed to one side so two routes into the same court stay apart
    const mx = (x0 + cx) / 2, my = (y0 + cy) / 2;
    const dx = cx - x0, dy = cy - y0, len = Math.hypot(dx, dy) || 1;
    const bow = Math.min(70, len * 0.28) * (i === 0 ? 1 : -1);
    const qx = mx - dy / len * bow, qy = my + dx / len * bow;
    const d = `M${x0.toFixed(1)},${y0.toFixed(1)} Q${qx.toFixed(1)},${qy.toFixed(1)} ${cx.toFixed(1)},${cy.toFixed(1)}`;
    const dur = (2.2 + len / 120).toFixed(2);
    routes += `<path d="${d}" class="route" style="--c:${t.colors.css}"/>`
      + `<g style="--c:${t.colors.css}" class="mover"><circle r="5.5"/><circle r="2" class="core"/>`
      + `<animateMotion dur="${dur}s" repeatCount="indefinite" path="${d}" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="linear"/></g>`;
    legend += `<div class="trow" style="--c:${t.colors.css}"><b>${t.short}</b> ${tr.mode} · ${Math.round(tr.km)} km · ${fmtH(tr.hours)}</div>`;
  });
  const site = COURT_SITES[court];
  return `<div class="jmap"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">`
    + base() + routes + venue(cx, cy) + pins
    + `<text x="${W - 12}" y="${H - 14}" text-anchor="end" class="jtitle">日本 · ROAD TRIP</text></svg>`
    + `<div class="jleg"><div class="tvenue">MATCH AT <b>${site.town.toUpperCase()}</b></div>${legend}</div></div>`;
}

const venue = (cx: number, cy: number) => `<g class="venue"><circle cx="${cx}" cy="${cy}" r="11"/><circle cx="${cx}" cy="${cy}" r="11" class="ring"/></g>`;

/** Land and a few decorative grid lines (lat/lon every 2 degrees). */
function base() {
  const land = [HOKKAIDO, HONSHU, SHIKOKU, KYUSHU].map((p) => `<path d="${path(p)}"/>`).join('');
  let grid = '';
  for (let lon = 130; lon <= 146; lon += 2) { const [x] = proj([lon, 0]); grid += `<line x1="${x}" y1="0" x2="${x}" y2="${H}"/>`; }
  for (let lat = 32; lat <= 46; lat += 2) { const [, y] = proj([0, lat]); grid += `<line x1="0" y1="${y}" x2="${W}" y2="${y}"/>`; }
  return `<g class="grid">${grid}</g><g class="land">${land}</g>`;
}

/**
 * Road Trip route: legs already travelled are solid, the next leg is animated, later legs are
 * faint. Stops are numbered; the last stop (home) is the final.
 */
export function routeMap(crew: Team, stops: { court: string; label: string }[], idx: number, allTeams: Team[]): string {
  let legs = '', marks = '', mover = '';
  let from = crew.home;
  stops.forEach((st, i) => {
    const [x0, y0] = proj(COURT_SITES[from].ll), [x1, y1] = proj(COURT_SITES[st.court].ll);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, len = Math.hypot(x1 - x0, y1 - y0) || 1;
    // the homecoming leg bows the other way so it doesn't retrace the trip
    const bow = Math.min(55, len * 0.22) * (i === stops.length - 1 ? -1 : 1);
    const d = `M${x0.toFixed(1)},${y0.toFixed(1)} Q${(mx - (y1 - y0) / len * bow).toFixed(1)},${(my + (x1 - x0) / len * bow).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
    const state = i < idx ? 'done' : i === idx ? 'next' : 'todo';
    legs += `<path d="${d}" class="leg ${state}"/>`;
    if (state === 'next') {
      mover = `<g class="mover"><circle r="6"/><circle r="2.2" class="core"/><animateMotion dur="${(2.4 + len / 110).toFixed(2)}s" repeatCount="indefinite" path="${d}" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="linear"/></g>`;
    }
    const final = i === stops.length - 1;
    if (!final) marks += `<g class="stopno ${state}"><circle cx="${x1}" cy="${y1}" r="8"/><text x="${x1}" y="${y1 + 3.6}" text-anchor="middle">${state === 'done' ? '✓' : i + 1}</text></g>`;
    from = st.court;
  });
  let pins = '';
  for (const t of allTeams) {
    const site = COURT_SITES[t.home];
    if (!site) continue;
    const [x, y] = proj(site.ll);
    const home = t.home === crew.home;
    pins += `<g class="pin on${home ? ' home' : ''}" style="--c:${t.colors.css}">`
      + (t.home === 'isle' ? `<ellipse cx="${x}" cy="${y + 4}" rx="11" ry="3.5" class="cloud"/>` : '')
      + (home ? `<circle cx="${x}" cy="${y}" r="7"/>` : '')
      + `<text x="${x + (site.anchor === 'end' ? -12 : 12)}" y="${y + 3.5}" text-anchor="${site.anchor ?? 'start'}">${home ? '★ ' : ''}${t.short}</text></g>`;
  }
  const next = stops[Math.min(idx, stops.length - 1)];
  const [vx, vy] = proj(COURT_SITES[next.court].ll);
  return `<div class="jmap trip" style="--c:${crew.colors.css}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">`
    + base() + legs + (idx < stops.length ? venue(vx, vy) : '') + mover + marks + pins
    + `<text x="${W - 12}" y="${H - 14}" text-anchor="end" class="jtitle">日本 · ROAD TRIP</text></svg></div>`;
}
