// Verifies that no vocal sample (or vocal source recording) is shared between tracks.
//   node tools/check_vocals.mjs
import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import url from 'url';

const root = path.dirname(path.dirname(url.fileURLToPath(import.meta.url)));
const out = await build({ entryPoints: [path.join(root, 'src/audio/tracks.ts')], bundle: true, format: 'esm', write: false, platform: 'neutral',
  plugins: [{ name: 'stub', setup(b) { b.onResolve({ filter: /engine$/ }, () => ({ path: 'engine', namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const SAMPLE_ROOT = {}; export class AudioEngine {}' })); } }] });
const mod = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/samples/manifest.json'), 'utf8'));
const py = fs.readFileSync(path.join(root, 'tools/build_samples.py'), 'utf8');
const source = {};
for (const m of py.matchAll(/'(\w+)':\s+\((\d+),/g)) source[m[1]] = m[2];
const NON_VOCAL = /^(scr\d|scrRec|crowd|brk\w+|kickReal|snareReal)$/;
const vocals = Object.keys(manifest).filter((k) => !NON_VOCAL.test(k));
const owner = {}; const srcOwner = {}; let bad = 0;
for (const t of mod.ALL_TRACKS) {
  const used = new Set();
  for (const def of Object.values(t.patterns)) {
    if (def.sample && vocals.includes(def.sample)) used.add(def.sample);
    for (const tok of def.grid.split(/[\s|+]+/)) { const n = tok.replace(/[!?]$/, '').replace(/[\^~].*$/, ''); if (vocals.includes(n)) used.add(n); }
  }
  const c = t.calls;
  for (const n of [c.start, ...c.score, c.tag, ...c.dunk, c.oop, c.funkReady, c.funkShot, c.callBall, c.oppScore, c.overtime, ...c.win, c.lose]) {
    if (!vocals.includes(n)) { console.log(`${t.id}: call "${n}" is not a vocal sample`); bad++; }
    used.add(n);
  }
  for (const n of used) {
    if (owner[n] && owner[n] !== t.id) { console.log(`sample ${n} used by ${owner[n]} and ${t.id}`); bad++; }
    owner[n] = t.id;
    const s = source[n];
    if (srcOwner[s] && srcOwner[s] !== t.id) { console.log(`recording ${s} (${n}) used by ${srcOwner[s]} and ${t.id}`); bad++; }
    srcOwner[s] = t.id;
  }
  console.log(`${t.title.padEnd(16)} ${[...used].sort().join(' ')}`);
}
console.log(bad ? `${bad} problem(s)` : 'OK: every vocal sample and recording belongs to exactly one track');
process.exit(bad ? 1 : 0);
