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
  calls: { start: 'letsgo', score: ['yeah', 'heyFLong', 'woohoo'], tag: 'heyF', dunk: ['scatBomb', 'oohAha'], oop: 'woohoo', funkReady: 'ahEllen', funkShot: 'scatDoom4', callBall: 'heyF', oppScore: 'heyF2', overtime: 'scatBam', win: ['oohAha', 'woohoo'], lose: 'heyF2' },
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
      'oohAha! . . . . . . . . . . . . . . .', '. . . . heyF . . . . . . . heyF2 . . .',
      '. . . . . . . . scatDoom scatDoom . scatBap . . . .', 'letsgo! . . . . . . . yeah~4 . . . yeah . . .',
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
      'yeah! . . . . . . . . . . . heyF2 . heyF2 .', 'heyFLong . . . . . . . . . . . woohoo . . .',
      'woohoo . . . . . . . scatDa scatDa . scatDa^3 . . . .', 'ahEllen! . . . . . . . heyF~2 . heyF~2 . yeah^5~4 . . .',
    ].join(' | ') },
    soulPad: { ch: 'pad', sample: 'pad', legato: true, gain: 0.45, grid:
      'F4 - - - - - - - - - - - - - - - | Eb4 - - - - - - - - - - - - - - - | Eb4 - - - - - - - - - - - - - - - | F4 - - - - - - - - - - - - - - -' },
    soulIntro: { ch: 'pad', sample: 'pad', legato: true, gain: 0.5, grid:
      'Bb3 - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - | Ab3 - - - - - - - - - - - - - - - . . . . . . . . . . . . . . . .' },
    // intro + break
    vinyl: { ch: 'fx', grid: 'vinyl ' + rest(2).slice(2), gain: 0.8 },
    scratchIntro: { ch: 'fx', grid: [rest(1), 'scr1 . . . . . . . . . . . scr3 . . .', rest(1), '. . . . . . . . scr5 . . . . . . .'].join(' | ') },
    riser: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.8 },
    voxIntro: { ch: 'vox', grid: [rest(3), '. . . . . . . . heyF~2 . heyF . ahEllen! . . .'].join(' | ') },
    kickBreak: { ch: 'drums', sample: 'kick', grid: 'X . . . . . . . . . . . . . . . | X . . . . . . . . . X . . . . .' },
    orchBreak: { ch: 'brass', sample: 'orch', grid: 'F3! . . . . . . . . . . F3 . . . . | . . . . . . . . Db3! . . . Eb3! . . .' },
    padBreak: { ch: 'pad', sample: 'pad', legato: true, grid: `${FM9} - - - - - - - - - - - - - - - | ${BB9} - - - - - - - - - - - - - - -` },
    voxBreak: { ch: 'vox', grid: [
      'scatDoom4 . . . . . . . . . . . . . . .', 'scatBam . . . . . . . scatBomb . . . . . . .',
      'scatDoom4 . . . . . . . . . . . . . . .', 'heyF~2 . heyF~2 . heyF~4 . heyF~4 . letsgo! . . . . . . .',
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
      'scatDa . scatDa . . . scatBap . scatDa . scatDa . scatBap . . .', '. . . . heyFLong^-2 . . . . . . . heyF . . .',
      'scatDoom scatDoom . scatBap . . scatDa . scatDoom scatDoom . scatBap . . . .', 'woohoo . . . . . . . scr2 . . . yeah~4 . . .',
    ].join(' | ') },
    brkC: { ch: 'drums', sample: 'brkFunk', slices: 16, srcBpm: 120, gain: 0.9, grid:
      '0 1 2 3 8 9 6 7 0 1 2 3 8 9 14 15 | 0 1 2 3 8 9 6 7 4 5 2 3 12~2 13 14~4 .' },
    soulC: { ch: 'pad', sample: 'pad', legato: true, gain: 0.42, grid:
      'Bb3 - - - - - - - - - - - - - - - | Bb3 - - - - - - - - - - - - - - - | Ab3 - - - - - - - - - - - - - - - | Ab3 - - - - - - - - - - - - - - -' },
    // ---- drop: drums + bass + vocal stutters
    voxDrop: { ch: 'vox', grid: [
      'letsgo! . . . . . . . . . . . . . . .', 'heyF~4 . heyF~4 . . . . . heyF~2 . heyF~2 . heyF~4 . heyF~4 .',
      'yeah . . . . . . . heyF2~2 . heyF2~2 . heyF2~4 . . .', 'scatDoom4 . . . . . . . scr5 . . . . . . .',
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
      'oohAha . . . . . . . . . . . . . . .', '. . . . . . . . heyF . . . heyF2 . . .',
      'ahEllen . . . . . . . . . . . . . . .', 'scrRec . . . . . . . . . . . . . . .',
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
  calls: { start: 'letsgo2', score: ['yeah2', 'ohyeah', 'alright', 'ohyeah3'], tag: 'whoo', dunk: ['yo', 'ohyeah3'], oop: 'whoo', funkReady: 'ahYes', funkShot: 'ahSung', callBall: 'yo', oppScore: 'ohyeahLow', overtime: 'alright', win: ['ohyeah', 'whoo'], lose: 'ohyeahLow' },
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
      'ohyeahLow . . . . . . . . . . . yo . yo .', '. . . . . . . . scr3 . . . letsgo2! . . .',
    ].join(' | ') },
    voxB: { ch: 'vox', grid: [
      'yeah2! . . . . . . . . . . . ahYes^2 . . .', 'ahYes^-1 . . . . . . . . . . . . . . .',
      'ahSung^-3 . . . . . . . . . . . . . . .', 'whoo . . . . . . . yo . . . ohyeah~4 . . .',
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
      'ahSung^-4 . . . . . . . . . . . . . . .', '. . . . . . . . alright . . . . . . .',
      'ahSung^-5 . . . . . . . . . . . . . . .', '. . . . . . . . yo . yeah2 . ohyeah . . .',
    ].join(' | ') },
    // ---- solo over the verse changes
    leadSolo: { ch: 'lead', sample: 'lead', legato: true, grid: [
      'E5 . G5 . A5 - - . G5 . E5 . D5 . C5 .', 'D5 - - - . E5 . F#5 - - - . A5 - - .',
      'C6 - - . B5 . A5 . G5 . F5 . E5 . C5 .', 'B4 - - - . D5 . E5 - - - - - - - .',
    ].join(' | ') },
    // ---- second breakdown + outro
    voxBreak2: { ch: 'vox', grid: [
      'ohyeahLow . . . . . . . . . . . . . . .', '. . . . . . . . whoo . . . . . . .',
      'ahSung^-4 . . . . . . . . . . . . . . .', 'yo~4 . yo~4 . yo~2 . yo~2 . letsgo2! . . . . . . .',
    ].join(' | ') },
    voxOutro: { ch: 'vox', grid: [
      'yeah2 . . . . . . . . . . . . . . .', '. . . . . . . . . . . . whoo . . .',
      'ohyeah3 . . . . . . . . . . . . . . .', 'scrRec . . . . . . . . . . . . . . .',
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
  calls: { start: 'heyYo', score: ['fresh', 'ahYeah', 'ahh'], tag: 'ahh', dunk: ['ohMyGod', 'fresh'], oop: 'ohMyGod', funkReady: 'ahYeah', funkShot: 'ohMyGod', callBall: 'heyYo', oppScore: 'thinkReady', overtime: 'aOneATwo', win: ['fresh', 'ahYeah'], lose: 'thinkReady' },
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
    voxD: { ch: 'vox', gain: 0.65, grid: [rest(1), '. . . . . . . . thinkReady^-2 . . . . . . .', rest(1), 'heyYo . . aOneATwo . . . . . . . . scr4 . . .'].join(' | ') },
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
  calls: { start: 'ichiNiSan', score: ['yatta', 'hai', 'sugoi'], tag: 'heyJ', dunk: ['kabukiYo', 'sugoi'], oop: 'yatta', funkReady: 'sugoi', funkShot: 'kabukiYo', callBall: 'heyJ2', oppScore: 'heyJ2', overtime: 'kabukiYo', win: ['yatta', 'kabukiYo'], lose: 'hai' },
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
    // festival chorus: the sung "yoo" pitched as a pad
    yoPad: { ch: 'pad', sample: 'kabukiYo', legato: true, gain: 0.4, grid:
      'D5 - - - - - - - - - - - - - - - | . . . . . . . . . . . . . . . . | A4 - - - - - - - - - - - - - - - | . . . . . . . . . . . . . . . .' },
    // --- vocals: festival calls, all from this track's own recordings
    voxA: { ch: 'vox', grid: [
      'heyJ! . . . . . . . heyJ2 . . . . . . .', '. . . . . . . . . . . . hai . . .',
      'hai . hai . . . hai~2 . . . . . . . . .', 'kabukiYo! . . . . . . . . . . . heyJ . heyJ2 .',
    ].join(' | ') },
    voxB: { ch: 'vox', grid: [
      'yatta! . . . . . . . . . . . heyJ . heyJ .', 'sugoi . . . . . . . . . . . . . . .',
      'ichiNiSan . . . . . . . heyJ2~2 . heyJ2~2 . heyJ2~4 . . .', 'hai! . . . . . . . sugoi . . . hai^5~4 . . .',
    ].join(' | ') },
    voxC: { ch: 'vox', grid: [
      'kabukiYo^-5 . . . . . . . . . . . . . . .', '. . . . . . . . heyJ . . . . . . .',
      'kabukiYo^-7 . . . . . . . . . . . . . . .', '. . . . . . . . hai . . . hai . . .',
    ].join(' | ') },
    voxDrop: { ch: 'vox', grid: 'hai~2 . hai~2 . hai~4 . hai~4 . heyJ~2 . heyJ2~2 . . . . . | yatta! . . . . . . . . . . . . . . .' },
    voxOutro: { ch: 'vox', grid: ['ichiNiSan . . . . . . . . . . . . . . .', '. . . . . . . . kabukiYo . . . . . . .', rest(1), 'scrRec . . . . . . . . . . . . . . .'].join(' | ') },
    scr: { ch: 'fx', grid: at(7, 8, 'scr2 . . . scr4 scr4 . . scr1 . . . scr5 . . .'), gain: 0.8 },
    riser: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.7 },
  },
  song: [
    { name: 'intro', bars: 4, play: ['taikoIntro', 'kotoA', 'shakuIntro', 'riser'] },
    { name: 'A', bars: 8, play: ['brk', 'kick', 'taiko', 'shime', 'crash', 'scr', 'bassA', 'epA', 'kotoA', 'voxA'] },
    { name: 'B', bars: 8, play: ['brkB', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassB', 'epB', 'brassB', 'shakuB', 'voxB', 'yoPad'] },
    { name: 'A2', bars: 8, play: ['brk', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassA', 'epA', 'kotoA', 'voxA', 'shakuIntro'] },
    { name: 'C', bars: 8, play: ['taikoHalf', 'kane', 'crash', 'bassC', 'epC', 'voxC', 'shakuB'] },
    { name: 'drop', bars: 4, play: ['taikoSolo', 'shimeDrop', 'kane', 'voxDrop', 'riser'] },
    { name: 'solo', bars: 8, play: ['brk', 'kick', 'taiko', 'shime', 'crash', 'bassA', 'epA', 'kotoSolo'] },
    { name: 'B2', bars: 8, play: ['brkB', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassB', 'epB', 'brassB', 'shakuB', 'voxB', 'yoPad', 'kotoA'] },
    { name: 'C2', bars: 8, play: ['brk', 'taikoHalf', 'kane', 'crash', 'bassC', 'epC', 'voxC', 'kotoSolo'] },
    { name: 'drop2', bars: 4, play: ['taikoSolo', 'shimeDrop', 'kane', 'voxDrop', 'riser'] },
    { name: 'A3', bars: 8, play: ['brk', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassA', 'epA', 'kotoA', 'voxA'] },
    { name: 'B3', bars: 8, transpose: 2, play: ['brkB', 'kick', 'taiko', 'shime', 'kane', 'crash', 'scr', 'bassB', 'epB', 'brassB', 'shakuB', 'voxB', 'yoPad'] },
    { name: 'B4', bars: 8, transpose: 2, play: ['brkB', 'kick', 'taiko', 'shimeDrop', 'kane', 'crash', 'scr', 'bassB', 'epB', 'brassB', 'kotoSolo', 'voxB', 'yoPad'] },
    { name: 'outro', bars: 4, play: ['taikoIntro', 'kotoA', 'shakuIntro', 'voxOutro'] },
  ],
  loopTo: 1,
};

// ---------------------------------------------------------------------------
// 5. SKYWARD SAILS — 116 BPM, D lydian. Airy breakbeat with flute, vocal chops and choir.
// ---------------------------------------------------------------------------
const SK_D = 'F#3+A3+C#4+E4', SK_ED = 'D3+E3+G#3+B3', SK_BM = 'A3+D4+E4+F#4', SK_G = 'F#3+A3+B3+D4', SK_A = 'E3+A3+C#4+F#4';
const SK_FSM = 'E3+A3+C#4', SK_BM7 = 'A3+D4+F#4', SK_EGS = 'G#3+B3+E4', SK_EM9 = 'D3+G3+B3+F#4', SK_A7S = 'G3+D4+E4';
const stab = (c: string) => `. . ${c} . . . ${c}? . . . ${c} . . . ${c}? .`;
const drift = (c: string) => `${c} - - - - - . . ${c}? - - . ${c} - - .`;

export const SKYWARD_SAILS: Track = {
  id: 'skyward', title: 'SKYWARD SAILS', artist: 'AERO KITE', bpm: 116, swing: 0.12,
  calls: { start: 'skyYeah', score: ['skyYeah', 'hop', 'yellOh'], tag: 'hop', dunk: ['yellOh', 'angelOoh'], oop: 'yellOh', funkReady: 'fPhrase', funkShot: 'angelOoh', callBall: 'hop', oppScore: 'fNote', overtime: 'choirOh', win: ['skyYeah', 'angelOoh'], lose: 'fNote' },
  patterns: {
    brk: { ch: 'drums', sample: 'brkBig', slices: 64, srcBpm: 100, gain: 0.75, grid:
      Array.from({ length: 64 }, (_, i) => String(i)).join(' ') },
    brkHalf: { ch: 'drums', sample: 'brkBig', slices: 64, srcBpm: 100, gain: 0.7, grid:
      '0 . . . . . . . 8 . . . . . . . | 16 . . . . . 6 . 8 . . . . . . 14 | 32 . . . . . . . 40 . . . . . . . | 48 . . . 4 . 6 . 8 . . . 12~2 . 12~4 .' },
    kick: { ch: 'drums', sample: 'kick', gain: 0.5, grid: 'X . . . . . . x . . X . . . . . | X . . . . . . . . x X . . . . .' },
    snare: { ch: 'drums', sample: 'snare', gain: 0.4, grid: '. . . . X . . . . . . . X . . o' },
    hat: { ch: 'perc', sample: 'hat', gain: 0.7, grid: 'x . o . x . o x x . o . x . o .' },
    shaker: { ch: 'perc', sample: 'shaker', grid: 'o x o x o x o x o x o x o x o x', pan: 0.45, gain: 0.8 },
    crash: { ch: 'perc', sample: 'crash', grid: at(0, 8, 'X ' + rest(1).slice(2)), gain: 0.55 },
    fill: { ch: 'drums', grid: at(7, 8, '. . . . . . . . tomH . tomH tomL . tomL snare2~2 snare2~4') },
    riser: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.7 },
    vinyl: { ch: 'fx', grid: 'vinyl ' + rest(2).slice(2), gain: 0.6 },

    // verse: Dmaj9 | E/D | Bm11 | Gmaj9 A6
    bassA: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'D2! . . D2? . D3 . D2 . . A1 . D2 . E2 F#2', 'D2! . . D2? . D3 . D2 . . E2 . D2 . C#2 B1',
      'B1! . . B1? . B2 . B1 . . F#1 . B1 . A1 F#1', 'G1! . . G1? . G2 . G1 A1! . . A1? . A2 . C#2',
    ].join(' | ') },
    epA: { ch: 'keys', sample: 'ep', legato: true, gain: 0.8, grid: [stab(SK_D), stab(SK_ED), stab(SK_BM), `. . ${SK_G} . . . ${SK_G}? . . . ${SK_A} . . . ${SK_A}? .`].join(' | ') },
    fluteA: { ch: 'lead', sample: 'shaku', legato: true, gain: 0.75, grid: [
      'A5 - - - . F#5 . E5 - - . D5 . E5 - .', 'F#5 - - - - - . . G#5 - . F#5 . E5 - .',
      'D5 - - . C#5 . B4 - - - . A4 . B4 - .', 'D5 - - - . E5 . F#5 - - - - A5 - - .',
    ].join(' | ') },
    choirA: { ch: 'pad', sample: 'choirOh', legato: true, gain: 0.4, grid:
      'D3 - - - - - - - - - - - - - - - | E3 - - - - - - - - - - - - - - - | B2 - - - - - - - - - - - - - - - | G2 - - - - - - - A2 - - - - - - -' },

    // chorus: Gmaj9 | A6 | F#m7 | Bm7 | Gmaj9 | A6 | Dmaj9 | E/G#
    bassB: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'G1! . . G1? . G2 . G1 . . D2 . G1 . A1 B1', 'A1! . . A1? . A2 . A1 . . E2 . A1 . B1 C#2',
      'F#1! . . F#1? . F#2 . F#1 . . C#2 . F#1 . A1 F#1', 'B1! . . B1? . B2 . B1 . . F#1 . A1 . B1 D2',
      'G1! . . G1? . G2 . G1 . . D2 . G1 . A1 B1', 'A1! . . A1? . A2 . A1 . . E2 . A1 . B1 C#2',
      'D2! . . D2? . D3 . D2 . . A1 . F#1 . D2 F#2', 'G#1! . . G#1? . G#2 . G#1 . . B1 . E2 . G#1 B1',
    ].join(' | ') },
    epB: { ch: 'keys', sample: 'ep', legato: true, gain: 0.75, grid: [SK_G, SK_A, SK_FSM, SK_BM7, SK_G, SK_A, SK_D, SK_EGS].map(drift).join(' | ') },
    // the hook: one sung note chopped and played as a melody
    hookB: { ch: 'vox', sample: 'fNote', gain: 0.75, grid: [
      'D4 . D4 . E4 . . D4 . . B3 . . A3 . .', 'C#4 . C#4 . E4 . . C#4 . . A3 . . . . .',
      'A3 . A3 . C#4 . . E4 . . C#4 . . A3 . .', 'B3 . B3 . D4 . . E4 - - - . D4 . B3 .',
    ].join(' | ') },
    angelB: { ch: 'pad', sample: 'angelOoh', legato: true, gain: 0.45, grid:
      'F#4 - - - - - - - - - - - - - - - | E4 - - - - - - - - - - - - - - - | E4 - - - - - - - - - - - - - - - | F#4 - - - - - - - - - - - - - - - | F#4 - - - - - - - - - - - - - - - | E4 - - - - - - - - - - - - - - - | F#4 - - - - - - - - - - - - - - - | G#4 - - - - - - - - - - - - - - -' },
    brassB: { ch: 'brass', sample: 'brass', legato: true, gain: 0.7, grid: [rest(3),
      '. . . . . . . . B4+D5+F#5! - . B4+D5+F#5? . . C#5+E5+A5! - -', rest(3),
      'G#4+B4+E5! - . . G#4+B4+E5! - . . . . . . . . . .'].join(' | ') },

    // bridge: Em9 | F#m7 | Gmaj7 | A7sus (x2), choir swells and a flute solo
    bassC: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'E1! - . . . . E2 . . . B1 . . . E2 .', 'F#1! - . . . . F#2 . . . C#2 . . . F#2 .',
      'G1! - . . . . G2 . . . D2 . . . G2 .', 'A1! - . . . . A2 . . . E2 . G2 . A2 .',
    ].join(' | ') },
    epC: { ch: 'keys', sample: 'ep', legato: true, gain: 0.8, grid: [SK_EM9, SK_FSM, SK_G, SK_A7S].map(drift).join(' | ') },
    choirC: { ch: 'pad', sample: 'choirOh', legato: true, gain: 0.5, grid:
      'E3 - - - - - - - - - - - - - - - | F#2 - - - - - - - - - - - - - - - | G2 - - - - - - - - - - - - - - - | A2 - - - - - - - - - - - - - - -' },
    fluteSolo: { ch: 'lead', sample: 'shaku', legato: true, gain: 0.8, grid: [
      'B5 - - . A5 . G5 - - - . F#5 . E5 - .', 'C#6 - - - . B5 . A5 - - - . F#5 - - .',
      'D6 - - . C#6 . B5 - - - . A5 . G5 - .', 'E5 - - - - - - - A5 - - - G5 - E5 .',
      'B5 - - . A5 . G5 - - - . F#5 . E5 - .', 'F#5 - - - . E5 . C#5 - - - . E5 - - .',
      'D5 - - . E5 . F#5 - - - . G5 . A5 - .', 'A5 - - - - - - - - - - - . . . .',
    ].join(' | ') },

    // intro / break / outro
    angelIntro: { ch: 'pad', sample: 'angelOoh', legato: true, gain: 0.5, grid:
      'F#4 - - - - - - - - - - - - - - - | E4 - - - - - - - - - - - - - - - | D4 - - - - - - - - - - - - - - - | E4 - - - - - - - - - - - - - - -' },
    padIntro: { ch: 'pad', sample: 'pad', legato: true, gain: 0.6, grid: `${SK_D} - - - - - - - - - - - - - - - | ${SK_ED} - - - - - - - - - - - - - - - | ${SK_BM} - - - - - - - - - - - - - - - | ${SK_G} - - - - - - - ${SK_A} - - - - - - -` },
    voxIntro: { ch: 'vox', grid: [rest(3), '. . . . . . . . hop . . . skyYeah! . . .'].join(' | ') },
    voxA: { ch: 'vox', grid: [
      'hop! . . . . . . . . . . . . . . .', '. . . . . . . . . . . . yellOh^-12 . . .',
      rest(1), '. . . . . . . . skyYeah . . . . . . .',
    ].join(' | ') },
    voxB: { ch: 'vox', grid: [
      'skyYeah! . . . . . . . . . . . . . . .', '. . . . . . . . hop . . . hop . . .',
      'fPhrase . . . . . . . . . . . . . . .', '. . . . . . . . yellOh^-12 . . . hop~2 . . .',
    ].join(' | ') },
    voxBreak: { ch: 'vox', grid: [
      'fPhrase . . . . . . . . . . . . . . .', '. . . . . . . . fPhrase^-5 . . . . . . .',
      'hop~2 . hop~2 . hop~4 . hop~4 . . . . . . . . .', 'yellOh! . . . . . . . . . . . . . . .',
    ].join(' | ') },
    voxOutro: { ch: 'vox', grid: ['skyYeah . . . . . . . . . . . . . . .', rest(1), 'fPhrase . . . . . . . . . . . . . . .', rest(1)].join(' | ') },
  },
  song: [
    { name: 'intro', bars: 8, play: ['padIntro', 'angelIntro', 'fluteA', 'vinyl', 'voxIntro', 'riser'] },
    { name: 'A', bars: 8, play: ['brk', 'kick', 'snare', 'shaker', 'crash', 'fill', 'bassA', 'epA', 'fluteA', 'choirA', 'voxA'] },
    { name: 'B', bars: 8, play: ['brk', 'kick', 'snare', 'hat', 'shaker', 'crash', 'fill', 'bassB', 'epB', 'hookB', 'angelB', 'brassB', 'voxB'] },
    { name: 'break', bars: 4, play: ['brkHalf', 'padIntro', 'angelIntro', 'voxBreak', 'riser'] },
    { name: 'A2', bars: 8, play: ['brk', 'kick', 'snare', 'hat', 'shaker', 'crash', 'fill', 'bassA', 'epA', 'fluteA', 'choirA', 'voxA', 'hookB'] },
    { name: 'B2', bars: 8, play: ['brk', 'kick', 'snare', 'hat', 'shaker', 'crash', 'fill', 'bassB', 'epB', 'hookB', 'angelB', 'brassB', 'voxB'] },
    { name: 'C', bars: 8, play: ['brkHalf', 'shaker', 'crash', 'bassC', 'epC', 'choirC', 'angelIntro'] },
    { name: 'C2', bars: 8, play: ['brk', 'kick', 'snare', 'hat', 'shaker', 'crash', 'fill', 'bassC', 'epC', 'choirC', 'fluteSolo'] },
    { name: 'drop', bars: 4, play: ['brkHalf', 'bassA', 'voxBreak', 'riser'] },
    { name: 'B3', bars: 8, transpose: 2, play: ['brk', 'kick', 'snare', 'hat', 'shaker', 'crash', 'fill', 'bassB', 'epB', 'hookB', 'angelB', 'brassB', 'voxB'] },
    { name: 'B4', bars: 8, transpose: 2, play: ['brk', 'kick', 'snare', 'hat', 'shaker', 'crash', 'fill', 'bassB', 'epB', 'hookB', 'angelB', 'brassB', 'fluteA'] },
    { name: 'outro', bars: 4, play: ['padIntro', 'angelIntro', 'voxOutro', 'vinyl', 'shaker'] },
  ],
  loopTo: 1,
};

