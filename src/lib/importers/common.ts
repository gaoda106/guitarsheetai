// Shared helpers for the score importers (MusicXML / ABC / MIDI / JPWABC).
// The app's score model is a C-major-based numbered notation (1 = C), so any
// imported melody is mapped onto diatonic degrees of its key's relative major
// ("1=G" songs become "1=" degrees that sound in C, i.e. transposed to C).

import { withAutoTab } from "@/lib/fingering";
import type { ChordMark, Degree, Measure, Note, Score } from "@/lib/score";

export const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const MAJOR_DEGREE: Record<number, Degree> = { 0: 1, 2: 2, 4: 3, 5: 4, 7: 5, 9: 6, 11: 7 };

const SHARP_SPELLING: Record<number, { degree: Degree; accidental: "#" }> = {
  1: { degree: 1, accidental: "#" },
  3: { degree: 2, accidental: "#" },
  6: { degree: 4, accidental: "#" },
  8: { degree: 5, accidental: "#" },
  10: { degree: 6, accidental: "#" },
};

const FLAT_SPELLING: Record<number, { degree: Degree; accidental: "b" }> = {
  1: { degree: 2, accidental: "b" },
  3: { degree: 3, accidental: "b" },
  6: { degree: 5, accidental: "b" },
  8: { degree: 6, accidental: "b" },
  10: { degree: 7, accidental: "b" },
};

const SHARP_KEYS = new Set([0, 7, 2, 9, 4, 11, 6, 1]);
const FLAT_KEYS = new Set([5, 10, 3, 8, 1, 6]);

const KEY_NAMES_SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const KEY_NAMES_FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

export interface Spelling {
  degree: Degree;
  octave: number;
  accidental?: "#" | "b";
}

/** Map a MIDI note number to a numbered-notation degree relative to the major key `tonicPc`. */
export function midiToSpelling(midi: number, tonicPc: number, preferFlats = false): Spelling {
  const rel = midi - (60 + tonicPc);
  const octave = Math.floor(rel / 12);
  const pc = ((rel % 12) + 12) % 12;
  const degree = MAJOR_DEGREE[pc];
  if (degree) return { degree, octave };
  const alt = (preferFlats ? FLAT_SPELLING[pc] : SHARP_SPELLING[pc])!;
  return { degree: alt.degree, octave, accidental: alt.accidental };
}

/** Convert a MIDI note number to a model note (durations already in quarter-note beats). */
export function noteFromMidi(
  midi: number,
  beats: number,
  tonicPc: number,
  preferFlats = false,
  lyric?: string,
): Note {
  const sp = midiToSpelling(midi, tonicPc, preferFlats);
  const snapped = snapBeats(beats);
  const note: Note = { degree: sp.degree, octave: sp.octave, beats: snapped };
  if (sp.accidental) note.accidental = sp.accidental;
  if (lyric) note.lyric = lyric;
  if (isDottedBeats(snapped)) note.dotted = true;
  return note;
}

export function restNote(beats: number): Note {
  return { rest: true, degree: 1, beats: snapBeats(beats) };
}

const SNAP_VALUES = [0.125, 0.25, 1 / 3, 0.375, 0.5, 2 / 3, 0.75, 1, 1.5, 2, 3, 4, 6, 8];

/** Snap a duration to the note values the sheet renderer understands. */
export function snapBeats(beats: number): number {
  const safe = Number.isFinite(beats) && beats > 0 ? beats : 0.25;
  let best = safe;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const v of SNAP_VALUES) {
    const d = Math.abs(v - safe);
    if (d < bestDiff) {
      bestDiff = d;
      best = v;
    }
  }
  if (bestDiff <= 0.09) return Math.round(best * 1000) / 1000;
  return Math.round(safe * 100) / 100;
}

function isDottedBeats(beats: number): boolean {
  return beats === 1.5 || beats === 3 || beats === 0.75;
}

