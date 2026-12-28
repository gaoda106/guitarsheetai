// JP-Word .jpwabc -> Score.
// A pragmatic reader for the common subset: Title fields, a single .Voice
// melody (digits, octave marks, durations, barlines, ties) and .Words lyrics.

import type { Measure, Note, Score } from "@/lib/score";
import { buildScore, parseKeyToken, snapBeats, stripExtension, type ParsedKey } from "./common";

const PUNCTUATION = /[，。、！？；：""''《》〈〉…—,.!?;:"'()\[\]]/;

function tokenizeJpwLyric(text: string): (string | null)[] {
  const out: (string | null)[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    if (/\s/.test(c) || c === "-" || c === "(" || c === ")" || c === "|") {
      i++;
      continue;
    }
    if (c === "/") {
      out.push(null);
      i++;
      continue;
    }
    if (c === "{") {
      const j = text.indexOf("}", i + 1);
      const content = (j < 0 ? text.slice(i + 1) : text.slice(i + 1, j)).replace(/\[[^\]]*\]$/, "");
      if (content) out.push(content);
      i = j < 0 ? text.length : j + 1;
      continue;
    }
    if (PUNCTUATION.test(c)) {
      const prev = out.length > 0 ? out[out.length - 1] : null;
      if (typeof prev === "string") out[out.length - 1] = prev + c;
      i++;
      continue;
    }
    out.push(c);
    i++;
  }
  return out;
}

function applyLyrics(notes: Note[], syllables: (string | null)[], verse: 1 | 2) {
  let ni = 0;
  for (const syl of syllables) {
    if (ni >= notes.length) break;
    const note = notes[ni]!;
    if (syl === null) {
      ni++;
      continue;
    }
    if (verse === 1) {
      if (!note.lyric) note.lyric = syl;
      else if (!note.lyric2) note.lyric2 = syl;
    } else {
      note.lyric2 = syl;
    }
    ni++;
  }
}

