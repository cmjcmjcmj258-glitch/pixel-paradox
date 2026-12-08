import type { AudioTrack } from '../types.ts';
import type { DutyCycle } from './synth.ts';

export interface StepNote {
  note: number; // MIDI note number
  len?: number; // Duration in 16th-note steps (default 1)
  vel?: number; // Relative velocity 0..1 (default 1)
  slide?: number; // Optional target MIDI note
}

export type NoteCell = StepNote | number | null;
export type DrumCell = 'k' | 's' | 'h' | 'o' | 'c' | null;

export interface StemPattern {
  pulse1: NoteCell[];
  pulse1Duty: DutyCycle;
  pulse2: NoteCell[];
  pulse2Duty: DutyCycle;
  triangle: NoteCell[];
  noise: DrumCell[];
}

export interface TrackData {
  id: Exclude<AudioTrack, 'none'>;
  bpm: number;
  stepsPerBeat: number;
  loopSteps: number;
  mario: StemPattern;
  iwanna: StemPattern;
}

// MIDI note constants
const R = null;
const C2 = 36, D2 = 38, Eb2 = 39, E2 = 40, F2 = 41, Fs2 = 42, G2 = 43, Ab2 = 44, A2 = 45, Bb2 = 46, B2 = 47;
const C3 = 48, Cs3 = 49, D3 = 50, Eb3 = 51, E3 = 52, F3 = 53, Fs3 = 54, G3 = 55, Ab3 = 56, A3 = 57, Bb3 = 58, B3 = 59;
const C4 = 60, Cs4 = 61, D4 = 62, Eb4 = 63, E4 = 64, F4 = 65, Fs4 = 66, G4 = 67, Ab4 = 68, A4 = 69, Bb4 = 70, B4 = 71;
const C5 = 72, Cs5 = 73, D5 = 74, Eb5 = 75, E5 = 76, F5 = 77, Fs5 = 78, G5 = 79, Ab5 = 80, A5 = 81, Bb5 = 82, B5 = 83;
const C6 = 84, Cs6 = 85, D6 = 86;

const n = (note: number, len = 1, vel = 1, slide?: number): StepNote =>
  slide !== undefined ? { note, len, vel, slide } : { note, len, vel };

/** Guarantees a bar is exactly 16 steps long. */
function bar16(cells: NoteCell[]): NoteCell[] {
  if (cells.length === 16) return cells;
  if (cells.length > 16) return cells.slice(0, 16);
  const out = cells.slice();
  while (out.length < 16) out.push(R);
  return out;
}

/** Builds a 16-step arpeggio bar repeating a chord cycle. */
function arp16(notes: number[], vel = 0.58): NoteCell[] {
  const out: NoteCell[] = [];
  for (let i = 0; i < 16; i++) {
    out.push(n(notes[i % notes.length], 1, vel));
  }
  return out;
}

/** Builds a 16-step offbeat chord stab bar. */
function offbeat16(n1: number, n2: number, vel = 0.55): NoteCell[] {
  return [
    R, R, n(n1, 1, vel), R,
    R, R, n(n2, 1, vel), R,
    R, R, n(n1, 1, vel), R,
    R, R, n(n2, 1, vel), R,
  ];
}

/** Builds a bouncy 16-step root-fifth octave bass bar (quarter/eighth feel). */
function bassBounce16(r1: number, f1: number, r2: number, f2: number): NoteCell[] {
  return [
    n(r1, 2), R, n(f1, 2), R,
    n(r1, 2), R, n(f1, 2), R,
    n(r2, 2), R, n(f2, 2), R,
    n(r2, 2), R, n(f2, 2), R,
  ];
}

/** Builds a driving 16-step minor/tense bass bar. */
function bassDrive16(r1: number, o1: number, r2: number, o2: number): NoteCell[] {
  return [
    n(r1, 1), n(r1, 1), n(o1, 1), R,
    n(r1, 1), n(r1, 1), n(o1, 1), R,
    n(r2, 1), n(r2, 1), n(o2, 1), R,
    n(r2, 1), n(o2, 1), n(r2, 1), R,
  ];
}

