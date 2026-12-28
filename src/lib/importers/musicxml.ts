// MusicXML (.xml / .musicxml / .mxl) -> Score.
// Reads the first/main part: melody pitches, lyrics (verses 1 & 2), chords and tempo.

import { tabPositions } from "@/lib/fingering";
import type { ChordMark, Note, Score, TabPosition } from "@/lib/score";
import {
  buildScore,
  keyFromFifths,
  LETTER_PC,
  noteFromMidi,
  restNote,
  stripExtension,
  type ParsedKey,
} from "./common";

const KIND_SUFFIX: Record<string, string> = {
  major: "",
  minor: "m",
  dominant: "7",
  "major-seventh": "maj7",
  "minor-seventh": "m7",
  diminished: "dim",
  augmented: "aug",
  "suspended-fourth": "sus4",
  "suspended-second": "sus2",
  "major-sixth": "6",
  "minor-sixth": "m6",
  "dominant-ninth": "9",
  "major-ninth": "maj9",
  "minor-ninth": "m9",
  "dominant-11th": "11",
  "dominant-13th": "13",
  "major-minor": "mMaj7",
  "half-diminished": "m7b5",
};

function childEl(el: Element, name: string): Element | null {
  for (const c of Array.from(el.children)) {
    if (c.localName === name) return c;
  }
  return null;
}

function textOf(el: Element | null): string {
  return (el?.textContent ?? "").trim();
}

function deepText(root: Element, tag: string): string {
  const list = root.getElementsByTagName(tag);
  return list.length > 0 ? textOf(list[0] ?? null) : "";
}

function chooseMainPart(root: Element): Element | null {
  let best: Element | null = null;
  let bestNotes = -1;
  for (const el of Array.from(root.children)) {
    if (el.localName !== "part") continue;
    const count = el.getElementsByTagName("note").length;
    if (count > bestNotes) {
      bestNotes = count;
      best = el;
    }
  }
  return best;
}

function readPitch(noteEl: Element): number | null {
  const pitch = childEl(noteEl, "pitch");
  if (!pitch) return null;
  const step = textOf(childEl(pitch, "step")).toUpperCase();
  const base = LETTER_PC[step];
  if (base === undefined) return null;
  const alter = Number(textOf(childEl(pitch, "alter")) || "0") || 0;
  const octave = Number(textOf(childEl(pitch, "octave")) || "4");
  return (octave + 1) * 12 + base + alter;
}

/** notations/technical 里的 <string> 与 <fret>：TAB 谱自带的弦位 */
function readTab(noteEl: Element): TabPosition | null {
  for (const technical of Array.from(noteEl.getElementsByTagName("technical"))) {
    const stringText = textOf(childEl(technical, "string"));
    const fretText = textOf(childEl(technical, "fret"));
    if (stringText === "" || fretText === "") continue;
    const string = Number(stringText);
    const fret = Number(fretText);
    if (!Number.isInteger(string) || string < 1 || string > 6) continue;
    if (!Number.isInteger(fret) || fret < 0 || fret > 24) continue;
    return { string: string as TabPosition["string"], fret };
  }
  return null;
}

function readLyrics(noteEl: Element): { lyric?: string; lyric2?: string } {
  let lyric: string | undefined;
  let lyric2: string | undefined;
  for (const l of Array.from(noteEl.children)) {
    if (l.localName !== "lyric") continue;
    if (l.getAttribute("print-object") === "no") continue;
    let text = "";
    for (const c of Array.from(l.children)) {
      if (c.localName === "text") text += c.textContent ?? "";
      else if (c.localName === "elision") text += " ";
    }
    text = text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const num = l.getAttribute("number");
    if (num === "2") {
      if (!lyric2) lyric2 = text;
    } else if (!lyric) {
      lyric = text;
    }
  }
  const out: { lyric?: string; lyric2?: string } = {};
  if (lyric) out.lyric = lyric;
  if (lyric2) out.lyric2 = lyric2;
  return out;
}

function readHarmony(el: Element): string | null {
  const root = childEl(el, "root");
  if (!root) return null;
  const step = textOf(childEl(root, "root-step")).toUpperCase();
  if (!step) return null;
  const alter = Number(textOf(childEl(root, "root-alter")) || "0") || 0;
  const acc = alter > 0 ? "#".repeat(alter) : alter < 0 ? "b".repeat(-alter) : "";
  const kindEl = childEl(el, "kind");
  const kindText = textOf(kindEl);
  const kindAttr = kindEl?.getAttribute("text") ?? "";
  const suffix = KIND_SUFFIX[kindText] ?? kindAttr;
  return `${step}${acc}${suffix}`;
}