// ---------------------------------------------------------------------------
// 6. MORNING SLOPE — 104 BPM, Bb major. Sunny boogie / city-pop funk for the hillside.
// ---------------------------------------------------------------------------
const MS_BB9 = 'D4+F4+A4+C5', MS_AM7 = 'G3+C4+E4', MS_D7 = 'F#3+C4+Eb4', MS_GM9 = 'Bb3+D4+F4+A4', MS_CM9 = 'Bb3+D4+Eb4+G4', MS_F13 = 'A3+D4+Eb4';
const MS_EB = 'D4+Eb4+G4+Bb4', MS_DM7 = 'C4+F4+A4', MS_G7 = 'F3+B3+D4', MS_CM7 = 'Bb3+Eb4+G4', MS_F7S = 'Bb3+C4+Eb4', MS_F7 = 'A3+C4+Eb4';
const MS_GM7 = 'F3+Bb3+D4', MS_BB7 = 'D4+F4+A4', MS_C7 = 'E3+Bb3+D4', MS_FM7 = 'E3+A3+C4', MS_AM7B5 = 'G3+C4+Eb4', MS_D7b = 'F#3+C4+D4';
const one = (c: string) => `${c} - . ${c}? . . ${c} - . . ${c}? . ${c} - . .`;
const two = (a: string, b: string) => `${a} - . ${a}? . . ${a} . ${b} - . ${b}? . . ${b} .`;

