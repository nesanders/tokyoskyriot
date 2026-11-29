import type { Track } from './sequencer';

// Hand-written songs. Each grid token is a 16th note; '|' separates bars for readability.
// All compositions are original.

const rest = (bars: number) => Array(bars * 16).fill('.').join(' ');
const at = (bar: number, totalBars: number, content: string) => [rest(bar), content, rest(totalBars - bar - 1)].filter(Boolean).join(' ');

// ---------------------------------------------------------------------------
// 1. SKYDECK BOUNCE — 134 BPM, F minor. Breakbeat funk, slap bass, wah, brass, chopped vox.
// ---------------------------------------------------------------------------
const FM9 = 'Ab3+C4+Eb4+G4', BB9 = 'Ab3+C4+D4+F4', DBM7 = 'Ab3+C4+Db4+F4', EB6 = 'G3+Bb3+C4+Eb4';

export const SKYDECK_BOUNCE: Track = {
  id: 'skydeck', title: 'SKYDECK BOUNCE', artist: 'DJ KANPAI', bpm: 134, swing: 0.1,
  patterns: {
    kick: { ch: 'drums', sample: 'kick', grid:
      'X . . x . . . . . . X . . . . . | X . . x . . . . . . X . . x . .' },
    snare: { ch: 'drums', sample: 'snare', grid:
      '. . . . X . . o . o . . X . . o | . o . . X . . o . . . . X . o .' },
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
      'vYeah! . . . . . . . . . . . . . . .', '. . . . vHey . . . . . . . vHey . . .',
      '. . . . . . . . . . vUh . vUh . . .', 'vKo~2 . vKo . vKo~4 . . . vGo! . . . . . . .',
    ].join(' | ') },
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
      'vYeah! . . . . . . . . . . . . . . .', '. . . . . . . . . . . . vAh^3 . . .',
      'vHey . . vHey . . . . . . . . . . . .', 'vOh . . . . . . . vSay^-2 . vSay^-2 . vYeah^5 . . .',
    ].join(' | ') },
    // intro + break
    vinyl: { ch: 'fx', grid: 'vinyl ' + rest(2).slice(2), gain: 0.8 },
    scratchIntro: { ch: 'fx', grid: [rest(1), 'scratchBaby . . . . . . . . . . . scratchChirp . . .', rest(1), '. . . . . . . . scratchTrans . . . . . . .'].join(' | ') },
    riser: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.8 },
    voxIntro: { ch: 'vox', grid: [rest(3), '. . . . . . . . vHey~2 . vHey . vYeah! . . .'].join(' | ') },
    kickBreak: { ch: 'drums', sample: 'kick', grid: 'X . . . . . . . . . . . . . . . | X . . . . . . . . . X . . . . .' },
    orchBreak: { ch: 'brass', sample: 'orch', grid: 'F3! . . . . . . . . . . F3 . . . . | . . . . . . . . Db3! . . . Eb3! . . .' },
    padBreak: { ch: 'pad', sample: 'pad', legato: true, grid: `${FM9} - - - - - - - - - - - - - - - | ${BB9} - - - - - - - - - - - - - - -` },
    voxBreak: { ch: 'vox', grid: [
      'vAh^-5 . . . . . . . . . . . . . . .', '. . . . . . . . vKo~4 . vKo~4 . . . . .',
      'vOh^-2 . . . . . . . . . . . . . . .', 'vHey~2 . vHey~2 . vHey~4 . vHey~4 . vYeah! . . . . . . .',
    ].join(' | ') },
    scratchBreak: { ch: 'fx', grid: [rest(1), '. . . . . . . . scratchBaby . . . . . . .', rest(1), 'scratchChirp . . . scratchChirp . . . . . . . . . . .'].join(' | ') },
    riserBreak: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.7 },
  },
  song: [
    { name: 'intro', bars: 4, play: ['hat', 'epIntro', 'vinyl', 'scratchIntro', 'riser', 'voxIntro'] },
    { name: 'A', bars: 8, play: ['kick', 'snare', 'hat', 'ohat', 'crash', 'fill', 'bassA', 'epA', 'wahA', 'voxA'] },
    { name: 'B', bars: 8, play: ['kick', 'snare', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bassB', 'brassB', 'leadB', 'epB', 'voxB'] },
    { name: 'break', bars: 4, play: ['kickBreak', 'orchBreak', 'padBreak', 'voxBreak', 'scratchBreak', 'riserBreak', 'shaker'] },
    { name: 'A2', bars: 8, play: ['kick', 'snare', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bassA', 'epA', 'wahA', 'voxA', 'leadB'] },
    { name: 'B2', bars: 8, play: ['kick', 'snare', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bassB', 'brassB', 'leadB', 'epB', 'voxB', 'wahA'] },
  ],
  loopTo: 1,
};

// ---------------------------------------------------------------------------
// 2. NEON EXPRESS — 122 BPM, A minor. Four-on-the-floor electro funk.
// ---------------------------------------------------------------------------
const AM9 = 'C4+E4+G4+B4', D9 = 'F#3+A3+C4+E4', FMAJ7 = 'F3+A3+C4+E4', E7S9 = 'G#3+D4+G4+B4';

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
      'vHey^-2 . . . . . . . vHey^-2 . . . . . . .', '. . . . . . . . . . . . vUh^2 . vUh^2 .',
      'vOh^-3 . . . . . . . . . . . . . . .', '. . . . . . . . vAh^-3~4 . . . vGo^2! . . .',
    ].join(' | ') },
    voxB: { ch: 'vox', grid: [
      'vYeah^-2! . . . . . . . . . . . vSay . vSay .', 'vKo~2 . vKo . . . . . vHey . . . . . . .',
      'vYeah^1 . . . . . . . . . . . vOh^-1 . . .', 'vHey~4 . vHey~4 . vAh^2 . . . vYeah^3! . . . . . . .',
    ].join(' | ') },
    riser: { ch: 'fx', grid: at(2, 4, 'riser ' + rest(1).slice(2)), gain: 0.7 },
    scratch: { ch: 'fx', grid: [rest(1), '. . . . . . . . scratchTrans . . . . . . .', rest(1), 'scratchBaby . . . . . . . scratchChirp . . . . . . .'].join(' | ') },
    kickIntro: { ch: 'drums', sample: 'kick', grid: 'x . . . x . . . x . . . x . . .', gain: 0.6 },
  },
  song: [
    { name: 'intro', bars: 4, play: ['kickIntro', 'hat', 'pad', 'riser', 'scratch'] },
    { name: 'A', bars: 8, play: ['kick', 'clap', 'hat', 'ohat', 'rim', 'crash', 'fill', 'bass', 'ep', 'guitar', 'voxA'] },
    { name: 'B', bars: 8, play: ['kick', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bass', 'sub', 'ep', 'lead', 'brass', 'voxB'] },
    { name: 'break', bars: 4, play: ['pad', 'voxA', 'scratch', 'riser', 'shaker'] },
    { name: 'A2', bars: 8, play: ['kick', 'clap', 'hat', 'ohat', 'rim', 'shaker', 'crash', 'fill', 'bass', 'ep', 'guitar', 'voxA', 'brass'] },
    { name: 'B2', bars: 8, play: ['kick', 'clap', 'hat', 'ohat', 'shaker', 'crash', 'fill', 'bass', 'sub', 'ep', 'lead', 'brass', 'voxB', 'guitar'] },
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
    vox: { ch: 'vox', grid: [rest(3), '. . . . . . . . vOh^-7 . . . . . . .', rest(3), '. . . . vAh^-9 . . . . . . . vUh^-5 . . .'].join(' | '), gain: 0.6 },
    lead: { ch: 'lead', sample: 'lead', legato: true, gain: 0.7, grid: [
      rest(4),
      'A4 - - . C5 - D5 - - - . . . . . .', 'D5 - - . C5 - A4 - - - . . G4 - - .',
      'E4 - - - . . G4 - A4 - - - - - . .', 'C#5 - - - - - . . A4 - - - - - - -',
    ].join(' | ') },
  },
  song: [
    { name: 'A', bars: 4, play: ['kick', 'snare', 'hat', 'ep', 'bass', 'vinyl', 'vox'] },
    { name: 'B', bars: 8, play: ['kick', 'snare', 'hat', 'ep', 'bass', 'vinyl', 'vox', 'lead'] },
  ],
  loopTo: 0,
};

export const MATCH_TRACKS = [SKYDECK_BOUNCE, NEON_EXPRESS];
