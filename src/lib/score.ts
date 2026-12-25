export type Degree = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type GuitarString = 1 | 2 | 3 | 4 | 5 | 6;
export type Fret = { string: GuitarString; fret: number };
export type Stroke = "down" | "up";
export interface Note {
  degree: Degree;
  octave?: number;
  accidental?: "#" | "b" | "natural";
  beats: number; // quarter-note units, including dots and extensions
  dots?: number;
  dotted?: boolean;
  tie?: boolean;
  tieStop?: boolean;
  rest?: boolean;
  rhythm?: boolean;
  lyric?: string;
  lyric2?: string;
  tab?: Fret;
  stroke?: Stroke;
  midi?: number;
  uncertain?: boolean;
  underline?: number;
  extensions?: number;
}
export interface GuitarEvent {
  beat: number;
  beats: number;
  frets: Fret[];
  stroke?: Stroke;
}
export interface Measure {
  notes: Note[];
  guitar?: GuitarEvent[];
  timeSignature?: [number, number];
  key?: string;
}
export interface ChordMark {
  name: string;
  measure: number;
  beat: number;
}
export interface Score {
  id: string;
  title: string;
  artist: string;
  keyOriginal: string;
  keyPlay: string;
  capo?: number;
  timeSignature: [number, number];
  bpm: number;
  measures: Measure[];
  chords: ChordMark[];
  warnings?: string[];
  source?: "sample" | "recognized";
  arrangement?: "original" | "generated" | "mixed";
}
export interface PlayableNote extends Note {
  pitch: string | null;
  index: number;
  measure: number;
  beatStart: number;
  absoluteBeat: number;
}
export const SCALE = [0, 2, 4, 5, 7, 9, 11];
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const mod = (n: number, d = 12) => ((n % d) + d) % d;
export function keyPitch(key: string) {
  const m = /^([A-G])([#b♯♭]?)/.exec(key.trim());
  if (!m) return 0;
  return mod(
    (NATURAL[m[1]!] ?? 0) + (["#", "♯"].includes(m[2]!) ? 1 : ["b", "♭"].includes(m[2]!) ? -1 : 0),
  );
}
export function midiName(midi: number) {
  return NAMES[mod(midi)] + String(Math.floor(midi / 12) - 1);
}
export function midiOf(note: Note, key = "C", capo = 0): number | null {
  if (note.rest || note.rhythm) return null;
  return (
    (note.midi ??
      60 +
        keyPitch(key) +
        SCALE[note.degree - 1]! +
        12 * (note.octave ?? 0) +
        (note.accidental === "#" ? 1 : note.accidental === "b" ? -1 : 0)) + capo
  );
}
export function pitchOf(note: Note, key = "C", capo = 0): string | null {
  const midi = midiOf(note, key, capo);
  return midi === null ? null : midiName(midi);
}
export function degreeOf(
  midi: number,
  key: string,
): Pick<Note, "degree" | "octave" | "accidental" | "midi"> {
  const relative = midi - 60 - keyPitch(key);
  const pc = mod(relative);
  const exact = SCALE.indexOf(pc);
  const degree = (exact >= 0 ? exact + 1 : SCALE.filter((v) => v < pc).length) as Degree;
  return {
    degree,
    octave: Math.floor(relative / 12),
    ...(exact < 0 ? { accidental: "#" as const } : {}),
    midi,
  };
}
export function measureLength(score: Score, index: number) {
  const measure = score.measures[index]!;
  const count = measure.notes.reduce((sum, n) => sum + n.beats, 0);
  // Preserve pickups and overfull OMR measures rather than silently shifting notes.
  return Math.max(count, ...(measure.guitar ?? []).map((g) => g.beat + g.beats), 0);
}
export function measureStarts(score: Score) {
  let beat = 0;
  return score.measures.map((_, index) => {
    const start = beat;
    beat += measureLength(score, index);
    return start;
  });
}
export function toPlayableNotes(score: Score): PlayableNote[] {
  const starts = measureStarts(score);
  const out: PlayableNote[] = [];
  let key = score.keyPlay;
  score.measures.forEach((m, mi) => {
    key = m.key ?? key;
    let beat = 0;
    for (const n of m.notes) {
      out.push({
        ...n,
        pitch: pitchOf(n, key, score.capo ?? 0),
        index: out.length,
        measure: mi,
        beatStart: beat,
        absoluteBeat: starts[mi]! + beat,
      });
      beat += n.beats;
    }
  });
  return out;
}
export function activeChord(score: Score, measure: number, beat: number): ChordMark | undefined {
  return [...score.chords]
    .sort((a, b) => b.measure - a.measure || b.beat - a.beat)
    .find((c) => c.measure < measure || (c.measure === measure && c.beat <= beat + 1e-6));
}
export function totalBeats(score: Score) {
  return score.measures.reduce((sum, _, i) => sum + measureLength(score, i), 0);
}