export interface ParsedKey {
  /** Pitch class of the relative major tonic (0 = C). Degrees are numbered from here. */
  tonicPc: number;
  /** Display name, e.g. "G", "Bb", "Am". */
  name: string;
  flat: boolean;
  minor: boolean;
}

export function keyFromFifths(fifths: number, minor = false): ParsedKey {
  const majorPc = (((fifths * 7) % 12) + 12) % 12;
  const flat = fifths < 0;
  const name = (flat ? KEY_NAMES_FLAT[majorPc] : KEY_NAMES_SHARP[majorPc]) + (minor ? "m" : "");
  return { tonicPc: majorPc, name, flat, minor };
}

/** Parse key strings such as "G", "Bb", "F#m", "1=G", "bB", "Am", "D minor". */
export function parseKeyToken(raw: string): ParsedKey {
  let s = raw
    .trim()
    .replace(/^1\s*=\s*/, "")
    .replace(/♯/g, "#")
    .replace(/♭/g, "b")
    .replace(/\s+/g, "");
  s = s.replace(/(major|大调)$/i, "").replace(/(minor|小调)$/i, "");

  let minor = false;
  const minorMatch = /^(.*?)(?:(m|min|minor))$/i.exec(s);
  if (minorMatch && minorMatch[1] && /^([#b]?[A-Ga-g])$/.test(minorMatch[1])) {
    minor = true;
    s = minorMatch[1];
  }

  let m = /^([#b]?)([A-Ga-g])([#b]?)$/.exec(s);
  if (!m) return { tonicPc: 0, name: "C", flat: false, minor };
  // JP-Word writes accidentals in front ("bB", "#F"); ABC/MusicXML write them behind ("Bb", "F#").
  let acc = m[3] || "";
  if (!acc && m[1]) acc = m[1];
  const letter = m[2]!.toUpperCase();
  const alter = acc === "#" ? 1 : acc === "b" ? -1 : 0;
  const pc = (LETTER_PC[letter]! + alter + 12) % 12;
  const flat = acc === "b" || (FLAT_KEYS.has(pc) && !SHARP_KEYS.has(pc));
  const tonicPc = minor ? (pc + 3) % 12 : pc;
  const name = (flat ? KEY_NAMES_FLAT[pc]! : KEY_NAMES_SHARP[pc]!) + (minor ? "m" : "");
  return { tonicPc, name, flat, minor };
}

export function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "");
}

export function decodeText(input: ArrayBuffer): string {
  const bytes = new Uint8Array(input);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  // Heuristic: many zero bytes in odd positions => UTF-16LE without BOM.
  let zeros = 0;
  const sample = Math.min(bytes.length, 200);
  for (let i = 1; i < sample; i += 2) if (bytes[i] === 0) zeros += 1;
  if (sample > 20 && zeros > sample / 4) return new TextDecoder("utf-16le").decode(bytes);
  return new TextDecoder("utf-8").decode(bytes);
}

export interface ScoreSeed {
  id: string;
  title: string;
  artist?: string | undefined;
  key: ParsedKey;
  bpm?: number;
  timeSignature?: [number, number];
  measures: Measure[];
  chords?: ChordMark[];
}

export function buildScore(seed: ScoreSeed): Score {
  const [num, den] = seed.timeSignature ?? [4, 4];
  const clean = seed.measures.filter((m) => m.notes.length > 0);
  if (clean.length === 0) throw new Error("没有读到任何音符");
  const score: Score = {
    id: seed.id,
    title: seed.title || "未命名曲目",
    artist: seed.artist ?? "导入曲目",
    keyOriginal: seed.key.name,
    keyPlay: "C",
    timeSignature: [num, den],
    bpm: Math.min(220, Math.max(40, Math.round(seed.bpm ?? 96))),
    measures: clean,
    chords: (seed.chords ?? []).filter((c) => c.measure >= 0 && c.measure < clean.length),
  };
  // 没有弦位信息的音符（MIDI / ABC / JPWABC，或不带 TAB 的 MusicXML）自动推算吉他指法
  return withAutoTab(score);
}