// 16-step drum grooves
const DRUM_POP_A: DrumCell[] = [
  'k', R, 'h', R, 's', R, 'h', R,
  'k', 'k', 'h', R, 's', R, 'o', R,
];
const DRUM_POP_B: DrumCell[] = [
  'k', R, 'h', R, 's', R, 'h', 'k',
  R, 'k', 'h', R, 's', 'h', 's', 'o',
];
const DRUM_TRAP_A: DrumCell[] = [
  'k', 'h', 'h', 'h', 's', 'h', 'k', 'h',
  'k', 'h', 'h', 'k', 's', 'h', 'o', 'h',
];
const DRUM_TRAP_B: DrumCell[] = [
  'k', 'h', 'k', 'h', 's', 'h', 's', 'h',
  'k', 'k', 's', 'h', 's', 's', 'o', 'c',
];
const DRUM_GROOVE_A: DrumCell[] = [
  'k', R, 'h', 'h', 's', R, 'h', R,
  'k', R, 'h', R, 's', R, 'k', 'h',
];
const DRUM_BOSS_MARIO: DrumCell[] = [
  'k', 'h', 'k', 'h', 's', 'h', 'k', 'h',
  'k', 'h', 'k', 'h', 's', 'h', 's', 'o',
];
const DRUM_BOSS_IWANNA: DrumCell[] = [
  'k', 'k', 'h', 's', 'k', 'h', 's', 'h',
  'k', 'k', 'h', 's', 'k', 's', 's', 'c',
];
const DRUM_TITLE: DrumCell[] = [
  'k', R, 'h', R, 's', R, 'h', R,
  'k', R, 'h', 'k', 's', R, 'o', R,
];
const DRUM_VICTORY: DrumCell[] = [
  'k', R, 'h', 'k', 's', R, 'h', R,
  'k', 'k', 'h', R, 's', 's', 'c', R,
];

// ============================================================================
// TRACK 1: TITLE THEME (116 BPM, G Major <-> G Minor)
// ============================================================================
const TITLE_TRACK: TrackData = {
  id: 'title',
  bpm: 116,
  stepsPerBeat: 4,
  loopSteps: 64,
  mario: {
    pulse1Duty: 0.25,
    pulse2Duty: 0.125,
    pulse1: [
      ...bar16([n(G5, 2), R, n(D5, 2), R, n(B4, 2), R, n(G4, 2), R, n(A4, 2), n(B4, 2), n(C5, 2), R, n(D5, 3), R, R, R]),
      ...bar16([n(E5, 2), R, n(D5, 2), R, n(C5, 2), R, n(B4, 2), R, n(A4, 2), R, n(G4, 2), R, n(A4, 3), R, R, R]),
      ...bar16([n(G5, 2), R, n(Fs5, 2), R, n(G5, 2), R, n(B5, 2), R, n(A5, 2), R, n(G5, 2), R, n(E5, 3), R, R, R]),
      ...bar16([n(D5, 2), n(E5, 2), n(Fs5, 2), R, n(G5, 4), R, R, R, n(D5, 2), R, n(B4, 2), R]),
    ],
    pulse2: [
      ...offbeat16(B4, D5, 0.55),
      ...offbeat16(C5, E5, 0.55),
      ...offbeat16(B4, D5, 0.55),
      ...offbeat16(A4, D5, 0.55),
    ],
    triangle: [
      ...bassBounce16(G2, G3, D3, G3),
      ...bassBounce16(C3, C4, G3, D3),
      ...bassBounce16(E3, B3, C3, G3),
      ...bassBounce16(D3, A3, G2, D3),
    ],
    noise: [...DRUM_TITLE, ...DRUM_TITLE, ...DRUM_TITLE, ...DRUM_POP_B],
  },
  iwanna: {
    pulse1Duty: 0.5,
    pulse2Duty: 0.125,
    pulse1: [
      ...bar16([n(G5, 2), R, n(D5, 2), R, n(Bb4, 2), R, n(G4, 2), R, n(A4, 2), n(Bb4, 2), n(C5, 2), R, n(D5, 3), R, R, R]),
      ...bar16([n(Eb5, 2), R, n(D5, 2), R, n(C5, 2), R, n(Bb4, 2), R, n(A4, 2), R, n(G4, 2), R, n(Fs4, 3), R, R, R]),
      ...bar16([n(G5, 2), R, n(Fs5, 2), R, n(G5, 2), R, n(Bb5, 2), R, n(A5, 2), R, n(G5, 2), R, n(Eb5, 3), R, R, R]),
      ...bar16([n(D5, 2), n(Eb5, 2), n(Fs5, 2), R, n(G5, 4), R, R, R, n(D5, 2), R, n(Bb4, 2), R]),
    ],
    pulse2: [
      ...arp16([G4, Bb4, D5, Bb4], 0.55),
      ...arp16([Eb4, G4, C5, G4], 0.55),
      ...arp16([G4, Bb4, D5, G5], 0.55),
      ...arp16([D4, Fs4, A4, D5], 0.55),
    ],
    triangle: [
      ...bassDrive16(G2, G3, D3, Bb3),
      ...bassDrive16(C3, C4, D3, A3),
      ...bassDrive16(Eb3, Bb3, C3, G3),
      ...bassDrive16(D3, A3, G2, D3),
    ],
    noise: [...DRUM_TRAP_A, ...DRUM_TRAP_A, ...DRUM_TRAP_A, ...DRUM_TRAP_B],
  },
};