export function parseMusicXml(text: string, fileName: string, id: string): Score {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) {
    throw new Error("XML 解析失败，请确认文件是有效的 MusicXML");
  }
  const root = doc.documentElement;
  if (!root || root.localName !== "score-partwise") {
    throw new Error("不是有效的 MusicXML（缺少 score-partwise）");
  }

  const title = deepText(root, "work-title") || deepText(root, "movement-title") || deepText(root, "credit-words");
  let artist = "";
  for (const creator of Array.from(root.getElementsByTagName("creator"))) {
    if ((creator.getAttribute("type") ?? "") === "composer") {
      artist = textOf(creator);
      break;
    }
  }

  const part = chooseMainPart(root);
  if (!part) throw new Error("MusicXML 里没有找到声部");

  let divisions = 1;
  let key: ParsedKey = keyFromFifths(0, false);
  let timeSignature: [number, number] = [4, 4];
  let bpm = 96;

  const measures: { notes: Note[] }[] = [];
  const chords: ChordMark[] = [];
  let mainVoice: string | null = null;

  for (const measureEl of Array.from(part.children)) {
    if (measureEl.localName !== "measure") continue;
    const notesOut: Note[] = [];
    const pendingChords: { beat: number; name: string }[] = [];
    let cur = 0; // in divisions, relative to measure start
    let lastIndex = -1;
    let lastMidiAtOnset: number | null = null;

    for (const el of Array.from(measureEl.children)) {
      const tag = el.localName;

      if (tag === "attributes") {
        const divText = textOf(childEl(el, "divisions"));
        if (divText) {
          const v = Number(divText);
          if (v > 0) divisions = v;
        }
        const keyEl = childEl(el, "key");
        if (keyEl) {
          const fifthsText = textOf(childEl(keyEl, "fifths"));
          if (fifthsText !== "") {
            const fifths = Number(fifthsText) || 0;
            const minor = textOf(childEl(keyEl, "mode")).toLowerCase() === "minor";
            key = keyFromFifths(fifths, minor);
          }
        }
        const timeEl = childEl(el, "time");
        if (timeEl) {
          const beats = Number(textOf(childEl(timeEl, "beats")));
          const beatType = Number(textOf(childEl(timeEl, "beat-type")));
          if (beats > 0 && beatType > 0) timeSignature = [beats, beatType];
        }
      } else if (tag === "direction") {
        const sound = childEl(el, "sound");
        const tempo = Number(sound?.getAttribute("tempo") ?? "");
        if (Number.isFinite(tempo) && tempo > 0) bpm = tempo;
        const perMinute = textOf(childEl(el, "per-minute"));
        if (perMinute) {
          const v = Number(perMinute);
          if (Number.isFinite(v) && v > 0) bpm = v;
        }
      } else if (tag === "sound") {
        const tempo = Number(el.getAttribute("tempo") ?? "");
        if (Number.isFinite(tempo) && tempo > 0) bpm = tempo;
      } else if (tag === "harmony") {
        const name = readHarmony(el);
        if (name) pendingChords.push({ beat: cur / divisions, name });
      } else if (tag === "backup") {
        cur = Math.max(0, cur - (Number(textOf(childEl(el, "duration"))) || 0));
        lastIndex = -1;
        lastMidiAtOnset = null;
      } else if (tag === "forward") {
        cur += Number(textOf(childEl(el, "duration"))) || 0;
        lastIndex = -1;
        lastMidiAtOnset = null;
      } else if (tag === "note") {
        if (childEl(el, "grace")) continue;
        const voice = textOf(childEl(el, "voice"));
        if (mainVoice === null) mainVoice = voice;
        if (voice && voice !== mainVoice) continue;

        const isChord = !!childEl(el, "chord");
        const isRest = !!childEl(el, "rest");
        const durDiv = Math.max(0, Number(textOf(childEl(el, "duration"))) || 0);
        const beats = durDiv / divisions;

        if (isChord) {
          if (isRest) continue;
          const midi = readPitch(el);
          const prev = lastIndex >= 0 ? notesOut[lastIndex] : undefined;
          const chordTab = readTab(el);
          if (chordTab && prev && prev.tab) {
            const have = tabPositions(prev);
            if (!have.some((t) => t.string === chordTab.string)) prev.tab = [...have, chordTab];
          }
          if (midi !== null && prev && lastMidiAtOnset !== null && midi > lastMidiAtOnset) {
            const sp = noteFromMidi(midi, prev.beats, key.tonicPc, key.flat);
            prev.degree = sp.degree;
            if (sp.octave !== undefined) prev.octave = sp.octave;
            if (sp.accidental) prev.accidental = sp.accidental;
            else delete prev.accidental;
            lastMidiAtOnset = midi;
          }
          continue;
        }

        if (isRest) {
          if (beats > 0) notesOut.push(restNote(beats));
          cur += durDiv;
          lastIndex = -1;
          lastMidiAtOnset = null;
          continue;
        }

        const midi = readPitch(el);
        if (midi === null || beats <= 0) {
          cur += durDiv;
          continue;
        }
        const lyric = readLyrics(el);
        const note = noteFromMidi(midi, beats, key.tonicPc, key.flat, lyric.lyric);
        if (lyric.lyric2) note.lyric2 = lyric.lyric2;
        const tieStart = Array.from(el.children).some(
          (c) => c.localName === "tie" && c.getAttribute("type") === "start",
        );
        if (tieStart) note.tie = true;
        const tab = readTab(el);
        if (tab) note.tab = tab;
        notesOut.push(note);
        lastIndex = notesOut.length - 1;
        lastMidiAtOnset = midi;
        cur += durDiv;
      }
    }

    if (notesOut.length > 0) {
      const mi = measures.length;
      measures.push({ notes: notesOut });
      const maxBeat = timeSignature[0];
      for (const c of pendingChords) {
        chords.push({ name: c.name, measure: mi, beat: Math.max(0, Math.min(c.beat, maxBeat)) });
      }
    }
  }

  return buildScore({
    id,
    title: title || stripExtension(fileName),
    artist: artist || undefined,
    key,
    bpm,
    timeSignature,
    measures,
    chords,
  });
}