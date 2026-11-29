import type { Track } from './sequencer';

// Hand-written songs. Each grid token is a 16th note; '|' separates bars for readability.
// All compositions are original.

const rest = (bars: number) => Array(bars * 16).fill('.').join(' ');
const at = (bar: number, totalBars: number, content: string) => [rest(bar), content, rest(totalBars - bar - 1)].filter(Boolean).join(' ');

// ---------------------------------------------------------------------------
// 1. SKYDECK BOUNCE — 134 BPM, F minor. Breakbeat funk, slap bass, wah, brass, chopped vox.
// ---------------------------------------------------------------------------
const FM9 = 'Ab3+C4+Eb4+G4', BB9 = 'Ab3+C4+D4+F4', DBM7 = 'Ab3+C4+Db4+F4', EB6 = 'G3+Bb3+C4+Eb4';
const BBM9 = 'Db4+F4+Ab4+C5', EB9 = 'G3+Db4+F4+Bb4', ABM7 = 'C4+Eb4+G4', GBM7 = 'Bb3+Db4+F4', C7S9 = 'E3+Bb3+Eb4';

export const SKYDECK_BOUNCE: Track = {
  id: 'skydeck', title: 'SKYDECK BOUNCE', artist: 'DJ KANPAI', bpm: 134, swing: 0.1,
  patterns: {
    kick: { ch: 'drums', sample: 'kick', gain: 0.55, grid:
      'X . . x . . . . . . X . . . . . | X . . x . . . . . . X . . x . .' },
    snare: { ch: 'drums', sample: 'snare', gain: 0.45, grid:
      '. . . . X . . o . o . . X . . o | . o . . X . . o . . . . X . o .' },
    // real breakbeat, sliced into 16ths and re-sequenced (sped up from 120 like an old sampler)
    brkA: { ch: 'drums', sample: 'brkFunk', slices: 16, srcBpm: 120, gain: 0.9, grid:
      '0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 | 0 1 2 3 4 5 6 7 8 9 10 11 4 5 14~2 15~4' },
    brkB: { ch: 'drums', sample: 'brkFunk', slices: 16, srcBpm: 120, gain: 0.9, grid:
      '0 1 2 3 4 5 6 7 0 1 10 11 12 13 14 15 | 0 1 2 3 4 4 6 7 8 9 10 11 4~2 . 12~4 .' },
    brkBreak: { ch: 'drums', sample: 'brkFunk', slices: 16, srcBpm: 120, gain: 0.85, grid:
      '0 . . . . . . . 8 . . . . . . . | 0 . . . 4 . . . 8 . . 11 12~2 . 12~4 .' },
    realSnare: { ch: 'drums', sample: 'snareReal', gain: 0.5, grid: '. . . . X . . . . . . . X . . .' },
    realKick: { ch: 'drums', sample: 'kickReal', gain: 0.6, grid: 'X . . . . . . . . . X . . . . . | X . . . . . . . . . X . . x . .' },
    hat: { ch: 'perc', sample: 'hat', grid: 'x o x o x o x o x o x o x o x o' },
    ohat: { ch: 'perc', sample: 'ohat', grid: '. . . . . . . . . . . . . . x . | . . . . . . x . . . . . . . x .', gain: 0.7 },
    clap: { ch: 'drums', sample: 'clap', grid: '. . . . X . . . . . . . X . . .', gain: 0.7 },
    shaker: { ch: 'perc', sample: 'shaker', grid: 'o x o x o x o x o x o x o x o x', pan: -0.4 },
    crash: { ch: 'perc', sample: 'crash', grid: at(0, 8, 'X ' + rest(1).slice(2)), gain: 0.7 },
    fill: { ch: 'drums', grid: at(7, 8, 'tomH . tomH . snare . tomL tomL snare2 . snare2 snare2 tomL snare2 snare2~3 snare2~4') },
    bassA: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'F1! - . F2? . . F1 . . F1 . Ab1 Bb1 . C2 Eb2?',
      'Bb1! - . Bb2? . . Bb1 . . Bb1 . Db2 D2 . F2 Ab1',
      'F1! - . F2? . . F1 . . F1 . Ab1 Bb1 . C2 Eb2?',
      'Db2! - . Db2? . . Eb2! - . Eb2? . C2 . Bb1 Ab1 G1',
    ].join(' | ') },
    epA: { ch: 'keys', sample: 'ep', legato: true, grid: [
      `. . ${FM9} - . . . ${FM9}? . . ${FM9} - . . . .`,
      `. . ${BB9} - . . . ${BB9}? . . ${BB9} - . . . .`,
      `. . ${FM9} - . . . ${FM9}? . . ${FM9} - . . . .`,
      `. . ${DBM7} - . . . ${DBM7}? . . ${EB6} - . ${EB6}? . .`,
    ].join(' | ') },
    epIntro: { ch: 'keys', sample: 'ep', legato: true, gain: 0.8, grid: [
      `${FM9} - - - - - - - - - - - - - - -`, `${BB9} - - - - - - - - - - - - - - -`,
      `${FM9} - - - - - - - - - - - - - - -`, `${DBM7} - - - - - - - ${EB6} - - - - - - -`,
    ].join(' | ') },
    wahA: { ch: 'guitar', sample: 'wah', grid: [
      '. F3 . F3? F3 . F3? . . F3 . F3? F3 . F3? .', '. Bb2 . Bb2? Bb2 . Bb2? . . Bb2 . Bb2? Bb2 . Bb2? .',
      '. F3 . F3? F3 . F3? . . F3 . F3? F3 . F3? .', '. Db3 . Db3? Db3 . Db3? . . Eb3 . Eb3? Eb3 . Eb3? .',
    ].join(' | ') },
    voxA: { ch: 'vox', grid: [
      'ohyeah! . . . . . . . . . . . . . . .', '. . . . heyF . . . . . . . heyF2 . . .',
      '. . . . . . . . scatDoom scatDoom . scatBap . . . .', 'letsgo! . . . . . . . yeah~4 . . . fresh . . .',
    ].join(' | ') },
    scrFill: { ch: 'fx', grid: at(7, 8, 'scr2 . . . scr4 scr4 . . scr1 . . . scr5 . . .'), gain: 0.8 },
    // chorus
    bassB: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'Db2! - . Db2? . . Db1 . . Db2 . Ab1 . Db2 . C2', 'Eb2! - . Eb2? . . Eb1 . . Eb2 . Bb1 . Eb2 . D2',
      'C2! - . C2? . . C1 . . C2 . G1 . Bb1 . C2', 'F1! - . F2? . . F1 . . F1 . Ab1 Bb1 . C2 Eb2',
    ].join(' | ') },
    brassB: { ch: 'brass', sample: 'brass', legato: true, grid: [
      'F4+Ab4+C5! - . . . . . F4+Ab4+C5? . . F4+Ab4+C5! . . . . .', 'G4+Bb4+Eb5! - . . . . . G4+Bb4+Eb5? . . G4+Bb4+Eb5! . . . . .',
      'G4+Bb4+Eb5! - . . . . . G4+Bb4+Eb5? . . G4+Bb4+Eb5! . . . . .', 'Ab4+C5+F5! - . . . . . . . . Ab4+C5+F5! . Ab4+C5+F5! . . .',
    ].join(' | ') },
    leadB: { ch: 'lead', sample: 'lead', legato: true, grid: [
      'C5 - . Eb5 - . F5 - - . Eb5 . C5 - . .', 'Bb4 - . C5 - . Eb5 - - . G5 . F5 - Eb5 .',
      'C5 - . Bb4 - . G4 - - . Bb4 . C5 - . Eb5', 'F5 - - - - - . . Eb5 . F5 . Ab5 - F5 .',
    ].join(' | ') },
    epB: { ch: 'keys', sample: 'ep', legato: true, gain: 0.7, grid: [
      `${DBM7} - - - . . ${DBM7}? . . . ${DBM7} - . . . .`, `${EB6} - - - . . ${EB6}? . . . ${EB6} - . . . .`,
      `G3+Bb3+Eb4 - - - . . G3+Bb3+Eb4? . . . G3+Bb3+Eb4 - . . . .`, `${FM9} - - - . . ${FM9}? . . . ${FM9} - . . . .`,
    ].join(' | ') },
    voxB: { ch: 'vox', grid: [
      'yeah! . . . . . . . . . . . ahh . ahh .', 'heyFLong . . . . . . . . . . . woohoo . . .',
      'ohyeah3 . . . . . . . scatDa scatDa . scatDa^3 . . . .', 'ahYeah! . . . . . . . heyF~2 . heyF~2 . yeah^5~4 . . .',
    ].join(' | ') },
    soulPad: { ch: 'pad', sample: 'soulAh', legato: true, gain: 0.55, grid:
      'F4 - - - - - - - - - - - - - - - | Eb4 - - - - - - - - - - - - - - - | Eb4 - - - - - - - - - - - - - - - | F4 - - - - - - - - - - - - - - -' },
    soulIntro: { ch: 'pad', sample: 'soulBb', legato: true, gain: 0.6, grid:
      'Bb3 - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - | Ab3 - - - - - - - - - - - - - - - . . . . . . . . . . . . . . . .' },
    // intro + break
    vinyl: { ch: 'fx', grid: 'vinyl ' + rest(2).slice(2), gain: 0.8 },
    scratchIntro: { ch: 'fx', grid: [rest(1), 'scr1 . . . . . . . . . . . scr3 . . .', rest(1), '. . . . . . . . scr5 . . . . . . .'].join(' | ') },
    riser: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.8 },
    voxIntro: { ch: 'vox', grid: [rest(3), '. . . . . . . . heyF~2 . heyF . ahYeah! . . .'].join(' | ') },
    kickBreak: { ch: 'drums', sample: 'kick', grid: 'X . . . . . . . . . . . . . . . | X . . . . . . . . . X . . . . .' },
    orchBreak: { ch: 'brass', sample: 'orch', grid: 'F3! . . . . . . . . . . F3 . . . . | . . . . . . . . Db3! . . . Eb3! . . .' },
    padBreak: { ch: 'pad', sample: 'pad', legato: true, grid: `${FM9} - - - - - - - - - - - - - - - | ${BB9} - - - - - - - - - - - - - - -` },
    voxBreak: { ch: 'vox', grid: [
      'scatDoom4 . . . . . . . . . . . . . . .', 'scatBam . . . . . . . scatBomb . . . . . . .',
      'ohMyGod . . . . . . . . . . . . . . .', 'heyF~2 . heyF~2 . heyF~4 . heyF~4 . letsgo! . . . . . . .',
    ].join(' | ') },
    scratchBreak: { ch: 'fx', grid: [rest(1), '. . . . . . . . scr2 . . . . . . .', rest(1), 'scrRec . . . scr4 . . . . . . . . . . .'].join(' | ') },
    riserBreak: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.7 },

    // ---- bridge (C): new progression Bbm9 | Eb9 | Abmaj7 | Db - Gb/C7#9
    epC: { ch: 'keys', sample: 'ep', legato: true, grid: [
      `. . ${BBM9} - . . . ${BBM9}? . . ${BBM9} - . . . .`, `. . ${EB9} - . . . ${EB9}? . . ${EB9} - . . . .`,
      `. . ${ABM7} - . . . ${ABM7}? . . ${ABM7} - . . . .`, `. . ${DBM7} - . . ${GBM7} - . . ${C7S9} - . ${C7S9}? . .`,
    ].join(' | ') },
    bassC: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'Bb1! - . Bb2? . . Bb1 . Ab1 . Bb1 . Db2 . F2 Ab1', 'Eb2! - . Eb2? . . Eb1 . Db2 . Eb2 . G1 . Bb1 Db2',
      'Ab1! - . Ab2? . . Ab1 . G1 . Ab1 . C2 . Eb2 C2', 'Db2! - . Db2? . . Gb1! - . Gb1? . C2! - . E2 G2',
    ].join(' | ') },
    leadC: { ch: 'lead', sample: 'lead', legato: true, grid: [
      'F5 - - . Eb5 . Db5 - - - . C5 . Db5 Eb5 .', 'G5 - - - . F5 . Eb5 - - . Db5 . Eb5 - .',
      'C5 - - . Eb5 . Ab5 - - - . G5 . Eb5 - .', 'F5 - - - - - . . E5 - - . G5 - Bb5 .',
    ].join(' | ') },
    voxC: { ch: 'vox', grid: [
      'scatDa . scatDa . . . scatBap . scatDa . scatDa . scatBap . . .', '. . . . soulAh^-2 . . . . . . . heyF . . .',
      'scatDoom scatDoom . scatBap . . scatDa . scatDoom scatDoom . scatBap . . . .', 'ohyeah3 . . . . . . . scr2 . . . yeah~4 . . .',
    ].join(' | ') },
    brkC: { ch: 'drums', sample: 'brkFunk', slices: 16, srcBpm: 120, gain: 0.9, grid:
      '0 1 2 3 8 9 6 7 0 1 2 3 8 9 14 15 | 0 1 2 3 8 9 6 7 4 5 2 3 12~2 13 14~4 .' },
    soulC: { ch: 'pad', sample: 'soulBb', legato: true, gain: 0.5, grid:
      'Bb3 - - - - - - - - - - - - - - - | Bb3 - - - - - - - - - - - - - - - | Ab3 - - - - - - - - - - - - - - - | Ab3 - - - - - - - - - - - - - - -' },
    // ---- drop: drums + bass + vocal stutters
    voxDrop: { ch: 'vox', grid: [
      'letsgo! . . . . . . . . . . . . . . .', 'heyF~4 . heyF~4 . . . . . heyF~2 . heyF~2 . heyF~4 . heyF~4 .',
      'fresh . . . . . . . ahh~2 . ahh~2 . ahh~4 . . .', 'ohMyGod . . . . . . . scr5 . . . . . . .',
    ].join(' | ') },
    // ---- solo: brass calls, lead answers (over the A changes)
    brassSolo: { ch: 'brass', sample: 'brass', legato: true, grid: [
      'C5+Eb5+G5! . . C5+Eb5+G5 . . . . . . . . . . . .', '. . . . . . . . Ab4+C5+F5! . Ab4+C5+F5 . . . . .',
      'C5+Eb5+G5! . . C5+Eb5+G5 . . . . . . . . . . . .', 'Db5+F5+Ab5! . Db5+F5+Ab5 . Eb5+G5+Bb5! - - - . . . . . . . .',
    ].join(' | ') },
    leadSolo: { ch: 'lead', sample: 'lead', legato: true, grid: [
      '. . . . . . . . F5 Ab5 C6 Ab5 F5 . Eb5 .', 'C5 - - - - - . . . . . . . . . .',
      '. . . . . . . . Ab5 G5 F5 Eb5 C5 . Bb4 .', 'C5 - - . Eb5 - - . F5 - - - - - - -',
    ].join(' | ') },
    // ---- outro
    voxOutro: { ch: 'vox', grid: [
      'ohyeah . . . . . . . . . . . . . . .', '. . . . . . . . heyF . . . heyF2 . . .',
      'ahYeah . . . . . . . . . . . . . . .', 'scrRec . . . . . . . . . . . . . . .',
    ].join(' | ') },
  },
  song: [
    { name: 'intro', bars: 4, play: ['hat', 'epIntro', 'vinyl', 'scratchIntro', 'riser', 'voxIntro', 'soulIntro'] },
    { name: 'A', bars: 8, play: ['brkA', 'kick', 'realKick', 'realSnare', 'ohat', 'crash', 'fill', 'scrFill', 'bassA', 'epA', 'wahA', 'voxA'] },
    { name: 'B', bars: 8, play: ['brkB', 'kick', 'snare', 'realSnare', 'clap', 'ohat', 'shaker', 'crash', 'fill', 'scrFill', 'bassB', 'brassB', 'leadB', 'epB', 'voxB', 'soulPad'] },
    { name: 'break', bars: 4, play: ['brkBreak', 'orchBreak', 'padBreak', 'voxBreak', 'scratchBreak', 'riserBreak', 'shaker'] },
    { name: 'A2', bars: 8, play: ['brkA', 'kick', 'realKick', 'realSnare', 'ohat', 'shaker', 'crash', 'fill', 'scrFill', 'bassA', 'epA', 'wahA', 'voxA', 'leadB'] },
    { name: 'B2', bars: 8, play: ['brkB', 'kick', 'snare', 'realSnare', 'clap', 'ohat', 'shaker', 'crash', 'fill', 'scrFill', 'bassB', 'brassB', 'leadB', 'epB', 'voxB', 'soulPad', 'wahA'] },
    { name: 'C', bars: 8, play: ['brkC', 'realKick', 'realSnare', 'shaker', 'crash', 'fill', 'bassC', 'epC', 'voxC', 'soulC'] },
    { name: 'C2', bars: 8, play: ['brkC', 'kick', 'realKick', 'realSnare', 'ohat', 'shaker', 'crash', 'fill', 'scrFill', 'bassC', 'epC', 'leadC', 'voxC', 'soulC'] },
    { name: 'drop', bars: 4, play: ['brkA', 'kick', 'realSnare', 'bassA', 'voxDrop', 'riserBreak'] },
    { name: 'solo', bars: 8, play: ['brkA', 'kick', 'realKick', 'realSnare', 'ohat', 'shaker', 'crash', 'fill', 'bassA', 'epA', 'brassSolo', 'leadSolo'] },
    { name: 'C3', bars: 8, play: ['brkC', 'kick', 'snare', 'realSnare', 'clap', 'ohat', 'shaker', 'crash', 'fill', 'scrFill', 'bassC', 'epC', 'leadC', 'voxC', 'soulC'] },
    { name: 'A3', bars: 8, play: ['brkB', 'kick', 'realKick', 'realSnare', 'ohat', 'crash', 'fill', 'scrFill', 'bassA', 'epA', 'wahA', 'voxA', 'soulIntro'] },
    { name: 'B3', bars: 8, transpose: 1, play: ['brkB', 'kick', 'snare', 'realSnare', 'clap', 'ohat', 'shaker', 'crash', 'fill', 'scrFill', 'bassB', 'brassB', 'leadB', 'epB', 'voxB', 'soulPad', 'wahA'] },
    { name: 'B4', bars: 8, transpose: 1, play: ['brkB', 'kick', 'snare', 'realSnare', 'clap', 'ohat', 'shaker', 'crash', 'fill', 'scrFill', 'bassB', 'brassB', 'leadB', 'epB', 'voxDrop', 'soulPad', 'wahA'] },
    { name: 'outro', bars: 4, play: ['brkBreak', 'epIntro', 'vinyl', 'voxOutro', 'padBreak', 'shaker'] },
  ],
  loopTo: 1,
};