// ============================================================================
// TRACK 2: PLAINS (128 BPM, C Major <-> C Harmonic Minor)
// ============================================================================
const PLAINS_TRACK: TrackData = {
  id: 'plains',
  bpm: 128,
  stepsPerBeat: 4,
  loopSteps: 64,
  mario: {
    pulse1Duty: 0.25,
    pulse2Duty: 0.5,
    pulse1: [
      ...bar16([n(E5, 1), R, n(E5, 2), R, n(E5, 1), R, n(C5, 1), n(E5, 2), n(G5, 3), R, R, R, n(G4, 3), R]),
      ...bar16([n(C5, 2), R, n(G4, 2), R, n(E4, 2), R, n(A4, 2), R, n(B4, 2), R, n(Bb4, 1), n(A4, 2), R, n(G4, 1), R]),
      ...bar16([n(E5, 2), n(G5, 2), n(A5, 2), R, n(F5, 1), n(G5, 2), R, n(E5, 2), R, n(C5, 1), n(D5, 1), n(B4, 2), R]),
      ...bar16([n(G5, 1), n(Fs5, 1), n(F5, 1), n(Eb5, 2), n(E5, 2), R, n(Ab4, 1), n(A4, 1), n(C5, 2), n(A4, 1), n(C5, 1), n(D5, 2)]),
    ],
    pulse2: [
      ...offbeat16(G4, C5, 0.55),
      ...offbeat16(E4, G4, 0.55),
      ...offbeat16(C5, F5, 0.55),
      ...offbeat16(B4, D5, 0.55),
    ],
    triangle: [
      ...bassBounce16(C3, G3, G2, D3),
      ...bassBounce16(C3, G3, A2, E3),
      ...bassBounce16(F2, C3, G2, D3),
      ...bassBounce16(F2, C3, C3, G3),
    ],
    noise: [...DRUM_POP_A, ...DRUM_POP_B, ...DRUM_POP_A, ...DRUM_POP_B],
  },
  iwanna: {
    pulse1Duty: 0.125,
    pulse2Duty: 0.25,
    pulse1: [
      ...bar16([n(Eb5, 1), R, n(Eb5, 2), R, n(Eb5, 1), R, n(C5, 1), n(Eb5, 2), n(G5, 3), R, R, R, n(G4, 3), R]),
      ...bar16([n(C5, 2), R, n(G4, 2), R, n(Eb4, 2), R, n(Ab4, 2), R, n(B4, 2), R, n(Bb4, 1), n(Ab4, 2), R, n(G4, 1), R]),
      ...bar16([n(Eb5, 2), n(G5, 2), n(Ab5, 2), R, n(F5, 1), n(G5, 2), R, n(Eb5, 2), R, n(C5, 1), n(D5, 1), n(B4, 2), R]),
      ...bar16([n(G5, 1), n(Fs5, 1), n(F5, 1), n(Eb5, 2), n(D5, 2), R, n(Ab4, 1), n(B4, 1), n(C5, 2), n(D5, 1), n(Eb5, 1), n(B4, 2)]),
    ],
    pulse2: [
      ...arp16([C4, Eb4, G4, C5], 0.58),
      ...arp16([Ab3, C4, Eb4, Ab4], 0.58),
      ...arp16([F4, Ab4, C5, Eb5], 0.58),
      ...arp16([G4, B4, D5, F5], 0.62),
    ],
    triangle: [
      ...bassDrive16(C3, C4, G2, D3),
      ...bassDrive16(Ab2, Eb3, G2, D3),
      ...bassDrive16(F2, C3, Eb2, Bb2),
      ...bassDrive16(Ab2, Eb3, G2, B2),
    ],
    noise: [...DRUM_TRAP_A, ...DRUM_TRAP_B, ...DRUM_TRAP_A, ...DRUM_TRAP_B],
  },
};

