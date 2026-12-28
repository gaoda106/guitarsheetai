// ABC notation (.abc) -> Score.
// Supports the common subset: single-voice melodies, bars/repeats, lengths,
// accidentals, tuplets, chord symbols in quotes and w: lyrics (two verses).

import type { ChordMark, Measure, Note, Score } from "@/lib/score";
import {
  buildScore,
  keyFromFifths,
  LETTER_PC,
  noteFromMidi,
  parseKeyToken,
  restNote,
  snapBeats,
  stripExtension,
  type ParsedKey,
} from "./common";

function fifthsOfKey(key: ParsedKey): number {
  const pc = key.tonicPc;
  switch (pc) {
    case 0:
      return 0;
    case 7:
      return 1;
    case 2:
      return 2;
    case 9:
      return 3;
    case 4:
      return 4;
    case 11:
      return 5;
    case 6:
      return key.flat ? -6 : 6;
    case 1:
      return key.flat ? -5 : 7;
    case 5:
      return -1;
    case 10:
      return -2;
    case 3:
      return -3;
    case 8:
      return -4;
    default:
      return 0;
  }
}

function keyAccidentals(key: ParsedKey): Record<string, number> {
  const fifths = fifthsOfKey(key);
  const map: Record<string, number> = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
  const order = fifths < 0 ? ["B", "E", "A", "D", "G", "C", "F"] : ["F", "C", "G", "D", "A", "E", "B"];
  for (let i = 0; i < Math.min(7, Math.abs(fifths)); i++) {
    map[order[i]!] = fifths < 0 ? -1 : 1;
  }
  return map;
}

function tokenizeAbcLyric(line: string): (string | null)[] {
  const out: (string | null)[] = [];
  for (const rawTok of line.trim().split(/\s+/)) {
    if (!rawTok) continue;
    if (/^\|[\]:|]*$/.test(rawTok)) continue;
    if (rawTok === "*" || rawTok === "_") {
      out.push(null);
      continue;
    }
    for (const part of rawTok.split("-")) {
      const cleaned = part.replace(/^[|]+|[|]+$/g, "");
      if (!cleaned) continue;
      if (cleaned === "*" || cleaned === "_") {
        out.push(null);
        continue;
      }
      out.push(cleaned);
    }
  }
  return out;
}

const TUPLET_FACTOR: Record<number, number> = {
  2: 1.5,
  3: 2 / 3,
  4: 0.75,
  5: 0.6,
  6: 0.5,
  7: 4 / 7,
  8: 0.5,
  9: 0.5,
};

