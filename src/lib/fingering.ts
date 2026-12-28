// 吉他指法：把音符落到「第几弦第几品」。纯函数，谱面渲染和导入器共用。

import type { Note, Score, TabPosition } from "@/lib/score";

/** 标准调弦 EADGBE 的空弦音高（MIDI），下标 0 = 1 弦（高音 e），下标 5 = 6 弦（低音 E） */
export const OPEN_STRINGS = [64, 59, 55, 50, 45, 40] as const;

const MAX_FRET = 15;
const SEMITONE: Record<number, number> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 };

/** 把 tab 字段统一成数组（兼容旧数据的单个对象写法） */
export function tabPositions(note: Pick<Note, "tab">): TabPosition[] {
  if (!note.tab) return [];
  return Array.isArray(note.tab) ? note.tab : [note.tab];
}

/** 简谱音符（1 = C，中音区从 C4 起）的 MIDI 音高，休止符返回 null */
export function noteMidi(note: Note): number | null {
  if (note.rest) return null;
  const alter = note.accidental === "#" ? 1 : note.accidental === "b" ? -1 : 0;
  return 60 + (SEMITONE[note.degree] ?? 0) + alter + 12 * (note.octave ?? 0);
}

function cost(string: number, fret: number): number {
  const fretCost = fret <= 5 ? fret * 0.1 : 5 + (fret - 5) * 2;
  const stringCost = string <= 3 ? 0 : 3 + (string - 3);
  return fretCost + stringCost;
}

/**
 * 给一个实际音高找好按的位置：优先 1–3 弦、0–5 品。
 * capo 是变调夹所在品位，返回的品位从变调夹算起（夹在 2 品时，按 3 品写 1）。
 * 超出吉他音域的音会移八度，保证一定有结果。
 */
export function autoFinger(midi: number, capo = 0): TabPosition {
  const lowest = OPEN_STRINGS[5] + capo;
  const highest = OPEN_STRINGS[0] + capo + MAX_FRET;
  let pitch = Math.round(midi);
  while (pitch < lowest) pitch += 12;
  while (pitch > highest) pitch -= 12;

  let best: TabPosition = { string: 1, fret: Math.max(0, pitch - OPEN_STRINGS[0] - capo) };
  let bestCost = Number.POSITIVE_INFINITY;
  OPEN_STRINGS.forEach((open, i) => {
    const fret = pitch - open - capo;
    if (fret < 0 || fret > MAX_FRET) return;
    const c = cost(i + 1, fret);
    if (c < bestCost) {
      bestCost = c;
      best = { string: (i + 1) as TabPosition["string"], fret };
    }
  });
  return best;
}

/**
 * 一个音符在六线谱上的全部位置：有标注用标注，没有就自动推算，休止符为空。
 * 谱面音高按「选调」记，实际音高 = 选调音高 + capo，所以按变调夹换算后指型不变。
 */
export function resolveTab(note: Note, capo = 0): TabPosition[] {
  const explicit = tabPositions(note);
  if (explicit.length > 0) return explicit;
  const midi = noteMidi(note);
  if (midi === null) return [];
  return [autoFinger(midi + capo, capo)];
}

/** 给整首曲子里没有弦位的发声音符补上推算的指法，已有标注保持不变 */
export function withAutoTab(score: Score): Score {
  const capo = score.capo ?? 0;
  return {
    ...score,
    measures: score.measures.map((m) => ({
      ...m,
      notes: m.notes.map((n) => {
        if (n.rest || tabPositions(n).length > 0) return n;
        const [first] = resolveTab(n, capo);
        return first ? { ...n, tab: first } : n;
      }),
    })),
  };
}
