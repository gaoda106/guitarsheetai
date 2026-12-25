import { withGuitar } from "./chords";
import {
  degreeOf,
  keyPitch,
  type ChordMark,
  type Degree,
  type Fret,
  type GuitarEvent,
  type GuitarString,
  type Measure,
  type Note,
  type Score,
} from "./score";

const MAJOR_KEYS = [
  "Cb",
  "Gb",
  "Db",
  "Ab",
  "Eb",
  "Bb",
  "F",
  "C",
  "G",
  "D",
  "A",
  "E",
  "B",
  "F#",
  "C#",
];
const keyFromFifths = (fifths: number) => MAJOR_KEYS[Math.max(0, Math.min(14, 7 + fifths))] ?? "C";
interface JpNum {
  digit: number;
  bbox: { x: number; w: number };
  dot: number;
  octave: number;
  div: number;
  augment: number;
  lyrics?: string[];
  chord?: string;
  chordUpper?: string;
  chordOffset?: number;
  extraChords?: { tok: string; offset: number }[];
  accidental?: "sharp" | "flat" | "natural";
  tieStart?: boolean;
  tieStop?: boolean;
  doubt?: string[];
  lyricDoubt?: number[];
  tuplet?: { actual: number; normal: number };
  timeChange?: { beats: number; beatType: number };
  keyChange?: { fifths: number };
  repeatForward?: boolean;
  repeatBackward?: boolean;
  jumpMarks?: string[];
}
interface JianpuResult {
  key: string;
  fifths: number;
  minor?: boolean;
  beats: number;
  beatType: number;
  rows: { nums: JpNum[]; barlineXs: number[]; voice?: number }[];
  title?: string;
  credits?: string[];
  tempo?: number;
  tempoBeat?: { num: number; den: number };
}
export type OmrResult =
  { kind: "jianpu"; score: JianpuResult } | { kind: "staff"; xml: string; review?: string };