// ============================================================================
// TRACK 3: UNDERGROUND (118 BPM, A Dorian/Minor <-> A Phrygian/Diminished)
// ============================================================================
const UNDERGROUND_TRACK: TrackData = {
  id: 'underground',
  bpm: 118,
  stepsPerBeat: 4,
  loopSteps: 64,
  mario: {
    pulse1Duty: 0.5,
    pulse2Duty: 0.125,
    pulse1: [
      ...bar16([n(A4, 1), n(A5, 1), n(F4, 1), n(F5, 1), n(G4, 1), n(G5, 1), R, R, n(E4, 1), n(E5, 1), n(C4, 1), n(C5, 1), n(D4, 1), n(D5, 1), R, R]),
      ...bar16([n(A4, 1), n(C5, 1), n(E5, 2), n(D5, 2), n(C5, 2), n(B4, 2), n(G4, 2), n(A4, 3), R, R]),
      ...bar16([n(F4, 1), n(F5, 1), n(D4, 1), n(D5, 1), n(E4, 1), n(E5, 1), R, R, n(C4, 1), n(C5, 1), n(A3, 1), n(A4, 1), n(B3, 1), n(B4, 1), R, R]),
      ...bar16([n(E5, 2), n(D5, 2), n(C5, 2), n(B4, 2), n(C5, 2), n(D5, 2), n(E5, 3), R, R]),
    ],
    pulse2: [
      ...bar16([R, R, R, R, R, R, n(C5, 1, 0.55), n(E5, 1, 0.55), R, R, R, R, R, R, n(B4, 1, 0.55), n(D5, 1, 0.55)]),
      ...offbeat16(C5, E5, 0.5),
      ...bar16([R, R, R, R, R, R, n(A4, 1, 0.55), n(C5, 1, 0.55), R, R, R, R, R, R, n(G4, 1, 0.55), n(B4, 1, 0.55)]),
      ...offbeat16(B4, E5, 0.5),
    ],
    triangle: [
      ...bar16([n(A2, 1), n(A3, 1), n(F2, 1), n(F3, 1), n(G2, 1), n(G3, 1), R, R, n(E2, 1), n(E3, 1), n(C2, 1), n(C3, 1), n(D2, 1), n(D3, 1), R, R]),
      ...bassBounce16(A2, E3, G2, D3),
      ...bar16([n(F2, 1), n(F3, 1), n(D2, 1), n(D3, 1), n(E2, 1), n(E3, 1), R, R, n(C2, 1), n(C3, 1), n(A2, 1), n(A3, 1), n(B2, 1), n(B3, 1), R, R]),
      ...bassBounce16(A2, E3, E2, B2),
    ],
    noise: [...DRUM_GROOVE_A, ...DRUM_GROOVE_A, ...DRUM_GROOVE_A, ...DRUM_POP_B],
  },
  iwanna: {
    pulse1Duty: 0.125,
    pulse2Duty: 0.25,
    pulse1: [
      ...bar16([n(A4, 1), n(Bb4, 1), n(A4, 1), n(E5, 1), n(Eb5, 2), R, n(C5, 2), n(B4, 1), n(C5, 1), n(B4, 1), n(F5, 1), n(E5, 2), R, n(D5, 2)]),
      ...bar16([n(A4, 1), n(C5, 1), n(Eb5, 2), n(D5, 2), n(Bb4, 2), n(A4, 2), n(Ab4, 2), n(A4, 3), R, R]),
      ...bar16([n(F4, 1), n(F5, 1), n(E4, 1), n(E5, 1), n(Eb4, 1), n(Eb5, 1), R, R, n(D4, 1), n(D5, 1), n(Bb3, 1), n(Bb4, 1), n(B3, 1), n(B4, 1), R, R]),
      ...bar16([n(E5, 2), n(Eb5, 2), n(D5, 2), n(Bb4, 2), n(C5, 2), n(Bb4, 2), n(A4, 3), R, R]),
    ],
    pulse2: [
      ...arp16([A3, Bb3, E4, A4], 0.55),
      ...arp16([G3, Bb3, Eb4, G4], 0.55),
      ...arp16([F3, A3, Eb4, F4], 0.55),
      ...arp16([E3, Ab3, D4, E4], 0.6),
    ],
    triangle: [
      ...bassDrive16(A2, E3, Bb2, F3),
      ...bassDrive16(A2, Eb3, G2, D3),
      ...bassDrive16(F2, C3, Eb2, Bb2),
      ...bassDrive16(E2, B2, A2, E3),
    ],
    noise: [...DRUM_TRAP_A, ...DRUM_TRAP_A, ...DRUM_TRAP_A, ...DRUM_TRAP_B],
  },
};

