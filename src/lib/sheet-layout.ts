// 谱面排版的纯计算部分：音符位置、小节宽度、分行、简谱记号、歌词缩放。

import type { ChordMark, Note, Score } from "@/lib/score";

export type JianpuMode = "number" | "solfege";

export const PAD_L = 16;
export const PAD_R = 6;
const CHORD_W = 68;
const EPS = 1e-6;

export interface PlacedNote {
  note: Note;
  /** 谱面序号，包含休止符 */
  index: number;
  measure: number;
  beatStart: number;
}

export function placeNotes(score: Score): PlacedNote[] {
  const out: PlacedNote[] = [];
  score.measures.forEach((m, mi) => {
    let beat = 0;
    for (const n of m.notes) {
      out.push({ note: n, index: out.length, measure: mi, beatStart: beat });
      beat += n.beats;
    }
  });
  return out;
}

/** 一小节的长度（以四分音符为 1 拍）；实际音符更长时以音符为准，保证不会画出小节 */
export function measureLength(score: Score, measure: number): number {
  const [num, den] = score.timeSignature;
  const nominal = den > 0 ? (num * 4) / den : num;
  const total = (score.measures[measure]?.notes ?? []).reduce((s, n) => s + n.beats, 0);
  return Math.max(nominal, total);
}

export interface JianpuMarks {
  /** 减时线条数：八分 1、十六分 2、三十二分 3 */
  underlines: number;
  /** 增时线条数：二分 1、附点二分 2、全音符 3 */
  dashes: number;
  dot: boolean;
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.02;

export function jianpuMarks(note: Pick<Note, "beats" | "dotted">): JianpuMarks {
  const beats = note.beats;
  if (beats >= 1 - EPS) {
    const whole = Math.floor(beats + EPS);
    const rest = beats - whole;
    return { underlines: 0, dashes: whole - 1, dot: whole === 1 && (near(rest, 0.5) || !!note.dotted) };
  }
  if (near(beats, 0.75)) return { underlines: 1, dashes: 0, dot: true };
  if (near(beats, 0.375)) return { underlines: 2, dashes: 0, dot: true };
  if (near(beats, 0.1875)) return { underlines: 3, dashes: 0, dot: true };
  const underlines = beats > 0.3 ? 1 : beats > 0.15 ? 2 : 3;
  return { underlines, dashes: 0, dot: false };
}

const SOLFEGE = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"] as const;

/** 简谱一格里显示的文字。只换文字，高低音点和升降号由谱面另画，两种模式一致 */
export function jianpuText(note: Pick<Note, "degree" | "rest">, mode: JianpuMode): string {
  if (note.rest) return "0";
  return mode === "solfege" ? (SOLFEGE[note.degree - 1] ?? String(note.degree)) : String(note.degree);
}

export function estimateTextWidth(text: string, fontSize: number): number {
  let em = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    em += code >= 0x2e80 ? 1 : /[A-Za-z0-9]/.test(ch) ? 0.58 : 0.36;
  }
  return em * fontSize;
}

export interface FittedText {
  fontSize: number;
  /** 缩到最小字号仍放不下时，把文字压进这个宽度 */
  textLength?: number;
}

/** 文字放不下就缩小字号，最小 min；再放不下就压缩到可用宽度，不和相邻文字重叠 */
export function fitText(text: string, available: number, base: number, min = 8): FittedText {
  const width = estimateTextWidth(text, base);
  if (!Number.isFinite(available) || width <= available) return { fontSize: base };
  const scaled = (base * available) / width;
  if (scaled >= min) return { fontSize: Math.floor(scaled * 10) / 10 };
  return { fontSize: min, textLength: Math.max(6, available) };
}

/** 一小节按内容需要的最小宽度：音越密、同小节和弦越多，小节越宽 */
export function measureNaturalWidth(score: Score, measure: number, mode: JianpuMode = "number"): number {
  const notes = score.measures[measure]?.notes ?? [];
  const len = measureLength(score, measure);
  const shortest = notes.reduce((s, n) => Math.min(s, Math.max(0.125, n.beats)), 1);
  const slot = mode === "solfege" ? 30 : 24;
  let beatW = Math.min(88, Math.max(mode === "solfege" ? 32 : 28, slot / shortest));

  const beats = score.chords
    .filter((c) => c.measure === measure)
    .map((c) => c.beat)
    .sort((a, b) => a - b);
  for (let i = 1; i < beats.length; i++) {
    const gap = (beats[i] ?? 0) - (beats[i - 1] ?? 0);
    if (gap > EPS) beatW = Math.max(beatW, CHORD_W / gap);
  }
  return Math.round(PAD_L + len * beatW + PAD_R);
}

/** 把小节按宽度装进行里；第一行要给拍号让出 firstRowExtra */
export function packRows(widths: number[], available: number, firstRowExtra = 0): number[][] {
  const rows: number[][] = [];
  let row: number[] = [];
  let used = 0;
  widths.forEach((w, i) => {
    const room = available - (rows.length === 0 ? firstRowExtra : 0);
    if (row.length > 0 && used + w > room) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(i);
    used += w;
  });
  if (row.length > 0) rows.push(row);
  return rows;
}

export interface IndexedChord extends ChordMark {
  order: number;
}

export function sortChords(chords: ChordMark[]): IndexedChord[] {
  return [...chords]
    .sort((a, b) => a.measure - b.measure || a.beat - b.beat)
    .map((c, order) => ({ ...c, order }));
}

/** 某个位置正在响的和弦：最后一个不晚于它的和弦标记（和弦会延续到下一个标记） */
export function activeChordIndex(sorted: ChordMark[], measure: number, beat: number): number {
  let hit = -1;
  sorted.forEach((c, i) => {
    if (c.measure < measure || (c.measure === measure && c.beat <= beat + EPS)) hit = i;
  });
  return hit;
}
