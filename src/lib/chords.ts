import {
  activeChord,
  keyPitch,
  measureLength,
  midiOf,
  mod,
  type Fret,
  type GuitarEvent,
  type GuitarString,
  type Score,
} from "./score";

export const TUNING = [64, 59, 55, 50, 45, 40]; // 1st/high e through 6th/low E
export type ChordShape = {
  name: string;
  frets: number[];
  fingers?: number[];
  base: number;
  barre?: { fret: number; from: number; to: number };
};
// Low E to high e, x = -1. These are standard playable voicings.
const OPEN: Record<string, number[]> = {
  C: [-1, 3, 2, 0, 1, 0],
  G: [3, 2, 0, 0, 0, 3],
  Am: [-1, 0, 2, 2, 1, 0],
  Em: [0, 2, 2, 0, 0, 0],
  F: [1, 3, 3, 2, 1, 1],
  Dm: [-1, -1, 0, 2, 3, 1],
  Fmaj7: [-1, -1, 3, 2, 1, 0],
  D: [-1, -1, 0, 2, 3, 2],
  A: [-1, 0, 2, 2, 2, 0],
  E: [0, 2, 2, 1, 0, 0],
  B: [-1, 2, 4, 4, 4, 2],
  Bm: [-1, 2, 4, 4, 3, 2],
  Cmaj7: [-1, 3, 2, 0, 0, 0],
  G7: [3, 2, 0, 0, 0, 1],
  C7: [-1, 3, 2, 3, 1, 0],
  A7: [-1, 0, 2, 0, 2, 0],
  D7: [-1, -1, 0, 2, 1, 2],
  E7: [0, 2, 0, 1, 0, 0],
  Am7: [-1, 0, 2, 0, 1, 0],
  Em7: [0, 2, 2, 0, 3, 0],
  Dm7: [-1, -1, 0, 2, 1, 1],
  Asus4: [-1, 0, 2, 2, 3, 0],
  Dsus4: [-1, -1, 0, 2, 3, 3],
};
export function getChord(name: string): ChordShape | undefined {
  const normalized = name
    .replaceAll("♭", "b")
    .replaceAll("♯", "#")
    .replace("min", "m")
    .replace("maj", "maj")
    .trim();
  const exact = OPEN[normalized];
  if (exact)
    return {
      name,
      frets: exact,
      base: 1,
      ...(normalized === "F" ? { barre: { fret: 1, from: 0, to: 5 } } : {}),
    };
  const match = /^([A-G][#b]?)(m|7|m7|maj7|sus4)?$/.exec(normalized);
  if (!match) return undefined; // don't substitute an incorrect inversion/extension
  const root = keyPitch(match[1]!);
  const shift = mod(root - 4);
  const suffix = match[2] ?? "";
  const templates: Record<string, number[]> = {
    "": [0, 2, 2, 1, 0, 0],
    m: [0, 2, 2, 0, 0, 0],
    "7": [0, 2, 0, 1, 0, 0],
    m7: [0, 2, 0, 0, 0, 0],
    maj7: [0, -1, 1, 1, 0, -1],
    sus4: [0, 2, 2, 2, 0, 0],
  };
  const frets = templates[suffix]!.map((f) => (f < 0 ? -1 : f + shift));
  return {
    name,
    frets,
    base: Math.max(1, shift),
    ...(shift && !frets.includes(-1) ? { barre: { fret: shift, from: 0, to: 5 } } : {}),
  };
}
export function fretsOf(shape: ChordShape): Fret[] {
  return shape.frets.flatMap((fret, i) =>
    fret < 0 ? [] : [{ string: (6 - i) as GuitarString, fret }],
  );
}
export function melodyFret(midi: number): Fret | undefined {
  return TUNING.map((open, i) => ({ string: (i + 1) as GuitarString, fret: midi - open }))
    .filter((f) => f.fret >= 0 && f.fret <= 20)
    .sort((a, b) => a.fret - b.fret || a.string - b.string)[0];
}
/** Use original TAB when provided; otherwise build clearly labelled practice accompaniment. */
export function withGuitar(score: Score): Score {
  let generated = false,
    original = false;
  let key = score.keyPlay;
  const measures = score.measures.map((m, mi) => {
    key = m.key ?? key;
    if (m.guitar?.length) {
      original = true;
      return m;
    }
    if (m.notes.some((n) => n.tab || n.stroke)) {
      original = true;
      let beat = 0;
      const guitar: GuitarEvent[] = [];
      for (const n of m.notes) {
        const shape = getChord(activeChord(score, mi, beat)?.name ?? "");
        if (n.tab || n.stroke)
          guitar.push({
            beat,
            beats: n.beats,
            frets: n.tab ? [n.tab] : shape ? fretsOf(shape) : [],
            ...(n.stroke ? { stroke: n.stroke } : {}),
          });
        beat += n.beats;
      }
      return { ...m, guitar };
    }
    generated = true;
    const length = measureLength(score, mi);
    const guitar: GuitarEvent[] = [];
    // Use source chord symbols; if absent, render a playable melody TAB, never invent chord names.
    const chordBeats = score.chords.filter((c) => c.measure === mi).map((c) => c.beat);
    const positions = [
      ...new Set([...Array.from({ length: Math.ceil(length) }, (_, i) => i), ...chordBeats]),
    ]
      .filter((b) => b < length)
      .sort((a, b) => a - b);
    for (const [i, beat] of positions.entries()) {
      const chord = activeChord(score, mi, beat);
      const shape = chord && getChord(chord.name);
      if (shape)
        guitar.push({
          beat,
          beats: (positions[i + 1] ?? length) - beat,
          frets: fretsOf(shape),
          stroke: i % 2 === 0 ? "down" : "up",
        });
    }
    if (!guitar.length) {
      let beat = 0;
      for (const n of m.notes) {
        const midi = midiOf(n, key);
        const fret = midi === null ? undefined : melodyFret(midi);
        if (fret) guitar.push({ beat, beats: n.beats, frets: [fret] });
        beat += n.beats;
      }
    }
    return { ...m, guitar };
  });
  return {
    ...score,
    measures,
    arrangement: generated ? (original ? "mixed" : "generated") : "original",
  };
}