// ============================================================================
// TRACK 4: SKY (132 BPM, F Major/Lydian <-> F Minor)
// ============================================================================
const SKY_TRACK: TrackData = {
  id: 'sky',
  bpm: 132,
  stepsPerBeat: 4,
  loopSteps: 64,
  mario: {
    pulse1Duty: 0.25,
    pulse2Duty: 0.125,
    pulse1: [
      ...bar16([n(F5, 2), n(A5, 2), n(C6, 3), R, n(D6, 2), n(C6, 2), n(A5, 2), n(G5, 2)]),
      ...bar16([n(F5, 2), n(G5, 2), n(A5, 3), R, n(C5, 2), n(F5, 2), n(G5, 2), n(A5, 2)]),
      ...bar16([n(Bb5, 2), n(D6, 2), n(C6, 2), n(A5, 2), n(G5, 2), n(A5, 2), n(F5, 2), n(D5, 2)]),
      ...bar16([n(C5, 2), n(E5, 2), n(G5, 2), n(C6, 2), n(A5, 4), R, n(G5, 2), R]),
    ],
    pulse2: [
      ...arp16([F4, A4, C5, E5], 0.5),
      ...arp16([D4, F4, A4, C5], 0.5),
      ...arp16([Bb3, D4, F4, A4], 0.5),
      ...arp16([C4, E4, G4, Bb4], 0.5),
    ],
    triangle: [
      ...bassBounce16(F3, C4, D3, A3),
      ...bassBounce16(Bb2, F3, C3, G3),
      ...bassBounce16(F3, C4, Bb2, F3),
      ...bassBounce16(C3, G3, F3, C4),
    ],
    noise: [...DRUM_POP_A, ...DRUM_POP_A, ...DRUM_POP_B, ...DRUM_POP_B],
  },
  iwanna: {
    pulse1Duty: 0.5,
    pulse2Duty: 0.125,
    pulse1: [
      ...bar16([n(F5, 2), n(Ab5, 2), n(C6, 3), R, n(Cs6, 2), n(C6, 2), n(Ab5, 2), n(G5, 2)]),
      ...bar16([n(F5, 2), n(G5, 2), n(Ab5, 3), R, n(C5, 2), n(F5, 2), n(G5, 2), n(Ab5, 2)]),
      ...bar16([n(Bb5, 2), n(Cs6, 2), n(C6, 2), n(Ab5, 2), n(G5, 2), n(Ab5, 2), n(F5, 2), n(Cs5, 2)]),
      ...bar16([n(C5, 2), n(E5, 2), n(G5, 2), n(C6, 2), n(Ab5, 4), R, n(G5, 2), R]),
    ],
    pulse2: [
      ...arp16([F4, Ab4, C5, F5], 0.62),
      ...arp16([Cs4, F4, Ab4, C5], 0.62),
      ...arp16([Bb3, Cs4, F4, Ab4], 0.62),
      ...arp16([C4, E4, G4, Bb4], 0.65),
    ],
    triangle: [
      ...bassDrive16(F3, C4, Eb3, Bb3),
      ...bassDrive16(Cs3, Ab3, C3, G3),
      ...bassDrive16(Bb2, F3, G2, D3),
      ...bassDrive16(C3, G3, F3, C4),
    ],
    noise: [...DRUM_TRAP_A, ...DRUM_TRAP_B, ...DRUM_BOSS_IWANNA, ...DRUM_TRAP_B],
  },
};