export function parseJpwabc(text: string, fileName: string, id: string): Score {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  let section = "";
  const titleLines: string[] = [];
  const voiceLines: string[] = [];
  const wordsLines: string[] = [];

  for (const raw of lines) {
    const t = raw.trim();
    if (!t) continue;
    const sm = /^\.([A-Za-z]+)\s*(.*)$/.exec(t);
    if (sm) {
      section = (sm[1] ?? "").toLowerCase();
      const rest = (sm[2] ?? "").trim();
      if (rest) {
        if (section === "title") titleLines.push(rest);
        else if (section === "voice") voiceLines.push(rest);
        else if (section === "words") wordsLines.push(rest);
      }
      continue;
    }
    if (section === "title") titleLines.push(t);
    else if (section === "voice") voiceLines.push(t);
    else if (section === "words") wordsLines.push(t);
  }

  let title = "";
  let artist = "";
  let key: ParsedKey = parseKeyToken("C");
  let meter: [number, number] = [4, 4];
  let bpm = 96;

  for (const line of titleLines) {
    const m = /^(\w+)\s*=\s*\{(.*)\}\s*$/.exec(line);
    if (!m) continue;
    const field = (m[1] ?? "").toLowerCase();
    const value = (m[2] ?? "").trim();
    if (field === "title") {
      title = value;
    } else if (field === "keyandmeters") {
      const km = /1\s*=\s*([^,，\s]+)/.exec(value);
      if (km) key = parseKeyToken(km[1] ?? "C");
      const mm = /(\d+)\s*\/\s*(\d+)/.exec(value);
      if (mm) meter = [Number(mm[1]), Number(mm[2])];
    } else if (field === "wordsbyandmusicby") {
      artist = value
        .split(/\n|;|；/)
        .map((s) => s.trim())
        .filter(Boolean)
        .join(" / ");
    } else if (field === "expression") {
      const bm = /[=＝]\s*(\d+)/.exec(value);
      if (bm) bpm = Number(bm[1]);
    }
  }

  const measures: Measure[] = [];
  const flatNotes: Note[] = [];
  let curNotes: Note[] = [];
  let lastNote: Note | null = null;
  let tupletRemaining = 0;
  const tupletFactor = 2 / 3;

  const finishMeasure = () => {
    if (curNotes.length > 0) {
      measures.push({ notes: curNotes });
      curNotes = [];
    }
    lastNote = null;
  };

  for (const line of voiceLines) {
    const rawTokens = line.split(/\s+/);
    for (let token of rawTokens) {
      if (!token) continue;
      if (token.startsWith("//")) break;
      token = token.replace(/\{C:[^}]*\}/g, "");
      if (!token) continue;
      if (token === "$" || token.startsWith("$")) continue;
      if (token === ")" || token === "}") continue;
      if (token.startsWith("[")) continue; // house / ending / chord markers

      let rest = token;
      while (rest.startsWith("(")) rest = rest.slice(1);
      const tup = /^\{\((\d+)\}/.exec(rest);
      if (tup) {
        tupletRemaining = Number(tup[1]);
        rest = rest.slice(tup[0].length);
      }
      if (rest.startsWith("{")) {
        const j = rest.indexOf("}");
        rest = j >= 0 ? rest.slice(j + 1) : "";
      }
      if (!rest) continue;

      let closeParens = 0;
      while (rest.endsWith(")")) {
        closeParens++;
        rest = rest.slice(0, -1);
      }
      if (!rest) continue;

      if (/^(\|\||\|]|\[\|]|:\|:|:\||\|:|::|\|)$/.test(rest)) {
        finishMeasure();
        continue;
      }

      const pm = /^([#b]{0,2})([0-7])([,'gd]*)([_.\-.]*)$/.exec(rest);
      if (!pm) continue; // time signature "3/4", strings, other markers

      const accCode = pm[1] ?? "";
      const digit = Number(pm[2]);
      const marks = pm[3] ?? "";
      const suffix = pm[4] ?? "";

      let octave = 0;
      for (const mk of marks) {
        if (mk === "'") octave += 1;
        else if (mk === ",") octave -= 1;
      }

      let beats = 1;
      const underlines = suffix.split("_").length - 1;
      if (underlines > 0) beats = 1 / 2 ** underlines;
      const dashes = suffix.split("-").length - 1;
      if (dashes > 0) beats += dashes;
      const dots = suffix.split(".").length - 1;
      for (let d = 0; d < dots; d++) beats *= 1.5;
      if (tupletRemaining > 0) {
        beats *= tupletFactor;
        tupletRemaining -= 1;
      }
      beats = snapBeats(beats);

      if (digit === 0) {
        curNotes.push({ rest: true, degree: 1, beats });
        lastNote = null;
        continue;
      }

      const note: Note = { degree: digit as Note["degree"], beats };
      if (octave !== 0) note.octave = octave;
      if (accCode === "#") note.accidental = "#";
      else if (accCode === "b") note.accidental = "b";

      if (closeParens > 0 && lastNote && lastNote.degree === note.degree && (lastNote.octave ?? 0) === octave) {
        lastNote.tie = true;
      }

      curNotes.push(note);
      flatNotes.push(note);
      lastNote = note;
    }
  }

  finishMeasure();

  if (measures.length === 0) throw new Error("没有从 .jpwabc 的 .Voice 段读到音符");

  for (const line of wordsLines) {
    const wm =
      /^W(\d+)(?:-\d+)?(?:\([^)]*\))?(?:@\d+,\d+)?(?:\([^)]*\))?\s*:\s*(.*)$/.exec(line.trim());
    if (!wm) continue;
    const verse = Number(wm[1]);
    const syllables = tokenizeJpwLyric(wm[2] ?? "");
    if (verse === 1) applyLyrics(flatNotes, syllables, 1);
    else if (verse === 2) applyLyrics(flatNotes, syllables, 2);
  }

  return buildScore({
    id,
    title: title || stripExtension(fileName),
    artist: artist || undefined,
    key,
    bpm,
    timeSignature: meter,
    measures,
  });
}