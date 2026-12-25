// Music model and helpers for the sample-song demo. Pure functions only.

export type Letter = "C" | "D" | "E" | "F" | "G" | "A" | "B";
export type LabelMode = "letter" | "solfege" | "off";

export interface Note {
  /** Scientific pitch such as "C4". */
  pitch: string;
  /** Length in quarter-note beats. */
  beats: number;
  lyric: string;
}

export interface Song {
  id: string;
  title: string;
  credit: string;
  beatsPerMeasure: number;
  bpm: number;
  measures: Note[][];
}

export interface FlatNote extends Note {
  index: number;
  measure: number;
  /** Beat offset inside its measure. */
  beatStart: number;
}

const LETTERS: Letter[] = ["C", "D", "E", "F", "G", "A", "B"];
const SEMITONES: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SOLFEGE: Record<Letter, string> = {
  C: "Do",
  D: "Re",
  E: "Mi",
  F: "Fa",
  G: "Sol",
  A: "La",
  B: "Ti",
};

export function parsePitch(pitch: string): { letter: Letter; octave: number } {
  const match = /^([A-G])(\d)$/.exec(pitch);
  const letter = match?.[1] as Letter | undefined;
  const octave = match?.[2];
  if (!letter || octave === undefined) throw new Error(`Invalid pitch: ${pitch}`);
  return { letter, octave: Number(octave) };
}

/** Diatonic steps above the bottom line of the treble staff (E4 = 0, C4 = -2). */
export function staffStep(pitch: string): number {
  const { letter, octave } = parsePitch(pitch);
  return (octave - 4) * 7 + LETTERS.indexOf(letter) - 2;
}

export function frequency(pitch: string): number {
  const { letter, octave } = parsePitch(pitch);
  const midi = 12 * (octave + 1) + SEMITONES[letter];
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function noteLabel(pitch: string, mode: LabelMode): string {
  if (mode === "off") return "";
  const { letter } = parsePitch(pitch);
  return mode === "solfege" ? SOLFEGE[letter] : pitch;
}

/** What the voice says for a note: the solfège syllable, or the bare letter. */
export function spokenName(pitch: string, mode: LabelMode): string {
  const { letter } = parsePitch(pitch);
  return mode === "solfege" ? SOLFEGE[letter] : letter;
}

export function flattenSong(song: Song): FlatNote[] {
  const flat: FlatNote[] = [];
  song.measures.forEach((measure, m) => {
    let beat = 0;
    for (const note of measure) {
      flat.push({ ...note, index: flat.length, measure: m, beatStart: beat });
      beat += note.beats;
    }
  });
  return flat;
}

/** "C4/1/Twin- G4/2/star" -> notes. Lyrics contain no spaces. */
function bar(text: string): Note[] {
  return text.split(" ").map((token) => {
    const [pitch = "", beats = "1", lyric = ""] = token.split("/");
    return { pitch, beats: Number(beats), lyric };
  });
}

export const SONGS: Song[] = [
  {
    id: "twinkle",
    title: "Twinkle, Twinkle, Little Star",
    credit: "Traditional melody · words by Jane Taylor",
    beatsPerMeasure: 4,
    bpm: 96,
    measures: [
      bar("C4/1/Twin- C4/1/kle, G4/1/twin- G4/1/kle,"),
      bar("A4/1/lit- A4/1/tle G4/2/star,"),
      bar("F4/1/How F4/1/I E4/1/won- E4/1/der"),
      bar("D4/1/what D4/1/you C4/2/are."),
      bar("G4/1/Up G4/1/a- F4/1/bove F4/1/the"),
      bar("E4/1/world E4/1/so D4/2/high,"),
      bar("G4/1/Like G4/1/a F4/1/dia- F4/1/mond"),
      bar("E4/1/in E4/1/the D4/2/sky."),
      bar("C4/1/Twin- C4/1/kle, G4/1/twin- G4/1/kle,"),
      bar("A4/1/lit- A4/1/tle G4/2/star,"),
      bar("F4/1/How F4/1/I E4/1/won- E4/1/der"),
      bar("D4/1/what D4/1/you C4/2/are."),
    ],
  },
  {
    id: "mary",
    title: "Mary Had a Little Lamb",
    credit: "Traditional melody · words by Sarah Josepha Hale",
    beatsPerMeasure: 4,
    bpm: 104,
    measures: [
      bar("E4/1/Ma- D4/1/ry C4/1/had D4/1/a"),
      bar("E4/1/lit- E4/1/tle E4/2/lamb,"),
      bar("D4/1/lit- D4/1/tle D4/2/lamb,"),
      bar("E4/1/lit- G4/1/tle G4/2/lamb."),
      bar("E4/1/Ma- D4/1/ry C4/1/had D4/1/a"),
      bar("E4/1/lit- E4/1/tle E4/1/lamb, E4/1/its"),
      bar("D4/1/fleece D4/1/was E4/1/white D4/1/as"),
      bar("C4/4/snow."),
    ],
  },
];