// ============================================================================
// TRACK 5: FORTRESS (136 BPM, E Minor <-> E Phrygian Industrial)
// ============================================================================
const FORTRESS_TRACK: TrackData = {
  id: 'fortress',
  bpm: 136,
  stepsPerBeat: 4,
  loopSteps: 64,
  mario: {
    pulse1Duty: 0.5,
    pulse2Duty: 0.25,
    pulse1: [
      ...bar16([n(E5, 2), n(B4, 2), n(E5, 2), n(G5, 2), n(Fs5, 2), n(E5, 2), n(D5, 2), n(B4, 2)]),
      ...bar16([n(C5, 2), n(D5, 2), n(E5, 3), R, n(D5, 2), n(C5, 2), n(B4, 4)]),
      ...bar16([n(E5, 2), n(G5, 2), n(A5, 2), n(G5, 2), n(Fs5, 2), n(E5, 2), n(D5, 2), n(E5, 2)]),
      ...bar16([n(C5, 2), n(B4, 2), n(A4, 2), n(B4, 2), n(E5, 4), R, n(B4, 2), R]),
    ],
    pulse2: [
      ...offbeat16(E4, B4, 0.58),
      ...offbeat16(C4, G4, 0.58),
      ...offbeat16(E4, A4, 0.58),
      ...offbeat16(B3, Eb4, 0.6),
    ],
    triangle: [
      ...bassDrive16(E2, E3, G2, D3),
      ...bassDrive16(C3, G3, B2, Fs3),
      ...bassDrive16(E2, E3, A2, E3),
      ...bassDrive16(C3, G3, B2, Fs3),
    ],
    noise: [...DRUM_BOSS_MARIO, ...DRUM_POP_B, ...DRUM_BOSS_MARIO, ...DRUM_TRAP_B],
  },
  iwanna: {
    pulse1Duty: 0.125,
    pulse2Duty: 0.25,
    pulse1: [
      ...bar16([n(E5, 1), n(F5, 1), n(E5, 1), n(B4, 1), n(E5, 2), n(G5, 2), n(F5, 2), n(E5, 2), n(D5, 2), n(C5, 2)]),
      ...bar16([n(Bb4, 2), n(C5, 2), n(E5, 3), R, n(F5, 2), n(E5, 2), n(B4, 4)]),
      ...bar16([n(E5, 1), n(F5, 1), n(G5, 2), n(A5, 2), n(G5, 2), n(F5, 2), n(E5, 2), n(D5, 2), n(F5, 2)]),
      ...bar16([n(C5, 2), n(B4, 2), n(A4, 2), n(F5, 2), n(E5, 4), R, n(B4, 2), R]),
    ],
    pulse2: [
      ...arp16([E4, F4, B4, E5], 0.62),
      ...arp16([C4, F4, A4, C5], 0.62),
      ...arp16([D4, G4, Bb4, D5], 0.64),
      ...arp16([B3, Eb4, Fs4, B4], 0.68),
    ],
    triangle: [
      ...bassDrive16(E2, E3, F2, C3),
      ...bassDrive16(D2, A2, B2, Fs3),
      ...bassDrive16(E2, E3, F2, C3),
      ...bassDrive16(C3, G3, B2, Fs3),
    ],
    noise: [...DRUM_BOSS_IWANNA, ...DRUM_TRAP_B, ...DRUM_BOSS_IWANNA, ...DRUM_TRAP_B],
  },
};

// ============================================================================
// TRACK 6: VOID (140 BPM, F# Minor <-> Chromatic Glitch Void)
// ============================================================================
const VOID_TRACK: TrackData = {
  id: 'void',
  bpm: 140,
  stepsPerBeat: 4,
  loopSteps: 64,
  mario: {
    pulse1Duty: 0.25,
    pulse2Duty: 0.125,
    pulse1: [
      ...bar16([n(Fs5, 2), n(Cs6, 2), n(B5, 2), n(A5, 2), n(Ab5, 2), n(A5, 2), n(E5, 4)]),
      ...bar16([n(D5, 2), n(E5, 2), n(Fs5, 3), R, n(Cs5, 2), n(E5, 2), n(Ab5, 4)]),
      ...bar16([n(Fs5, 2), n(A5, 2), n(Cs6, 2), n(B5, 2), n(A5, 2), n(Ab5, 2), n(Fs5, 2), n(E5, 2)]),
      ...bar16([n(D5, 2), n(Cs5, 2), n(B4, 2), n(Cs5, 2), n(Fs5, 4), R, n(Cs5, 2), R]),
    ],
    pulse2: [
      ...arp16([Fs4, A4, Cs5, E5], 0.56),
      ...arp16([D4, Fs4, A4, D5], 0.56),
      ...arp16([E4, Ab4, B4, E5], 0.56),
      ...arp16([Cs4, F4, Ab4, Cs5], 0.6),
    ],
    triangle: [
      ...bassBounce16(Fs2, Cs3, D3, A3),
      ...bassBounce16(E3, B3, Cs3, Ab3),
      ...bassBounce16(Fs2, Cs3, D3, A3),
      ...bassBounce16(E3, B3, Cs3, Fs3),
    ],
    noise: [...DRUM_GROOVE_A, ...DRUM_POP_B, ...DRUM_GROOVE_A, ...DRUM_TRAP_B],
  },
  iwanna: {
    pulse1Duty: 0.125,
    pulse2Duty: 0.25,
    pulse1: [
      ...bar16([n(Fs5, 1), n(G5, 1), n(Cs6, 2), n(C6, 2), n(B5, 2), n(Bb5, 2), n(A5, 2), n(G5, 2), n(Fs5, 2)]),
      ...bar16([n(F5, 2), n(E5, 2), n(Fs5, 3), R, n(Cs5, 2), n(G5, 2), n(Ab5, 4)]),
      ...bar16([n(Fs5, 1), n(A5, 1), n(C6, 2), n(Cs6, 2), n(B5, 2), n(A5, 2), n(G5, 2), n(Fs5, 2), n(E5, 2)]),
      ...bar16([n(Eb5, 2), n(Cs5, 2), n(C5, 2), n(G5, 2), n(Fs5, 4), R, n(Cs5, 2), R]),
    ],
    pulse2: [
      ...arp16([Fs4, G4, C5, Fs5], 0.65),
      ...arp16([F4, Ab4, B4, F5], 0.65),
      ...arp16([E4, G4, Bb4, E5], 0.66),
      ...arp16([Eb4, Fs4, A4, Eb5], 0.7),
    ],
    triangle: [
      ...bassDrive16(Fs2, Fs3, G2, D3),
      ...bassDrive16(E2, B2, Cs3, G3),
      ...bassDrive16(Fs2, Fs3, G2, D3),
      ...bassDrive16(E2, B2, Cs3, Fs3),
    ],
    noise: [...DRUM_BOSS_IWANNA, ...DRUM_TRAP_B, ...DRUM_BOSS_IWANNA, ...DRUM_BOSS_IWANNA],
  },
};

