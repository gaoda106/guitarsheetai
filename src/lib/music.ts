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

export interface ParsedPitch {
  letter: Letter;
  accidental: "#" | "b" | "";
  octave: number;
}

export function parsePitch(pitch: string): ParsedPitch {
  const match = /^([A-G])([#b]?)(-?\d+)$/.exec(pitch);
  const letter = match?.[1] as Letter | undefined;
  const octave = match?.[3];
  if (!letter || octave === undefined) throw new Error(`Invalid pitch: ${pitch}`);
  return { letter, accidental: (match?.[2] ?? "") as "#" | "b" | "", octave: Number(octave) };
}

/** Diatonic steps above the bottom line of the treble staff (E4 = 0, C4 = -2). */
export function staffStep(pitch: string): number {
  const { letter, octave } = parsePitch(pitch);
  return (octave - 4) * 7 + LETTERS.indexOf(letter) - 2;
}

export function frequency(pitch: string): number {
  const { letter, accidental, octave } = parsePitch(pitch);
  const semitone = accidental === "#" ? 1 : accidental === "b" ? -1 : 0;
  const midi = 12 * (octave + 1) + SEMITONES[letter] + semitone;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function noteLabel(pitch: string, mode: LabelMode): string {
  if (mode === "off") return "";
  const { letter, accidental } = parsePitch(pitch);
  return mode === "solfege" ? `${SOLFEGE[letter]}${accidental}` : pitch;
}

/** What the voice says for a note: the solfège syllable, or the bare letter. */
export function spokenName(pitch: string, mode: LabelMode): string {
  const { letter, accidental } = parsePitch(pitch);
  if (mode === "solfege") return SOLFEGE[letter];
  return `${letter}${accidental === "#" ? " sharp" : accidental === "b" ? " flat" : ""}`;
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
    title: "小星星",
    credit: "传统旋律 · 英文原词 Jane Taylor",
    beatsPerMeasure: 4,
    bpm: 96,
    measures: [
      bar("C4/1/一 C4/1/闪 G4/1/一 G4/1/闪"),
      bar("A4/1/亮 A4/1/晶 G4/2/晶"),
      bar("F4/1/满 F4/1/天 E4/1/都 E4/1/是"),
      bar("D4/1/小 D4/1/星 C4/2/星"),
      bar("G4/1/挂 G4/1/在 F4/1/天 F4/1/空"),
      bar("E4/1/放 E4/1/光 D4/2/明"),
      bar("G4/1/好 G4/1/像 F4/1/许 G4/1/多"),
      bar("E4/1/小 E4/1/眼 D4/2/睛"),
      bar("C4/1/一 C4/1/闪 G4/1/一 G4/1/闪"),
      bar("A4/1/亮 A4/1/晶 G4/2/晶"),
      bar("F4/1/满 F4/1/天 E4/1/都 E4/1/是"),
      bar("D4/1/小 D4/1/星 C4/2/星"),
    ],
  },
  {
    id: "mary",
    title: "玛丽有只小羊羔",
    credit: "传统旋律 · 英文原词 Sarah Josepha Hale",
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