export const MORNING_SLOPE: Track = {
  id: 'morning', title: 'MORNING SLOPE', artist: 'ASAGAO SOUND SYSTEM', bpm: 104, swing: 0.16,
  calls: { start: 'letsDoThis', score: ['yeahLeg', 'heyHey', 'comeOn', 'chant'], tag: 'heyHey', dunk: ['oohBaby', 'chant'], oop: 'oohBaby', funkReady: 'goodMorning', funkShot: 'soulRise', callBall: 'heyYou', oppScore: 'wakey', overtime: 'count4F', win: ['goodMorning', 'oohBaby'], lose: 'wakey' },
  patterns: {
    kick: { ch: 'drums', sample: 'kick', gain: 0.6, grid: 'X . . . X . . . X . . . X . x . | X . . . X . . . X . . x X . . .' },
    clap: { ch: 'drums', sample: 'clap', gain: 0.6, grid: '. . . . X . . . . . . . X . . .' },
    snare: { ch: 'drums', sample: 'snare', gain: 0.45, grid: '. . . . X . . o . . . . X . o . | . . . . X . . o . o . . X . . o' },
    hat: { ch: 'perc', sample: 'hat', gain: 0.75, grid: 'x o x o x o x o x o x o x o x o' },
    ohat: { ch: 'perc', sample: 'ohat', gain: 0.5, grid: '. . x . . . x . . . x . . . x .' },
    shaker: { ch: 'perc', sample: 'shaker', grid: 'o o x o o o x o o o x o o o x o', pan: -0.4 },
    brk: { ch: 'drums', sample: 'brkFunk', slices: 16, srcBpm: 120, gain: 0.5, grid: '0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15' },
    crash: { ch: 'perc', sample: 'crash', grid: at(0, 8, 'X ' + rest(1).slice(2)), gain: 0.6 },
    fill: { ch: 'drums', grid: at(7, 8, '. . . . . . . . snare2 . snare2 snare2 tomH . tomL tomL') },
    riser: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.7 },
    vinyl: { ch: 'fx', grid: 'vinyl ' + rest(2).slice(2), gain: 0.7 },

    // verse: Bbmaj9 | Am7 D7b9 | Gm9 | Cm9 F13
    bassA: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'Bb1! . Bb2 . . Bb1 . F1 . Bb1 . D2 . F2 . Bb1', 'A1! . A2 . . A1 . E1 D2! . D3 . . D2 . A1',
      'G1! . G2 . . G1 . D2 . G1 . Bb1 . D2 . G1', 'C2! . C3 . . C2 . G1 F1! . F2 . . F1 . A1',
    ].join(' | ') },
    epA: { ch: 'keys', sample: 'ep', legato: true, gain: 0.8, grid: [one(MS_BB9), two(MS_AM7, MS_D7), one(MS_GM9), two(MS_CM9, MS_F13)].join(' | ') },
    wahA: { ch: 'guitar', sample: 'wah', gain: 0.8, grid: [
      'Bb2? . Bb2 Bb2? . Bb2 . . Bb2? . Bb2 . . Bb2 . .', 'A2? . A2 A2? . A2 . . D3? . D3 . . D3 . .',
      'G2? . G2 G2? . G2 . . G2? . G2 . . G2 . .', 'C3? . C3 C3? . C3 . . F2? . F2 . . F2 . .',
    ].join(' | ') },
    brassA: { ch: 'brass', sample: 'brass', legato: true, gain: 0.7, grid: [rest(3),
      '. . . . . . . . . . A4+C5+F5! - . A4+C5+F5? . A4+C5+Eb5! -'].join(' | ') },
    leadA: { ch: 'lead', sample: 'lead', legato: true, gain: 0.7, grid: [
      'F5 - - . D5 . C5 - . Bb4 . C5 - D5 - .', 'E5 - - - . D5 . C5 - - . A4 - - - .',
      'D5 - - . F5 . A5 - G5 - - . F5 . D5 .', 'Eb5 - - - - - . . D5 - C5 - A4 - - .',
    ].join(' | ') },

    // chorus: Ebmaj7 | Dm7 G7 | Cm7 | F7sus F7 | Ebmaj7 | Dm7 Gm7 | Cm7 F7 | Bbmaj7
    bassB: { ch: 'bass', sample: 'slap', legato: true, grid: [
      'Eb2! . Eb3 . . Eb2 . Bb1 . Eb2 . G2 . Bb1 . Eb2', 'D2! . D3 . . D2 . A1 G1! . G2 . . G1 . B1',
      'C2! . C3 . . C2 . G1 . C2 . Eb2 . G1 . C2', 'F1! . F2 . . F1 . C2 F1! . F2 . . A1 . C2',
      'Eb2! . Eb3 . . Eb2 . Bb1 . Eb2 . G2 . Bb1 . Eb2', 'D2! . D3 . . D2 . A1 G1! . G2 . . G1 . D2',
      'C2! . C3 . . C2 . G1 F1! . F2 . . F1 . A1', 'Bb1! . Bb2 . . Bb1 . F1 . Bb1 . D2 . F2 Bb1 .',
    ].join(' | ') },
    epB: { ch: 'keys', sample: 'ep', legato: true, gain: 0.75, grid: [
      one(MS_EB), two(MS_DM7, MS_G7), one(MS_CM7), two(MS_F7S, MS_F7), one(MS_EB), two(MS_DM7, MS_GM7), two(MS_CM7, MS_F7), one(MS_BB7),
    ].join(' | ') },
    leadB: { ch: 'lead', sample: 'lead', legato: true, gain: 0.75, grid: [
      'G5 - . F5 . Eb5 - . D5 - . Eb5 . F5 - .', 'F5 - - . Eb5 . D5 - C5 - - . D5 . B4 .',
      'C5 - . D5 . Eb5 - . G5 - - - . F5 Eb5 .', 'F5 - - - - - . . Eb5 - D5 - C5 - A4 .',
      'G5 - . F5 . Eb5 - . D5 - . Eb5 . F5 - .', 'A5 - - . G5 . F5 - D5 - - . F5 . G5 .',
      'Eb5 - . D5 . C5 - . A4 - . C5 . Eb5 .', 'D5 - - - - - - - . . . . . . . .',
    ].join(' | ') },
    // the sung hook: one soulful "ah" carried through the chorus changes
    soulB: { ch: 'pad', sample: 'soulRise', legato: true, gain: 0.5, grid: [
      'Bb4 - - - - - - - - - - - . . . .', 'A4 - - - - - - - B4 - - - - - - -', 'G4 - - - - - - - - - - - . . . .', 'A4 - - - - - - - - - - - - - - -',
      'Bb4 - - - - - - - - - - - . . . .', 'A4 - - - - - - - Bb4 - - - - - - -', 'G4 - - - - - - - A4 - - - - - - -', 'F4 - - - - - - - - - - - - - - -',
    ].join(' | ') },
    brassB: { ch: 'brass', sample: 'brass', legato: true, gain: 0.75, grid: [
      '. . . . . . . . . . . . D5+G5+Bb5! - . .', '. . . . . . . . . . . . D5+F5+B5! - . .',
      '. . . . . . . . . . . . Eb5+G5+C6! - . .', 'Eb5+A5+C6! - . Eb5+A5+C6! . . . . . . . . . . . .',
      '. . . . . . . . . . . . D5+G5+Bb5! - . .', '. . . . . . . . . . . . D5+G5+Bb5! - . .',
      '. . . . . . . . . . . . Eb5+A5+C6! - . .', 'D5+F5+Bb5! - - - . . . . . . . . . . . .',
    ].join(' | ') },

    // bridge: Gm7 | C7 | Fmaj7 | Bbmaj7 | Ebmaj7 | Am7b5 D7 | Gm7 | C7 F7sus
    bassC: { ch: 'bass', sample: 'sub', legato: true, gain: 0.8, grid: [
      'G1 - - - - - - - - - - . D2 - - .', 'C2 - - - - - - - - - - . G1 - - .', 'F1 - - - - - - - - - - . C2 - - .', 'Bb1 - - - - - - - - - - . F1 - - .',
      'Eb2 - - - - - - - - - - . Bb1 - - .', 'A1 - - - - - - - D2 - - - - - - .', 'G1 - - - - - - - - - - . D2 - - .', 'C2 - - - - - - - F1 - - - - - - .',
    ].join(' | ') },
    epC: { ch: 'keys', sample: 'ep', legato: true, gain: 0.8, grid: [
      one(MS_GM7), one(MS_C7), one(MS_FM7), one(MS_BB7), one(MS_EB), two(MS_AM7B5, MS_D7b), one(MS_GM7), two(MS_C7, MS_F7S),
    ].join(' | ') },
    soulC: { ch: 'pad', sample: 'soulRise', legato: true, gain: 0.45, grid:
      'D4 - - - - - - - - - - - - - - - | E4 - - - - - - - - - - - - - - - | C4 - - - - - - - - - - - - - - - | D4 - - - - - - - - - - - - - - - | Eb4 - - - - - - - - - - - - - - - | C4 - - - - - - - D4 - - - - - - - | D4 - - - - - - - - - - - - - - - | E4 - - - - - - - Eb4 - - - - - - -' },
    leadSolo: { ch: 'lead', sample: 'lead', legato: true, gain: 0.75, grid: [
      'Bb5 - . A5 . G5 - . F5 . D5 . F5 - G5 .', 'Bb5 - - - . A5 . G5 - E5 - - . G5 - .',
      'A5 - . G5 . F5 - . E5 . C5 . E5 - F5 .', 'D5 - - - - - . . F5 - . A5 - . C6 .',
      'Bb5 - . G5 . Eb5 - . D5 . Eb5 . G5 - Bb5 .', 'A5 - - . G5 . Eb5 - F#5 - - . A5 . C6 .',
      'Bb5 - . A5 . G5 - . F5 - D5 - Bb4 - . .', 'E5 - - - G5 - - - A5 - - - C6 - - .',
    ].join(' | ') },

    // intro / break / drop / outro
    padIntro: { ch: 'pad', sample: 'pad', legato: true, gain: 0.55, grid: `${MS_BB9} - - - - - - - - - - - - - - - | ${MS_AM7} - - - - - - - ${MS_D7} - - - - - - - | ${MS_GM9} - - - - - - - - - - - - - - - | ${MS_CM9} - - - - - - - ${MS_F13} - - - - - - -` },
    voxIntro: { ch: 'vox', grid: ['goodMorning . . . . . . . . . . . . . . .', rest(1), '. . . . . . . . wakey . . . . . . .', 'count4F! . . . . . . . . . . . . . . .'].join(' | ') },
    voxA: { ch: 'vox', grid: [
      'goodMorning . . . . . . . . . . . . . . .', '. . . . . . . . heyHey . . . . . . .',
      '. . . . . . . . . . . . comeOn . . .', 'yeahLeg . . . . . . . heyYou . . . . . . .',
    ].join(' | ') },
    voxB: { ch: 'vox', grid: [
      'letsDoThis! . . . . . . . . . . . . . . .', '. . . . . . . . chant . . . chant . . .',
      'oohBaby . . . . . . . . . . . . . . .', '. . . . . . . . heyHey~2 . heyHey~2 . yeahLeg~4 . . .',
    ].join(' | ') },
    voxBreak: { ch: 'vox', grid: [
      'wakey . . . . . . . . . . . . . . .', '. . . . . . . . wakey^2 . . . . . . .',
      'heyHey~4 . heyHey~4 . comeOn~2 . comeOn~2 . . . . . . . . .', 'count4F! . . . . . . . . . . . . . . .',
    ].join(' | ') },
    voxDrop: { ch: 'vox', grid: [
      'chant~2 . chant~2 . chant~4 . chant~4 . . . . . heyYou . . .', 'oohBaby . . . . . . . . . . . . . . .',
      'yeahLeg~2 . yeahLeg~2 . yeahLeg~4 . yeahLeg~4 . comeOn . . . . . . .', 'letsDoThis! . . . . . . . . . . . . . . .',
    ].join(' | ') },
    voxOutro: { ch: 'vox', grid: ['goodMorning . . . . . . . . . . . . . . .', rest(1), 'oohBaby . . . . . . . . . . . . . . .', rest(1)].join(' | ') },
  },
  song: [
    { name: 'intro', bars: 4, play: ['padIntro', 'epA', 'shaker', 'vinyl', 'voxIntro', 'riser'] },
    { name: 'A', bars: 8, play: ['kick', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bassA', 'epA', 'wahA', 'brassA', 'voxA'] },
    { name: 'B', bars: 8, play: ['kick', 'snare', 'clap', 'hat', 'ohat', 'shaker', 'brk', 'crash', 'fill', 'bassB', 'epB', 'leadB', 'soulB', 'brassB', 'voxB'] },
    { name: 'A2', bars: 8, play: ['kick', 'clap', 'hat', 'ohat', 'shaker', 'brk', 'crash', 'fill', 'bassA', 'epA', 'wahA', 'brassA', 'leadA', 'voxA'] },
    { name: 'B2', bars: 8, play: ['kick', 'snare', 'clap', 'hat', 'ohat', 'shaker', 'brk', 'crash', 'fill', 'bassB', 'epB', 'leadB', 'soulB', 'brassB', 'voxB', 'wahA'] },
    { name: 'break', bars: 4, play: ['padIntro', 'shaker', 'voxBreak', 'riser'] },
    { name: 'C', bars: 8, play: ['kick', 'clap', 'shaker', 'crash', 'bassC', 'epC', 'soulC'] },
    { name: 'C2', bars: 8, play: ['kick', 'snare', 'clap', 'hat', 'ohat', 'shaker', 'brk', 'crash', 'fill', 'bassC', 'epC', 'soulC', 'leadSolo'] },
    { name: 'drop', bars: 4, play: ['kick', 'clap', 'brk', 'bassA', 'voxDrop', 'riser'] },
    { name: 'B3', bars: 8, transpose: 1, play: ['kick', 'snare', 'clap', 'hat', 'ohat', 'shaker', 'brk', 'crash', 'fill', 'bassB', 'epB', 'leadB', 'soulB', 'brassB', 'voxB'] },
    { name: 'B4', bars: 8, transpose: 1, play: ['kick', 'snare', 'clap', 'hat', 'ohat', 'shaker', 'brk', 'crash', 'fill', 'bassB', 'epB', 'leadB', 'soulB', 'brassB', 'wahA'] },
    { name: 'outro', bars: 4, play: ['padIntro', 'epA', 'shaker', 'voxOutro', 'vinyl'] },
  ],
  loopTo: 1,
};

/** One track per court; the menu plays RADIO 88.8 (Harbor Shotengai's track). */
export const ALL_TRACKS = [SKYDECK_BOUNCE, NEON_EXPRESS, RADIO_888, MATSURI_BREAKS, SKYWARD_SAILS, MORNING_SLOPE];
export const MATCH_TRACKS = [SKYDECK_BOUNCE, NEON_EXPRESS, MATSURI_BREAKS, SKYWARD_SAILS, MORNING_SLOPE];