// ============================================================================
// TRACK 7: BOSS (144 BPM, D Minor <-> D Phrygian/Chromatic)
// ============================================================================
const BOSS_TRACK: TrackData = {
  id: 'boss',
  bpm: 144,
  stepsPerBeat: 4,
  loopSteps: 64,
  mario: {
    pulse1Duty: 0.5,
    pulse2Duty: 0.25,
    pulse1: [
      ...bar16([n(D5, 2), n(D5, 1), n(D5, 1), n(F5, 2), n(E5, 2), n(D5, 2), n(C5, 2), n(D5, 4)]),
      ...bar16([n(Bb4, 2), n(Bb4, 1), n(Bb4, 1), n(D5, 2), n(C5, 2), n(A4, 4), R, R, R, R]),
      ...bar16([n(D5, 2), n(F5, 2), n(A5, 2), n(G5, 2), n(F5, 2), n(E5, 2), n(D5, 2), n(C5, 2)]),
      ...bar16([n(Bb4, 2), n(C5, 2), n(D5, 2), n(E5, 2), n(A5, 4), R, n(E5, 2), R]),
    ],
    pulse2: [
      ...arp16([D4, F4, A4, D5], 0.55),
      ...arp16([Bb3, D4, F4, Bb4], 0.55),
      ...arp16([G3, Bb3, D4, G4], 0.55),
      ...arp16([A3, Cs4, E4, A4], 0.6),
    ],
    triangle: [
      ...bassDrive16(D3, D4, C3, G3),
      ...bassDrive16(Bb2, F3, A2, E3),
      ...bassDrive16(D3, A3, G2, D3),
      ...bassDrive16(Bb2, F3, A2, E3),
    ],
    noise: [...DRUM_BOSS_MARIO, ...DRUM_BOSS_MARIO, ...DRUM_BOSS_MARIO, ...DRUM_TRAP_B],
  },
  iwanna: {
    pulse1Duty: 0.125,
    pulse2Duty: 0.25,
    pulse1: [
      ...bar16([n(D5, 1), n(Eb5, 1), n(D5, 1), n(A5, 1), n(G5, 1), n(F5, 1), n(Eb5, 1), n(D5, 1), n(Eb5, 1), n(F5, 1), n(G5, 1), n(Ab5, 1), n(A5, 2), R, n(Eb5, 2)]),
      ...bar16([n(Bb5, 1), n(A5, 1), n(G5, 1), n(F5, 1), n(Eb5, 1), n(D5, 1), n(Cs5, 1), n(D5, 1), n(E5, 2), n(F5, 2), n(A5, 3), R]),
      ...bar16([n(D6, 1), n(C6, 1), n(Bb5, 1), n(A5, 1), n(G5, 1), n(F5, 1), n(Eb5, 1), n(D5, 1), n(Cs5, 1), n(D5, 1), n(Eb5, 1), n(E5, 1), n(F5, 2), n(G5, 2)]),
      ...bar16([n(A5, 1), n(Bb5, 1), n(A5, 1), n(G5, 1), n(F5, 1), n(Eb5, 1), n(D5, 1), n(Cs5, 1), n(D5, 2), n(A5, 2), n(D6, 3), R]),
    ],
    pulse2: [
      ...arp16([D4, Eb4, A4, D5], 0.65),
      ...arp16([Eb4, G4, Bb4, Eb5], 0.65),
      ...arp16([G4, Bb4, Cs5, G5], 0.68),
      ...arp16([A4, Cs5, E5, A5], 0.72),
    ],
    triangle: [
      ...bassDrive16(D2, D3, Eb2, Eb3),
      ...bassDrive16(Bb2, F3, A2, E3),
      ...bassDrive16(D2, D3, G2, D3),
      ...bassDrive16(Eb2, Bb2, A2, E3),
    ],
    noise: [...DRUM_BOSS_IWANNA, ...DRUM_BOSS_IWANNA, ...DRUM_BOSS_IWANNA, ...DRUM_BOSS_IWANNA],
  },
};