function baseScore(
  title: string,
  key: string,
  timeSignature: [number, number],
  bpm: number,
): Score {
  return {
    id: "recognized-" + Date.now(),
    title,
    artist: "",
    keyOriginal: key,
    keyPlay: key,
    timeSignature,
    bpm,
    measures: [],
    chords: [],
    source: "recognized",
    warnings: [],
  };
}
function finish(score: Score): Score {
  if (!score.measures.some((m) => m.notes.some((n) => !n.rest && !n.rhythm)))
    throw new Error("没有识别到可播放的旋律。请上传更清晰的乐谱，或切换识别类型后重试。");
  if (!score.chords.length)
    score.warnings!.push(
      "未识别到和弦名称；未猜测原谱和弦。没有原谱 TAB 的小节将显示根据旋律生成的指法。",
    );
  let meter = score.timeSignature;
  const wrong = score.measures.flatMap((m, i) => {
    meter = m.timeSignature ?? meter;
    const sum = m.notes.reduce((a, n) => a + n.beats, 0);
    return Math.abs(sum - (meter[0] * 4) / meter[1]) > 0.01 &&
      i !== 0 &&
      i !== score.measures.length - 1
      ? [i + 1]
      : [];
  });
  if (wrong.length) score.warnings!.push("请核对时值不完整的小节：" + wrong.join("、") + "。");
  return withGuitar(score);
}
export function fromJianpu(rec: JianpuResult, filename: string): Score {
  const key = rec.minor
    ? keyFromFifths(rec.fifths)
    : /^[A-G][#b♯♭]?$/.test(rec.key)
      ? rec.key
      : keyFromFifths(rec.fifths);
  const score = baseScore(
    rec.title?.trim() || filename,
    key,
    [rec.beats || 4, rec.beatType || 4],
    rec.tempo ? rec.tempo * (rec.tempoBeat ? (4 * rec.tempoBeat.num) / rec.tempoBeat.den : 1) : 96,
  );
  score.artist = rec.credits?.join(" · ") ?? "";
  if (!rec.tempo) score.warnings!.push("未识别到速度，试听暂用 96 BPM。");
  let uncertain = 0,
    unsupported = false;
  if (rec.rows.some((r) => (r.voice ?? 0) > 0))
    score.warnings!.push("多声部简谱仅展示第一旋律声部。");
  for (const row of rec.rows.filter((r) => (r.voice ?? 0) === 0)) {
    const bars = [...row.barlineXs].sort((a, b) => a - b);
    let boundary = 0,
      measure: Measure = { notes: [] },
      beat = 0;
    const accidentalCarry = new Map<number, Note["accidental"]>();
    const flush = () => {
      if (measure.notes.length) score.measures.push(measure);
      measure = { notes: [] };
      beat = 0;
      accidentalCarry.clear();
    };
    for (const n of row.nums) {
      const x = n.bbox.x + n.bbox.w / 2;
      while (boundary < bars.length && bars[boundary]! < x) {
        flush();
        boundary++;
      }
      if (![0, 1, 2, 3, 4, 5, 6, 7, 9].includes(n.digit)) continue;
      if (n.timeChange) {
        flush();
        measure.timeSignature = [n.timeChange.beats, n.timeChange.beatType];
      }
      if (n.keyChange) {
        if (measure.notes.length) flush();
        measure.key = keyFromFifths(n.keyChange.fifths);
      }
      const div = Math.max(0, n.div || 0),
        dots = Math.max(0, n.dot || 0),
        extensions = Math.max(0, n.augment || 0);
      const beats =
        (Math.pow(0.5, div) * (2 - Math.pow(0.5, dots)) + extensions) *
        (n.tuplet ? n.tuplet.normal / n.tuplet.actual : 1);
      const acc =
        n.accidental === "sharp"
          ? "#"
          : n.accidental === "flat"
            ? "b"
            : n.accidental === "natural"
              ? "natural"
              : undefined;
      if (acc) accidentalCarry.set(n.digit, acc);
      const carry = accidentalCarry.get(n.digit);
      const note: Note = {
        degree: (n.digit >= 1 && n.digit <= 7 ? n.digit : 1) as Degree,
        beats,
        octave: n.octave || 0,
        dots,
        underline: div,
        extensions,
        ...(n.digit === 0 ? { rest: true } : n.digit === 9 ? { rhythm: true } : {}),
        ...(carry ? { accidental: carry } : {}),
        ...(n.tieStart ? { tie: true } : {}),
        ...(n.tieStop ? { tieStop: true } : {}),
        ...(n.lyrics?.[0] ? { lyric: n.lyrics[0] } : {}),
        ...(n.lyrics?.[1] ? { lyric2: n.lyrics[1] } : {}),
        ...(n.doubt?.length || n.lyricDoubt?.length ? { uncertain: true } : {}),
      };
      if (note.uncertain) uncertain++;
      if (n.repeatForward || n.repeatBackward || n.jumpMarks?.length || n.tuplet)
        unsupported = true;
      const mark = (name: string, offset: number) =>
        score.chords.push({
          name,
          measure: score.measures.length,
          beat: beat + Math.max(0, Math.min(1, offset)) * beats,
        });
      if (n.chord || n.chordUpper) mark(n.chord || n.chordUpper!, n.chordOffset ?? 0);
      for (const c of n.extraChords ?? []) if (c.tok) mark(c.tok, c.offset);
      measure.notes.push(note);
      beat += beats;
    }
    flush();
  }
  if (uncertain) score.warnings!.push(uncertain + " 个音符或歌词识别结果需要核对（橙色标记）。");
  if (unsupported) score.warnings!.push("反复、跳转及部分复杂节奏按谱面顺序试听，请对照原谱。");
  return finish(score);
}
const children = (el: Element | undefined | null, name: string) =>
  Array.from(el?.children ?? []).filter((x) => x.localName === name);
const child = (el: Element | undefined | null, name: string) => children(el, name)[0];
const value = (el: Element | undefined | null, name: string, fallback = "") =>
  child(el, name)?.textContent?.trim() || fallback;
const num = (el: Element | undefined | null, name: string, fallback = 0) =>
  Number(value(el, name, String(fallback)));
const pc: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const accidentalName = (n: number) =>
  n === 1 ? "#" : n === -1 ? "b" : n === 2 ? "##" : n === -2 ? "bb" : "";
const kindNames: Record<string, string> = {
  major: "",
  minor: "m",
  dominant: "7",
  "major-seventh": "maj7",
  "minor-seventh": "m7",
  diminished: "dim",
  augmented: "aug",
  "suspended-fourth": "sus4",
  "suspended-second": "sus2",
  "half-diminished": "m7b5",
};
function harmonyName(el: Element): string {
  const root = child(el, "root");
  const kind = child(el, "kind");
  if (!root) return "";
  const type = kind?.textContent?.trim() ?? "major";
  const suffix = kindNames[type] ?? kind?.getAttribute("text") ?? type;
  const bass = child(el, "bass");
  return (
    value(root, "root-step") +
    accidentalName(num(root, "root-alter")) +
    suffix +
    (bass ? "/" + value(bass, "bass-step") + accidentalName(num(bass, "bass-alter")) : "")
  );
}
interface XmlEvent {
  beat: number;
  duration: number;
  voice: string;
  note: Note;
  fret?: Fret;
  stroke?: "down" | "up";
}
interface XmlMeasure {
  events: XmlEvent[];
  chords: { name: string; beat: number }[];
  key: string;
  meter: [number, number];
  length: number;
}
interface XmlPart {
  measures: XmlMeasure[];
  capo: number;
  tempo: number;
  hasLyrics: boolean;
  hasTab: boolean;
}
function parsePart(part: Element): XmlPart {
  let divisions = 1,
    key = "C",
    meter: [number, number] = [4, 4],
    capo = 0,
    tempo = 0,
    hasLyrics = false,
    hasTab = false;
  const measures = children(part, "measure").map((measure) => {
    let cursor = 0,
      previous = 0,
      length = 0;
    const events: XmlEvent[] = [],
      chords: XmlMeasure["chords"] = [];
    for (const el of Array.from(measure.children)) {
      if (el.localName === "attributes") {
        divisions = num(el, "divisions", divisions) || 1;
        const k = child(el, "key");
        if (k) key = keyFromFifths(num(k, "fifths"));
        const t = child(el, "time");
        if (t) meter = [num(t, "beats", 4), num(t, "beat-type", 4)];
        const details = child(el, "staff-details");
        if (details) capo = num(details, "capo", capo);
      } else if (el.localName === "backup" || el.localName === "forward")
        cursor += (num(el, "duration") / divisions) * (el.localName === "backup" ? -1 : 1);
      else if (el.localName === "direction") {
        const sound = child(el, "sound");
        const speed = Number(sound?.getAttribute("tempo"));
        if (speed > 0 && !tempo) tempo = speed;
        const metro = el.querySelector("metronome");
        const perMinute = num(metro, "per-minute");
        if (!tempo && perMinute > 0) tempo = perMinute;
      } else if (el.localName === "harmony") {
        const name = harmonyName(el);
        if (name) chords.push({ name, beat: Math.max(0, cursor + num(el, "offset") / divisions) });
      } else if (el.localName === "note") {
        if (child(el, "grace")) continue;
        const duration = num(el, "duration") / divisions;
        if (!(duration > 0)) continue;
        const chord = !!child(el, "chord");
        const beat = chord ? previous : cursor;
        if (!chord) {
          previous = cursor;
          cursor += duration;
        }
        length = Math.max(length, beat + duration);
        const pitch = child(el, "pitch");
        const step = value(pitch, "step", "C");
        const midi =
          (num(pitch, "octave", 4) + 1) * 12 + (pc[step] ?? 0) + num(pitch, "alter") - capo;
        const note: Note = {
          ...degreeOf(midi, key),
          beats: duration,
          ...(!pitch ? { rest: !!child(el, "rest"), rhythm: !child(el, "rest") } : {}),
          dots: children(el, "dot").length,
        };
        const type = value(el, "type");
        note.underline = type === "eighth" ? 1 : type === "16th" ? 2 : type === "32nd" ? 3 : 0;
        if (duration >= 2) note.extensions = Math.floor(duration) - 1;
        if (children(el, "tie").some((t) => t.getAttribute("type") === "start")) note.tie = true;
        if (children(el, "tie").some((t) => t.getAttribute("type") === "stop")) note.tieStop = true;
        const lyrics = children(el, "lyric").map((l) =>
          children(l, "text")
            .map((t) => t.textContent ?? "")
            .join(""),
        );
        if (lyrics[0]) {
          note.lyric = lyrics[0];
          hasLyrics = true;
        }
        if (lyrics[1]) note.lyric2 = lyrics[1];
        const tech = el.querySelector("technical");
        const s = num(tech, "string"),
          f = num(tech, "fret", -1);
        const fret =
          s >= 1 && s <= 6 && f >= 0 ? { string: s as GuitarString, fret: f } : undefined;
        if (fret) hasTab = true;
        const stroke = tech?.querySelector("down-bow")
          ? "down"
          : tech?.querySelector("up-bow")
            ? "up"
            : undefined;
        events.push({
          beat: Math.max(0, beat),
          duration,
          voice: value(el, "voice", "1"),
          note,
          ...(fret ? { fret } : {}),
          ...(stroke ? { stroke } : {}),
        });
      }
    }
    return { events, chords, key, meter, length };
  });
  return { measures, capo, tempo, hasLyrics, hasTab };
}
export function fromMusicXml(xml: string, filename: string): Score {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror") || doc.documentElement.localName !== "score-partwise")
    throw new Error("无法读取 MusicXML 乐谱。");
  const parts = children(doc.documentElement, "part").map(parsePart);
  const melody = parts.find((p) => p.hasLyrics) ?? parts.find((p) => !p.hasTab) ?? parts[0];
  if (!melody?.measures.length) throw new Error("未识别到旋律声部。");
  const guitar = parts.find((p) => p.hasTab);
  const first = melody.measures[0]!;
  const capo = guitar?.capo ?? melody.capo;
  const originalKey = first.key,
    playKey = capo
      ? (MAJOR_KEYS.find((k) => keyPitch(k) === (keyPitch(originalKey) - capo + 12) % 12) ??
        originalKey)
      : originalKey;
  const score = baseScore(
    doc.querySelector("work-title, movement-title")?.textContent?.trim() || filename,
    playKey,
    first.meter,
    melody.tempo || 96,
  );
  score.keyOriginal = originalKey;
  if (capo) score.capo = capo;
  score.artist = Array.from(doc.querySelectorAll("creator"))
    .map((e) => e.textContent)
    .filter(Boolean)
    .join(" · ");
  if (!melody.tempo) score.warnings!.push("未识别到速度，试听暂用 96 BPM。");
  if (parts.length > 1)
    score.warnings!.push("仅展示主旋律与识别到的吉他声部；其他声部不参与播放。");
  let lastKey = playKey,
    lastMeter = first.meter;
  melody.measures.forEach((m, mi) => {
    const key = capo
      ? (MAJOR_KEYS.find((k) => keyPitch(k) === (keyPitch(m.key) - capo + 12) % 12) ?? m.key)
      : m.key;
    const voice =
      m.events.find((e) => e.note.lyric)?.voice ?? m.events.find((e) => !e.note.rest)?.voice ?? "1";
    const byBeat = new Map<number, XmlEvent>();
    for (const e of m.events.filter((e) => e.voice === voice)) {
      const old = byBeat.get(e.beat);
      if (!old || (!old.note.lyric && (e.note.lyric || (e.note.midi ?? 0) > (old.note.midi ?? 0))))
        byBeat.set(e.beat, e);
    }
    const notes: Note[] = [];
    let cursor = 0;
    for (const e of [...byBeat.values()].sort((a, b) => a.beat - b.beat)) {
      if (e.beat > cursor + 1e-6) notes.push({ degree: 1, rest: true, beats: e.beat - cursor });
      if (e.beat < cursor - 1e-6) continue;
      const n = e.note;
      notes.push(
        n.midi !== undefined && !n.rest && !n.rhythm
          ? { ...n, ...degreeOf(n.midi + (melody.capo - capo), key) }
          : n,
      );
      cursor = e.beat + e.duration;
    }
    if (cursor < m.length - 1e-6) notes.push({ degree: 1, rest: true, beats: m.length - cursor });
    const gt = guitar?.measures[mi];
    const guitarEvents = new Map<number, GuitarEvent>();
    for (const e of gt?.events ?? []) {
      if (!e.fret) continue;
      let event = guitarEvents.get(e.beat);
      if (!event) {
        event = {
          beat: e.beat,
          beats: e.duration,
          frets: [],
          ...(e.stroke ? { stroke: e.stroke } : {}),
        };
        guitarEvents.set(e.beat, event);
      }
      event.frets.push(e.fret);
      event.beats = Math.max(event.beats, e.duration);
    }
    const marks = [...m.chords, ...(gt && gt !== m ? gt.chords : [])];
    for (const c of marks)
      if (!score.chords.some((x) => x.measure === mi && x.beat === c.beat && x.name === c.name))
        score.chords.push({ ...c, measure: mi });
    score.measures.push({
      notes,
      ...(guitarEvents.size
        ? { guitar: [...guitarEvents.values()].sort((a, b) => a.beat - b.beat) }
        : {}),
      ...(key !== lastKey ? { key } : {}),
      ...(m.meter.join() !== lastMeter.join() ? { timeSignature: m.meter } : {}),
    });
    lastKey = key;
    lastMeter = m.meter;
  });
  if (doc.querySelector("repeat, ending")) score.warnings!.push("反复与房号按谱面顺序试听。");
  if (doc.querySelector("staff-tuning"))
    score.warnings!.push("TAB 播放按标准六弦调弦；如原谱使用特殊调弦，请核对。");
  return finish(score);
}
export function convertOmr(result: OmrResult, filename: string): Score {
  const title = filename.replace(/\.[^.]+$/, "");
  return result.kind === "jianpu"
    ? fromJianpu(result.score, title)
    : fromMusicXml(result.xml, title);
}