export function parseAbc(text: string, fileName: string, id: string): Score {
  const lines = text.split(/\r?\n/);

  let title = "";
  let composer = "";
  let key: ParsedKey = parseKeyToken("C");
  let keyAcc = keyAccidentals(key);
  let meter: [number, number] = [4, 4];
  let unitBeats = 0.5; // L:1/8 default => eighth note = 0.5 quarter beats
  let bpm = 96;

  const measures: Measure[] = [];
  const chords: ChordMark[] = [];
  const flatNotes: Note[] = [];
  let curNotes: Note[] = [];
  let curBeat = 0;
  let measureAcc = new Map<string, number>();
  let tupletRemaining = 0;
  let tupletFactor = 1;

  let lastLyricNotePos = 0;

  const finishMeasure = () => {
    if (curNotes.length > 0) {
      measures.push({ notes: curNotes });
      curNotes = [];
    }
    curBeat = 0;
    measureAcc = new Map();
  };

  const applyLyric = (line: string) => {
    const syllables = tokenizeAbcLyric(line);
    if (syllables.length === 0) return;
    const newNotes = flatNotes.length - lastLyricNotePos;
    if (newNotes > 0) {
      const start = lastLyricNotePos;
      let si = 0;
      for (let ni = start; ni < flatNotes.length && si < syllables.length; ni++) {
        const syl = syllables[si++];
        if (syl === null || syl === undefined) continue;
        const n = flatNotes[ni]!;
        if (!n.lyric) n.lyric = syl;
        else if (!n.lyric2) n.lyric2 = syl;
      }
      lastLyricNotePos = flatNotes.length;
    } else {
      // Another verse line for the same music line(s).
      let si = 0;
      let ni = 0;
      while (ni < flatNotes.length && si < syllables.length) {
        const syl = syllables[si++];
        const n = flatNotes[ni++]!;
        if (syl === null || syl === undefined) continue;
        if (!n.lyric) n.lyric = syl;
        else if (!n.lyric2) n.lyric2 = syl;
      }
    }
  };

  const applyField = (letter: string, value: string) => {
    const v = value.trim();
    switch (letter) {
      case "T":
        if (!title) title = v;
        break;
      case "C":
        if (!composer) composer = v;
        break;
      case "M": {
        if (v === "C") meter = [4, 4];
        else if (v === "C|") meter = [2, 2];
        else {
          const m = /^(\d+)\s*\/\s*(\d+)/.exec(v);
          if (m) meter = [Number(m[1]), Number(m[2])];
        }
        break;
      }
      case "L": {
        const m = /^(\d+)\s*\/\s*(\d+)/.exec(v);
        if (m) {
          const beats = (4 * Number(m[1])) / Number(m[2]);
          if (beats > 0) unitBeats = beats;
        }
        break;
      }
      case "Q": {
        const eq = /=(\d+)/.exec(v);
        if (eq) bpm = Number(eq[1]);
        else {
          const nums = v.match(/\d+/g);
          if (nums && nums.length > 0) bpm = Number(nums[nums.length - 1]);
        }
        break;
      }
      case "K": {
        const token = v.split(/\s+/)[0] ?? "C";
        key = parseKeyToken(token);
        keyAcc = keyAccidentals(key);
        measureAcc = new Map();
        break;
      }
      case "w":
        applyLyric(v);
        break;
      default:
        break;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/\r$/, "");
    if (!line.trim()) continue;
    if (line.trimStart().startsWith("%")) continue;
    const field = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (field) {
      applyField(field[1]!, field[2] ?? "");
      continue;
    }

    // Music line: parse char by char.
    const s = line;
    let i = 0;
    while (i < s.length) {
      const c = s[i]!;
      if (c === " " || c === "\t") {
        i++;
        continue;
      }
      if (c === "%") break;
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === '"') {
        const j = s.indexOf('"', i + 1);
        if (j < 0) break;
        const name = s.slice(i + 1, j).trim();
        if (name && !/^(fine|D\.C\.|D\.S\.|etc\.?|Intro|Outro)$/i.test(name)) {
          chords.push({ name, measure: measures.length, beat: Math.min(curBeat, meter[0]) });
        }
        i = j + 1;
        continue;
      }
      if (c === "!" || c === "+") {
        const j = s.indexOf(c, i + 1);
        i = j < 0 ? s.length : j + 1;
        continue;
      }
      if (c === "{") {
        const j = s.indexOf("}", i + 1);
        i = j < 0 ? s.length : j + 1;
        continue;
      }
      if (c === "[") {
        const rest = s.slice(i);
        const inline = /^\[([A-Za-z]):([^\]]*)\]/.exec(rest);
        if (inline) {
          applyField(inline[1]!, inline[2]!);
          i += inline[0].length;
          continue;
        }
        if (/^\[[12](?:[,\s]|$|\]|[A-Ga-g])/.test(rest)) {
          // Ending marker like [1 or [1,2
          i++;
          while (i < s.length && /[0-9,]/.test(s[i]!)) i++;
          continue;
        }
        const j = s.indexOf("]", i + 1);
        if (j < 0) {
          i++;
          continue;
        }
        const inner = s.slice(i + 1, j);
        // Chord [CEG]: keep the highest pitch as the melody note.
        let bestMidi = -1;
        let lastBeats = unitBeats;
        for (const tok of inner.split(/\s+/)) {
          if (!tok) continue;
          const cm = /^([\^_=]*)([A-Ga-g])([',]*)(\d*\/?\d*)?$/.exec(tok);
          if (!cm) continue;
          const accStr = cm[1] ?? "";
          let alter = keyAcc[cm[2]!.toUpperCase()] ?? 0;
          let delta = 0;
          let sawAcc = false;
          for (const a of accStr) {
            if (a === "^") delta += 1;
            if (a === "_") delta -= 1;
            if (a === "=") delta = -99;
            sawAcc = true;
          }
          if (sawAcc) alter = delta === -99 ? 0 : delta;
          const marks = cm[3] ?? "";
          let oct = cm[2]! >= "a" ? 5 : 4;
          for (const mk of marks) oct += mk === "'" ? 1 : -1;
          const midi = (oct + 1) * 12 + LETTER_PC[cm[2]!.toUpperCase()]! + alter;
          if (midi > bestMidi) bestMidi = midi;
          const durStr = cm[4] ?? "";
          if (durStr) {
            const dm = /^(\d*)(\/?\d*)$/.exec(durStr);
            if (dm) {
              const numPart = dm[1] ? Number(dm[1]) : 1;
              const slashes = (dm[2]?.match(/\//g) ?? []).length;
              const denDigits = (dm[2] ?? "").replace(/\//g, "");
              const den = denDigits ? Number(denDigits) : 2 ** slashes;
              lastBeats = unitBeats * (numPart / (den || 1));
            }
          }
        }
        if (bestMidi >= 0) {
          const beats = snapBeats(lastBeats);
          const note = noteFromMidi(bestMidi, beats, key.tonicPc, key.flat);
          curNotes.push(note);
          flatNotes.push(note);
          curBeat += beats;
        }
        i = j + 1;
        continue;
      }
      if (c === "|" || c === ":" || c === "]") {
        if (c === "]" && !(i > 0 && /[|:]/.test(s[i - 1]!))) {
          i++;
          continue;
        }
        while (i < s.length && /[|:\]\[ ]/.test(s[i]!)) {
          if (s[i] === " ") break;
          i++;
        }
        finishMeasure();
        continue;
      }
      if (c === "(") {
        const m = /^\((\d+)(?::\d+:\d+)?/.exec(s.slice(i));
        if (m) {
          const p = Number(m[1]);
          tupletRemaining = p;
          tupletFactor = TUPLET_FACTOR[p] ?? 2 / 3;
          i += m[0].length;
          continue;
        }
        i++;
        continue;
      }
      if (c === ")" || c === "?" || c === "!") {
        i++;
        continue;
      }
      if (/[.~HLMOPSTuv]/.test(c)) {
        i++;
        continue;
      }

      if (/[\^_=]/.test(c) || /[A-Ga-gzx]/.test(c)) {
        let accDelta: number | null = null;
        while (i < s.length && /[\^_=]/.test(s[i]!)) {
          const a = s[i]!;
          if (a === "=") accDelta = 0;
          else accDelta = (accDelta ?? 0) + (a === "^" ? 1 : -1);
          i++;
        }
        const ch = s[i];
        if (!ch) break;
        if (!/[A-Ga-gzx]/.test(ch)) continue;
        i++;

        let octShift = 0;
        if (ch !== "z" && ch !== "x") {
          while (i < s.length && (s[i] === "'" || s[i] === ",")) {
            octShift += s[i] === "'" ? 1 : -1;
            i++;
          }
        }

        let mult = 1;
        if (i < s.length && /[\d/]/.test(s[i]!)) {
          const dm = /^(\d*)(\/*\d*)/.exec(s.slice(i));
          if (dm && dm[0]) {
            const numPart = dm[1] ? Number(dm[1]) : 1;
            const frac = dm[2] ?? "";
            let den = 1;
            if (frac) {
              const slashes = (frac.match(/\//g) ?? []).length;
              const denDigits = frac.replace(/\//g, "");
              if (denDigits) den = Number(denDigits);
              else den = 2 ** slashes;
            }
            mult = numPart / (den || 1);
            i += dm[0].length;
          }
        }

        let beats = unitBeats * mult;
        if (tupletRemaining > 0) {
          beats *= tupletFactor;
          tupletRemaining -= 1;
        }
        beats = snapBeats(beats);

        if (ch === "z" || ch === "x") {
          curNotes.push(restNote(beats));
          curBeat += beats;
          continue;
        }

        const isLower = ch >= "a" && ch <= "g";
        const letter = ch.toUpperCase();
        const baseOct = (isLower ? 5 : 4) + octShift;
        let alter: number;
        if (accDelta !== null) {
          alter = accDelta;
          measureAcc.set(letter, alter);
        } else if (measureAcc.has(letter)) {
          alter = measureAcc.get(letter)!;
        } else {
          alter = keyAcc[letter] ?? 0;
        }
        const midi = (baseOct + 1) * 12 + LETTER_PC[letter]! + alter;
        const note = noteFromMidi(midi, beats, key.tonicPc, key.flat);
        curNotes.push(note);
        flatNotes.push(note);
        curBeat += beats;
        continue;
      }

      i++;
    }
  }

  finishMeasure();

  if (measures.length === 0) throw new Error("ABC 文件里没有读到音符");

  return buildScore({
    id,
    title: title || stripExtension(fileName),
    artist: composer || undefined,
    key,
    bpm,
    timeSignature: meter,
    measures,
    chords,
  });
}