// ============================================================================
// TRACK 6: VICTORY (136 BPM, C Major)
// ============================================================================
const VICTORY_TRACK: TrackData = {
  id: 'victory',
  bpm: 136,
  stepsPerBeat: 4,
  loopSteps: 64,
  mario: {
    pulse1Duty: 0.25,
    pulse2Duty: 0.5,
    pulse1: [
      ...bar16([n(C5, 2), n(E5, 2), n(G5, 3), R, n(C6, 3), R, n(G5, 2), n(E5, 2)]),
      ...bar16([n(F5, 2), n(A5, 2), n(G5, 4), R, R, R, n(D5, 2), n(E5, 2)]),
      ...bar16([n(F5, 2), n(A5, 2), n(G5, 2), n(F5, 2), n(E5, 2), n(D5, 2), n(C5, 4)]),
      ...bar16([n(G5, 2), n(E5, 2), n(C5, 2), n(G5, 2), n(C6, 6), R, R]),
    ],
    pulse2: [
      ...arp16([C4, E4, G4, C5], 0.55),
      ...arp16([F4, A4, C5, F5], 0.55),
      ...arp16([G4, B4, D5, G5], 0.55),
      ...arp16([C4, E4, G4, C5], 0.6),
    ],
    triangle: [
      ...bassBounce16(C3, G3, E3, C4),
      ...bassBounce16(F3, C4, G3, D3),
      ...bassBounce16(D3, A3, G2, D3),
      ...bassBounce16(C3, G3, C3, G3),
    ],
    noise: [...DRUM_VICTORY, ...DRUM_VICTORY, ...DRUM_VICTORY, ...DRUM_VICTORY],
  },
  iwanna: {
    pulse1Duty: 0.25,
    pulse2Duty: 0.125,
    pulse1: [
      ...bar16([n(C5, 2), n(E5, 2), n(G5, 3), R, n(C6, 3), R, n(G5, 2), n(E5, 2)]),
      ...bar16([n(F5, 2), n(A5, 2), n(G5, 4), R, R, R, n(D5, 2), n(E5, 2)]),
      ...bar16([n(F5, 2), n(A5, 2), n(G5, 2), n(F5, 2), n(E5, 2), n(D5, 2), n(C5, 4)]),
      ...bar16([n(G5, 2), n(E5, 2), n(C5, 2), n(G5, 2), n(C6, 6), R, R]),
    ],
    pulse2: [
      ...arp16([C4, E4, G4, C5], 0.55),
      ...arp16([F4, A4, C5, F5], 0.55),
      ...arp16([G4, B4, D5, G5], 0.55),
      ...arp16([C4, E4, G4, C5], 0.6),
    ],
    triangle: [
      ...bassBounce16(C3, G3, E3, C4),
      ...bassBounce16(F3, C4, G3, D3),
      ...bassBounce16(D3, A3, G2, D3),
      ...bassBounce16(C3, G3, C3, G3),
    ],
    noise: [...DRUM_VICTORY, ...DRUM_VICTORY, ...DRUM_VICTORY, ...DRUM_VICTORY],
  },
};

export const TRACKS: Record<Exclude<AudioTrack, 'none'>, TrackData> = {
  title: TITLE_TRACK,
  plains: PLAINS_TRACK,
  underground: UNDERGROUND_TRACK,
  sky: SKY_TRACK,
  fortress: FORTRESS_TRACK,
  void: VOID_TRACK,
  boss: BOSS_TRACK,
  victory: VICTORY_TRACK,
};