// ---------------------------------------------------------------------------
// 2. NEON EXPRESS — 122 BPM, A minor. Four-on-the-floor electro funk.
// ---------------------------------------------------------------------------
const AM9 = 'C4+E4+G4+B4', D9 = 'F#3+A3+C4+E4', FMAJ7 = 'F3+A3+C4+E4', E7S9 = 'G#3+D4+G4+B4';
const DM9 = 'F3+A3+C4+E4', G13 = 'F3+B3+E4', CMAJ9 = 'E3+G3+B3+D4', FM7B = 'E3+A3+C4', BM7B5 = 'A3+D4+F4', E7S9b = 'G#3+D4+G4';

export const NEON_EXPRESS: Track = {
  id: 'neon', title: 'NEON EXPRESS', artist: 'MC TORA & THE GRIDLOCK', bpm: 122, swing: 0.06,
  patterns: {
    kick: { ch: 'drums', sample: 'kick', grid: 'X . . . X . . . X . . . X . . o' },
    clap: { ch: 'drums', sample: 'clap', grid: '. . . . X . . . . . . . X . . . | . . . . X . . . . . . . X . . x' },
    rim: { ch: 'perc', sample: 'rim', grid: '. . . x . . x . . x . . . . x .', gain: 0.6, pan: 0.3 },
    hat: { ch: 'perc', sample: 'hat', grid: 'o o x o o o x o o o x o o o x o' },
    ohat: { ch: 'perc', sample: 'ohat', grid: '. . x . . . x . . . x . . . x .', gain: 0.55 },
    shaker: { ch: 'perc', sample: 'shaker', grid: 'x o o x o o x o x o o x o o x o', pan: -0.4 },
    crash: { ch: 'perc', sample: 'crash', grid: at(0, 8, 'X ' + rest(1).slice(2)), gain: 0.6 },
    fill: { ch: 'drums', grid: at(7, 8, 'snare2 . snare2 . snare2 . snare2 snare2 snare2~2 . snare2~2 . snare2~4 . snare2~4 .') },
    bass: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'A1! . A2 . . A1 . A1 G1 . A1 . C2 . A1 G1', 'D2! . D3 . . D2 . D2 C2 . D2 . F#2 . D2 C2',
      'F1! . F2 . . F1 . F1 E1 . F1 . A1 . F1 E1', 'E1! . E2 . . E1 . E1 D1 . E1 . G#1 . B1 D2',
    ].join(' | ') },
    sub: { ch: 'bass', sample: 'sub', legato: true, gain: 0.6, grid: 'A1 - - - - - - - - - - - - - - - | D2 - - - - - - - - - - - - - - - | F1 - - - - - - - - - - - - - - - | E1 - - - - - - - - - - - - - - -' },
    ep: { ch: 'keys', sample: 'ep', legato: true, grid: [
      `. . ${AM9} . . . ${AM9}? . . . ${AM9} . . . ${AM9}? .`, `. . ${D9} . . . ${D9}? . . . ${D9} . . . ${D9}? .`,
      `. . ${FMAJ7} . . . ${FMAJ7}? . . . ${FMAJ7} . . . ${FMAJ7}? .`, `. . ${E7S9} . . . ${E7S9}? . . . ${E7S9} . . . ${E7S9}? .`,
    ].join(' | ') },
    pad: { ch: 'pad', sample: 'pad', legato: true, grid: `${AM9} - - - - - - - - - - - - - - - | ${D9} - - - - - - - - - - - - - - - | ${FMAJ7} - - - - - - - - - - - - - - - | ${E7S9} - - - - - - - - - - - - - - -` },
    lead: { ch: 'lead', sample: 'lead', legato: true, grid: [
      'E5 - . D5 . C5 . A4 - - . G4 . A4 - .', 'C5 - . D5 . E5 - . F#5 - . E5 . D5 - .',
      'C5 - . A4 . C5 . E5 - - - . D5 - C5 .', 'B4 - - - . G#4 . B4 . D5 . E5 - - - .',
    ].join(' | ') },
    brass: { ch: 'brass', sample: 'brass', legato: true, grid: [
      '. . . . . . . . . . . . E4+A4+C5! - . E4+A4+C5?', '. . . . . . . . . . . . F#4+A4+D5! - . F#4+A4+D5?',
      '. . . . . . . . . . . . F4+A4+C5! - . F4+A4+C5?', 'G#4+B4+E5! - . G#4+B4+E5! - . . . . . . . . . . .',
    ].join(' | ') },
    guitar: { ch: 'guitar', sample: 'wah', grid: [
      'A2? . A2 A2? . A2 . A2? A2? . A2 A2? . A2 . .', 'D3? . D3 D3? . D3 . D3? D3? . D3 D3? . D3 . .',
      'F2? . F2 F2? . F2 . F2? F2? . F2 F2? . F2 . .', 'E2? . E2 E2? . E2 . E2? E2? . E2 E2? . E2 . .',
    ].join(' | ') },
    voxA: { ch: 'vox', grid: [
      'alright! . . . . . . . . . . . . . . .', '. . . . . . . . whoo . . . . . . .',
      'ohyeahLow . . . . . . . . . . . heyF . heyF .', '. . . . . . . . scr3 . . . letsgo2! . . .',
    ].join(' | ') },
    voxB: { ch: 'vox', grid: [
      'yeah2! . . . . . . . . . . . ahYes^2 . . .', 'heyFLong^-1 . . . . . . . . . . . . . . .',
      'ahSung^-3 . . . . . . . . . . . . . . .', 'woohoo . . . . . . . fresh . . . yeah~4 . . .',
    ].join(' | ') },
    brk: { ch: 'drums', sample: 'brkFunk', slices: 16, srcBpm: 120, gain: 0.7, grid:
      '0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 | 0 1 2 3 4 5 6 7 8 9 10 11 12 13 12~2 14~4' },
    realKick: { ch: 'drums', sample: 'kickReal', gain: 0.5, grid: 'X . . . X . . . X . . . X . . .' },
    riser: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.7 },
    scratch: { ch: 'fx', grid: [rest(1), '. . . . . . . . scr5 . . . . . . .', rest(1), 'scr1 . . . . . . . scr2 . . . . . . .'].join(' | ') },
    kickIntro: { ch: 'drums', sample: 'kick', grid: 'x . . . x . . . x . . . x . . .', gain: 0.6 },

    // ---- bridge: Dm9 | G13 | Cmaj9 | Fmaj7 | Dm9 | G13 | Bm7b5 | E7#9
    bassC: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'D2! . D3 . . D2 . D2 C2 . D2 . F2 . D2 C2', 'G1! . G2 . . G1 . G1 F1 . G1 . B1 . G1 F1',
      'C2! . C3 . . C2 . C2 B1 . C2 . E2 . C2 B1', 'F1! . F2 . . F1 . F1 E1 . F1 . A1 . F1 E1',
      'D2! . D3 . . D2 . D2 C2 . D2 . F2 . D2 C2', 'G1! . G2 . . G1 . G1 F1 . G1 . B1 . G1 F1',
      'B1! . B2 . . B1 . B1 A1 . B1 . D2 . B1 A1', 'E1! . E2 . . E1 . E1 D1 . E1 . G#1 . B1 D2',
    ].join(' | ') },
    epC: { ch: 'keys', sample: 'ep', legato: true, grid: [DM9, G13, CMAJ9, FM7B, DM9, G13, BM7B5, E7S9b]
      .map((c) => `. . ${c} . . . ${c}? . . . ${c} . . . ${c}? .`).join(' | ') },
    leadC: { ch: 'lead', sample: 'lead', legato: true, grid: [
      'A4 - - . C5 - E5 - - - . D5 . C5 - .', 'B4 - - - . D5 . F5 - - - . E5 - D5 .',
      'E5 - - . D5 . B4 - - - . G4 . A4 B4 .', 'C5 - - - - - . . A4 - - - - - . .',
      'F5 - - . E5 - D5 - - - . C5 . D5 - .', 'G5 - - - . F5 . E5 - - . D5 . B4 - .',
      'D5 - - . C5 . A4 - - - . F4 . A4 - .', 'G#4 - - - - - - - B4 - - - D5 - E5 .',
    ].join(' | ') },
    voxC: { ch: 'vox', grid: [
      'soulC^-4 . . . . . . . . . . . . . . .', '. . . . . . . . alright . . . . . . .',
      'ahSung^-5 . . . . . . . . . . . . . . .', '. . . . . . . . heyF . heyF2 . yeah . . .',
    ].join(' | ') },
    // ---- solo over the verse changes
    leadSolo: { ch: 'lead', sample: 'lead', legato: true, grid: [
      'E5 . G5 . A5 - - . G5 . E5 . D5 . C5 .', 'D5 - - - . E5 . F#5 - - - . A5 - - .',
      'C6 - - . B5 . A5 . G5 . F5 . E5 . C5 .', 'B4 - - - . D5 . E5 - - - - - - - .',
    ].join(' | ') },
    // ---- second breakdown + outro
    voxBreak2: { ch: 'vox', grid: [
      'ohyeahLow . . . . . . . . . . . . . . .', '. . . . . . . . whoo . . . . . . .',
      'soulC^-4 . . . . . . . . . . . . . . .', 'heyF~4 . heyF~4 . heyF~2 . heyF~2 . letsgo2! . . . . . . .',
    ].join(' | ') },
    voxOutro: { ch: 'vox', grid: [
      'yeah2 . . . . . . . . . . . . . . .', '. . . . . . . . . . . . woohoo . . .',
      'ahYeah . . . . . . . . . . . . . . .', 'scrRec . . . . . . . . . . . . . . .',
    ].join(' | ') },
    vinyl: { ch: 'fx', grid: 'vinyl ' + rest(2).slice(2), gain: 0.7 },
  },
  song: [
    { name: 'intro', bars: 4, play: ['kickIntro', 'hat', 'pad', 'riser', 'scratch'] },
    { name: 'A', bars: 8, play: ['kick', 'realKick', 'brk', 'clap', 'ohat', 'rim', 'crash', 'fill', 'bass', 'ep', 'guitar', 'voxA'] },
    { name: 'B', bars: 8, play: ['kick', 'realKick', 'brk', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bass', 'sub', 'ep', 'lead', 'brass', 'voxB'] },
    { name: 'break', bars: 4, play: ['pad', 'voxA', 'scratch', 'riser', 'shaker'] },
    { name: 'A2', bars: 8, play: ['kick', 'realKick', 'brk', 'clap', 'ohat', 'rim', 'shaker', 'crash', 'fill', 'bass', 'ep', 'guitar', 'voxA', 'brass'] },
    { name: 'B2', bars: 8, play: ['kick', 'realKick', 'brk', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bass', 'sub', 'ep', 'lead', 'brass', 'voxB', 'guitar'] },
    { name: 'C', bars: 8, play: ['kick', 'realKick', 'brk', 'clap', 'ohat', 'shaker', 'crash', 'fill', 'bassC', 'epC', 'voxC'] },
    { name: 'C2', bars: 8, play: ['kick', 'realKick', 'brk', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bassC', 'epC', 'leadC', 'voxC'] },
    { name: 'solo', bars: 8, play: ['kick', 'realKick', 'brk', 'clap', 'ohat', 'rim', 'shaker', 'crash', 'fill', 'bass', 'sub', 'ep', 'guitar', 'leadSolo'] },
    { name: 'break2', bars: 4, play: ['pad', 'kickIntro', 'voxBreak2', 'scratch', 'riser', 'vinyl'] },
    { name: 'A3', bars: 8, play: ['kick', 'realKick', 'brk', 'clap', 'ohat', 'rim', 'shaker', 'crash', 'fill', 'bass', 'ep', 'guitar', 'voxA', 'brass', 'lead'] },
    { name: 'B3', bars: 8, transpose: 2, play: ['kick', 'realKick', 'brk', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bass', 'sub', 'ep', 'lead', 'brass', 'voxB', 'guitar'] },
    { name: 'B4', bars: 8, transpose: 2, play: ['kick', 'realKick', 'brk', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bass', 'sub', 'ep', 'leadSolo', 'brass', 'voxB', 'guitar'] },
    { name: 'outro', bars: 4, play: ['pad', 'kickIntro', 'voxOutro', 'vinyl', 'shaker'] },
  ],
  loopTo: 1,
};

// ---------------------------------------------------------------------------
// 3. RADIO 88.8 — 92 BPM, D dorian. Laid-back boom bap for menus.
// ---------------------------------------------------------------------------
export const RADIO_888: Track = {
  id: 'radio', title: 'RADIO 88.8', artist: 'DJ KANPAI', bpm: 92, swing: 0.22,
  patterns: {
    kick: { ch: 'drums', sample: 'kick', grid: 'X . . . . . . x . . X . . . . . | X . . . . . . . . x X . . . . .' },
    snare: { ch: 'drums', sample: 'snare', grid: '. . . . X . . . . . . . X . . o | . . . . X . . o . . . . X . . .' },
    hat: { ch: 'perc', sample: 'hat', grid: 'x . o . x . o . x . o . x . o x', gain: 0.8 },
    ep: { ch: 'keys', sample: 'ep', legato: true, grid: [
      'F3+A3+C4+E4! - - - - - - F3+A3+C4+E4? - - - . . . . .', 'F3+B3+E4! - - - - - - F3+B3+E4? - - - . . . . .',
      'E3+G3+B3+D4! - - - - - - E3+G3+B3+D4? - - - . . . . .', 'G3+C#4+F4! - - - - - - . . . G3+C#4+F4? - - - - -',
    ].join(' | ') },
    bass: { ch: 'bass', sample: 'sub', legato: true, grid: [
      'D2! - - - - - . D2 . . A1 - - - . .', 'G1! - - - - - . G1 . . B1 - - - . .',
      'C2! - - - - - . C2 . . G1 - - - . .', 'A1! - - - - - . A1 . . C#2 - - - E2 .',
    ].join(' | ') },
    vinyl: { ch: 'fx', grid: 'vinyl ' + rest(1).slice(2) },
    vox: { ch: 'vox', grid: [rest(3), '. . . . . . . . fresh . . . . . . .', rest(3), '. . . . ahh . . . . . . . scr3 . . .'].join(' | '), gain: 0.7 },
    soul: { ch: 'pad', sample: 'soulC', legato: true, gain: 0.45, grid: [
      'A4 - - - - - - - - - - - - - - -', rest(1), 'G4 - - - - - - - - - - - - - - -', rest(1)].join(' | ') },
    brk: { ch: 'drums', sample: 'brkBig', slices: 64, srcBpm: 100, gain: 0.8, grid:
      Array.from({ length: 64 }, (_, i) => String(i)).join(' ') },
    lead: { ch: 'lead', sample: 'lead', legato: true, gain: 0.7, grid: [
      rest(4),
      'A4 - - . C5 - D5 - - - . . . . . .', 'D5 - - . C5 - A4 - - - . . G4 - - .',
      'E4 - - - . . G4 - A4 - - - - - . .', 'C#5 - - - - - . . A4 - - - - - - -',
    ].join(' | ') },

    // ---- second progression: Bbmaj7 | A7 | Dm9 | D7 | Gm9 | C13 | Fmaj7 | A7
    epC: { ch: 'keys', sample: 'ep', legato: true, grid: ['A3+D4+F4', 'G3+C#4+E4', 'F3+A3+C4+E4', 'F#3+C4+E4', 'Bb3+D4+F4+A4', 'Bb3+E4+A4', 'A3+C4+E4', 'G3+C#4+E4']
      .map((c) => `${c}! - - - - - - ${c}? - - - . . . . .`).join(' | ') },
    bassC: { ch: 'bass', sample: 'sub', legato: true, grid: [['Bb1', 'F1'], ['A1', 'E1'], ['D2', 'A1'], ['D2', 'F#1'], ['G1', 'D2'], ['C2', 'G1'], ['F1', 'C2'], ['A1', 'C#2']]
      .map(([x, y]) => `${x}! - - - - - . ${x} . . ${y} - - - . .`).join(' | ') },
    leadC: { ch: 'lead', sample: 'lead', legato: true, gain: 0.7, grid: [
      'F5 - - - . D5 - . C5 - - - . . . .', 'C#5 - - - - - . . E5 - - - . . . .',
      'D5 - - . F5 - A5 - - - . . G5 - - .', 'F#5 - - - - - - - . . . . . . . .',
      'D5 - - . Bb4 - - . A4 - - - . . . .', 'G4 - - - . E5 - - . . . . . . . .',
      'C5 - - . A4 - - . E5 - - - . . . .', 'E5 - - - - - - - C#5 - - - - - - -',
    ].join(' | ') },
    soulD: { ch: 'pad', sample: 'soulC', legato: true, gain: 0.5, grid: [
      'F4 - - - - - - - - - - - - - - -', 'E4 - - - - - - - - - - - - - - -', 'A4 - - - - - - - - - - - - - - -', 'F#4 - - - - - - - - - - - - - - -'].join(' | ') },
    brkSparse: { ch: 'drums', sample: 'brkBig', slices: 64, srcBpm: 100, gain: 0.7, grid: '0 . . . . . . . 8 . . . . . . . | 0 . . . . . 6 . 8 . . . . . 14 .' },
    voxD: { ch: 'vox', gain: 0.65, grid: [rest(1), '. . . . . . . . ahYes^-2 . . . . . . .', rest(1), 'scatDoom . . scatBap . . . . . . . . scr4 . . .'].join(' | ') },
  },
  song: [
    { name: 'A', bars: 4, play: ['brk', 'ep', 'bass', 'vinyl', 'vox', 'soul'] },
    { name: 'B', bars: 8, play: ['brk', 'kick', 'ep', 'bass', 'vinyl', 'vox', 'lead', 'soul'] },
    { name: 'C', bars: 8, play: ['brk', 'epC', 'bassC', 'vinyl', 'vox'] },
    { name: 'B2', bars: 8, play: ['brk', 'kick', 'ep', 'bass', 'vinyl', 'vox', 'soul'] },
    { name: 'D', bars: 8, play: ['brkSparse', 'epC', 'bassC', 'vinyl', 'voxD', 'soulD'] },
    { name: 'C2', bars: 8, play: ['brk', 'kick', 'epC', 'bassC', 'leadC', 'vinyl', 'vox'] },
    { name: 'B3', bars: 8, play: ['brk', 'kick', 'ep', 'bass', 'vinyl', 'vox', 'lead', 'soul'] },
    { name: 'C3', bars: 8, play: ['brk', 'epC', 'bassC', 'leadC', 'vinyl', 'voxD'] },
    { name: 'B4', bars: 8, play: ['brk', 'kick', 'ep', 'bass', 'vinyl', 'vox', 'soul'] },
    { name: 'A2', bars: 4, play: ['brkSparse', 'ep', 'bass', 'vinyl', 'soul'] },
  ],
  loopTo: 0,
};


// ---------------------------------------------------------------------------
// 4. MATSURI BREAKS — 128 BPM, D (miyako-bushi flavour). Taiko, koto, shakuhachi over breaks.
// ---------------------------------------------------------------------------
const DM9b = 'F3+A3+C4+E4', BBM7b = 'A3+D4+F4', A7B9 = 'G3+Bb3+C#4', GM9b = 'Bb3+D4+F4+A4', EBM7b = 'D4+G4+Bb4';
const comp = (c: string) => `. . ${c} - . . . ${c}? . . ${c} - . . . .`;

export const MATSURI_BREAKS: Track = {
  id: 'matsuri', title: 'MATSURI BREAKS', artist: 'TAIKO DIGITAL', bpm: 128, swing: 0.08,
  patterns: {
    brk: { ch: 'drums', sample: 'brkFunk', slices: 16, srcBpm: 120, gain: 0.85, grid:
      '0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 | 0 1 2 3 4 5 6 7 8 9 10 11 4 5 14~2 15~4' },
    brkB: { ch: 'drums', sample: 'brkFunk', slices: 16, srcBpm: 120, gain: 0.85, grid:
      '0 1 2 3 4 5 6 7 0 1 10 11 12 13 14 15 | 0 1 2 3 4 4 6 7 8 9 10 11 4~2 . 12~4 .' },
    kick: { ch: 'drums', sample: 'kickReal', gain: 0.55, grid: 'X . . . . . . . X . . . . . . . | X . . . . . . x X . . . . . . .' },
    taiko: { ch: 'drums', sample: 'taiko', gain: 0.9, grid: 'X . . . . . x . X . . . . . . . | X . . x . . x . X . x . X . X X' },
    taikoHalf: { ch: 'drums', sample: 'taiko', gain: 0.9, grid: 'X . . . . . . . . . . . X . . . | X . . . . . . . . . . . X . x x' },
    taikoSolo: { ch: 'drums', sample: 'taiko', gain: 1, grid: 'X . x x X . x . X x . x X . X X' },
    taikoIntro: { ch: 'drums', sample: 'taiko', grid: [
      'X . . . . . . . . . . . . . . .', 'X . . . . . . . . . . . . . . .',
      'X . . . . . . . X . . . . . . .', 'X . . X . . X . X . X . X X X X'].join(' | ') },
    shime: { ch: 'perc', sample: 'shime', gain: 0.6, pan: 0.3, grid: 'x . o o x . o . x . o o x . o x' },
    shimeDrop: { ch: 'perc', sample: 'shime', gain: 0.7, pan: 0.3, grid: 'x o x o x o x x x o x o x x x x' },
    kane: { ch: 'perc', sample: 'kane', gain: 0.4, pan: -0.35, grid: 'X . . . x . . . X . . . x . x .' },
    crash: { ch: 'perc', sample: 'crash', grid: at(0, 8, 'X ' + rest(1).slice(2)), gain: 0.6 },
    // --- harmony
    bassA: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'D2! . D3? . . D2 . C2 D2 . . F2 . A1 C2 .', 'D2! . D3? . . D2 . C2 D2 . . F2 . A1 C2 .',
      'Bb1! . Bb2? . . Bb1 . A1 Bb1 . . D2 . F1 A1 .', 'A1! . A2? . . A1 . G1 A1 . . C#2 . E1 G1 .',
    ].join(' | ') },
    bassB: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'G1! . G2? . . G1 . F1 G1 . . Bb1 . D2 F2 .', 'A1! . A2? . . A1 . G1 A1 . . C#2 . E1 G1 .',
      'D2! . D3? . . D2 . C2 D2 . . F2 . A1 C2 .', 'Eb2! . Eb3? . . Eb2 . D2 Eb2 . . G2 . Bb1 D2 .',
    ].join(' | ') },
    bassC: { ch: 'bass', sample: 'sub', legato: true, gain: 0.8, grid: [
      'Bb1! - - - - - - - . . Bb1 - - - . .', 'Eb2! - - - - - - - . . Eb2 - - - . .',
      'G1! - - - - - - - . . G1 - - - . .', 'A1! - - - - - - - . . A1 - C#2 - E2 -',
    ].join(' | ') },
    epA: { ch: 'keys', sample: 'ep', legato: true, gain: 0.8, grid: [comp(DM9b), comp(DM9b), comp(BBM7b), comp(A7B9)].join(' | ') },
    epB: { ch: 'keys', sample: 'ep', legato: true, gain: 0.7, grid: [comp(GM9b), comp(A7B9), comp(DM9b), comp(EBM7b)].join(' | ') },
    epC: { ch: 'keys', sample: 'ep', legato: true, grid: [`${BBM7b} - - - - - - - - - - - - - - -`, `${EBM7b} - - - - - - - - - - - - - - -`, `${GM9b} - - - - - - - - - - - - - - -`, `${A7B9} - - - - - - - - - - - - - - -`].join(' | ') },
    brassB: { ch: 'brass', sample: 'brass', legato: true, grid: [
      'Bb4+D5+G5! - . . . . . Bb4+D5+G5? . . Bb4+D5+G5! . . . . .', 'A4+C#5+E5! - . . . . . A4+C#5+E5? . . A4+C#5+E5! . . . . .',
      'A4+D5+F5! - . . . . . A4+D5+F5? . . A4+D5+F5! . . . . .', 'Bb4+Eb5+G5! - . Bb4+Eb5+G5! - . . . . . . . . . . .',
    ].join(' | ') },
    // --- melody: koto riffs + shakuhachi lines
    kotoA: { ch: 'guitar', sample: 'koto', grid: [
      'D5 . Eb5 . G5 . A5 Bb5 A5 . G5 . Eb5 . D5 .', 'A4 . . D5 . . Eb5 . D5 . A4 . G4 . A4 .',
      'D5 . Eb5 . G5 . A5 Bb5 D6 . Bb5 . A5 . G5 .', 'A5 . G5 . Eb5 . D5 . Eb5 D5 A4 . G4 . A4 .',
    ].join(' | ') },
    kotoSolo: { ch: 'guitar', sample: 'koto', gain: 1.1, grid: [
      'D6 Bb5 A5 G5 A5 . D5 . Eb5 D5 Eb5 G5 A5 . . .', 'Bb5 A5 G5 Eb5 D5 . A4 . D5 . Eb5 . G5 A5 Bb5 .',
      'D6 . D6 . Bb5 A5 G5 . A5 . A5 . G5 Eb5 D5 .', 'Eb5 D5 Bb4 A4 G4 . A4 . D5 . . . . . . .',
    ].join(' | ') },
    shakuB: { ch: 'lead', sample: 'shaku', legato: true, gain: 0.9, grid: [
      'D5 - - - - - Eb5 - D5 - - - Bb4 - A4 -', 'A4 - - - - - - - G4 - A4 - C#5 - E5 -',
      'F5 - - - E5 - D5 - - - A4 - - - C5 -', 'Bb4 - - - - - - - G4 - - - D5 - - -',
    ].join(' | ') },
    shakuIntro: { ch: 'lead', sample: 'shaku', legato: true, gain: 0.9, grid: [
      'D5 - - - - - - - - - - - - - - -', 'A4 - - - - - - - - - - - - - - -', 'Bb4 - - - - - - - - - - - - - - -', 'A4 - - - - - - - Eb5 - - - D5 - - -'].join(' | ') },
    soulB: { ch: 'pad', sample: 'soulBb', legato: true, gain: 0.45, grid:
      'D4 - - - - - - - - - - - - - - - | C#4 - - - - - - - - - - - - - - - | D4 - - - - - - - - - - - - - - - | D4 - - - - - - - - - - - - - - -' },
    // --- vocals
    voxA: { ch: 'vox', grid: [
      'heyF! . . . . . . . heyF . . . . . . .', '. . . . . . . . . . . . ohyeah . . .',
      'scatDa . scatDa . . . scatBap . . . . . . . . .', 'letsgo! . . . . . . . yeah~4 . . . heyF2 . . .',
    ].join(' | ') },
    voxB: { ch: 'vox', grid: [
      'woohoo . . . . . . . . . . . heyF . heyF .', 'ahYeah . . . . . . . . . . . . . . .',
      'ohyeah3 . . . . . . . heyF~2 . heyF~2 . heyF~4 . . .', 'yeah! . . . . . . . fresh . . . yeah^5~4 . . .',
    ].join(' | ') },
    voxC: { ch: 'vox', grid: [
      'heyF! . . . . . . . . . . . . . . .', 'woohoo . . . . . . . . . . . . . . .',
      'heyF! . . . heyF2 . . . . . . . . . . .', 'alright . . . . . . . . . . . . . . .',
    ].join(' | ') },
    voxDrop: { ch: 'vox', grid: 'heyF~2 . heyF~2 . heyF~4 . heyF~4 . . . . . . . . . | ohMyGod . . . . . . . . . . . . . . .' },
    voxOutro: { ch: 'vox', grid: ['ahYeah . . . . . . . . . . . . . . .', rest(2), 'scrRec . . . . . . . . . . . . . . .'].join(' | ') },
    scr: { ch: 'fx', grid: at(7, 8, 'scr2 . . . scr4 scr4 . . scr1 . . . scr5 . . .'), gain: 0.8 },
    riser: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.7 },
  },
  song: [
    { name: 'intro', bars: 4, play: ['taikoIntro', 'kotoA', 'shakuIntro', 'riser'] },
    { name: 'A', bars: 8, play: ['brk', 'kick', 'taiko', 'shime', 'crash', 'scr', 'bassA', 'epA', 'kotoA', 'voxA'] },
    { name: 'B', bars: 8, play: ['brkB', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassB', 'epB', 'brassB', 'shakuB', 'voxB', 'soulB'] },
    { name: 'A2', bars: 8, play: ['brk', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassA', 'epA', 'kotoA', 'voxA', 'shakuIntro'] },
    { name: 'C', bars: 8, play: ['taikoHalf', 'kane', 'crash', 'bassC', 'epC', 'voxC', 'shakuB'] },
    { name: 'drop', bars: 4, play: ['taikoSolo', 'shimeDrop', 'kane', 'voxDrop', 'riser'] },
    { name: 'solo', bars: 8, play: ['brk', 'kick', 'taiko', 'shime', 'crash', 'bassA', 'epA', 'kotoSolo'] },
    { name: 'B2', bars: 8, play: ['brkB', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassB', 'epB', 'brassB', 'shakuB', 'voxB', 'soulB', 'kotoA'] },
    { name: 'C2', bars: 8, play: ['brk', 'taikoHalf', 'kane', 'crash', 'bassC', 'epC', 'voxC', 'kotoSolo'] },
    { name: 'drop2', bars: 4, play: ['taikoSolo', 'shimeDrop', 'kane', 'voxDrop', 'riser'] },
    { name: 'A3', bars: 8, play: ['brk', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassA', 'epA', 'kotoA', 'voxA'] },
    { name: 'B3', bars: 8, transpose: 2, play: ['brkB', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassB', 'epB', 'brassB', 'shakuB', 'voxB', 'soulB'] },
    { name: 'B4', bars: 8, transpose: 2, play: ['brkB', 'kick', 'taiko', 'shimeDrop', 'kane', 'crash', 'scr', 'bassB', 'epB', 'brassB', 'kotoSolo', 'voxB', 'soulB'] },
    { name: 'outro', bars: 4, play: ['taikoIntro', 'kotoA', 'shakuIntro', 'voxOutro'] },
  ],
  loopTo: 1,
};

export const MATCH_TRACKS = [SKYDECK_BOUNCE, NEON_EXPRESS, MATSURI_BREAKS];
