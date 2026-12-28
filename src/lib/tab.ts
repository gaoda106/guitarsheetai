// 六线谱派生逻辑：把「旋律 + 和弦标记」变成吉他弹唱谱事件。
// - 有歌词 + 有和弦的小节：按上方和弦指法生成折弦分解节奏型，六线谱画 ×；
// - 前奏 / 纯旋律 / 无和弦的小节：画旋律对应的弦 + 品位数字；
// - 乐谱里手写了 measure.tab 时直接采用。

import { getChord, type ChordShape } from "@/lib/chords";
import { parsePitch } from "@/lib/music";
import {
  pitchOf,
  type ChordMark,
  type GuitarString,
  type Measure,
  type Note,
  type Score,
  type TabEvent,
} from "@/lib/score";

export const TAB_STRINGS: GuitarString[] = [1, 2, 3, 4, 5, 6];
/** 从上（1 弦 e）到下（6 弦 E）的弦名 */
export const STRING_LABELS = ["e", "B", "G", "D", "A", "E"] as const;
export const OPEN_MIDI: Record<GuitarString, number> = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 常用分解和弦顺序：5 - 3 - 2 - 3 - 1 - 3 - 2 - 3（4/4 八分音符） */
const ARP_PATTERN = [5, 3, 2, 3, 1, 3, 2, 3] as const;

export function measureBeats(timeSignature: [number, number]): number {
  return (timeSignature[0] * 4) / timeSignature[1];
}

export function midiOfPitch(pitch: string): number {
  const { letter, accidental, octave } = parsePitch(pitch);
  const acc = accidental === "#" ? 1 : accidental === "b" ? -1 : 0;
  return 12 * (octave + 1) + (LETTER_PC[letter] ?? 0) + acc;
}

/** 把一个音高映射到标准调弦下最顺手的弦 + 品（低把位优先，其次高音弦） */
export function fretForPitch(midi: number): { string: GuitarString; fret: number } {
  let best: { string: GuitarString; fret: number; score: number } | null = null;
  for (const s of TAB_STRINGS) {
    const fret = midi - OPEN_MIDI[s];
    if (fret < 0 || fret > 15) continue;
    const score = fret * 10 + (s >= 4 ? 12 : 0) + s * 0.1;
    if (!best || score < best.score) best = { string: s, fret, score };
  }
  if (best) return { string: best.string, fret: best.fret };
  const fallback: GuitarString = midi < OPEN_MIDI[6] ? 6 : 1;
  const fret = Math.max(0, Math.min(19, midi - OPEN_MIDI[fallback]));
  return { string: fallback, fret };
}

/** 和弦指法图上允许弹响的弦（frets 数组下标 0 = 6 弦 ... 5 = 1 弦，-1 表示不弹） */
export function playableStrings(shape: ChordShape): GuitarString[] {
  const out: GuitarString[] = [];
  for (const s of TAB_STRINGS) {
    const fret = shape.frets[6 - s];
    if (fret === undefined || fret < 0) continue;
    out.push(s);
  }
  return out.length > 0 ? out : [1, 2, 3, 4, 5, 6];
}

/** 在可弹的弦里挑离目标弦最近的一根（离得一样近时优先高音弦） */
export function nearestPlayable(desired: number, playable: GuitarString[]): GuitarString {
  let best = playable[0] ?? 1;
  let bestDist = Infinity;
  for (const s of playable) {
    const dist = Math.abs(s - desired);
    if (dist < bestDist || (dist === bestDist && s < best)) {
      best = s;
      bestDist = dist;
    }
  }
  return best;
}

/** 找到第 measure 小节第 beat 拍生效的和弦 */
export function chordAt(chords: ChordMark[], measure: number, beat: number): ChordMark | null {
  let hit: ChordMark | null = null;
  for (const c of chords) {
    if (c.measure > measure) continue;
    if (c.measure === measure && c.beat > beat + 1e-6) continue;
    if (!hit || c.measure > hit.measure || (c.measure === hit.measure && c.beat >= hit.beat)) hit = c;
  }
  return hit;
}

interface TimedNote {
  note: Note;
  index: number;
  beatStart: number;
}

export function timedNotes(notes: Note[]): TimedNote[] {
  const out: TimedNote[] = [];
  let beat = 0;
  notes.forEach((note, index) => {
    out.push({ note, index, beatStart: beat });
    beat += note.beats;
  });
  return out;
}

function noteAtBeat(timed: TimedNote[], beat: number): TimedNote | undefined {
  for (const t of timed) {
    if (beat >= t.beatStart - 1e-6 && beat < t.beatStart + t.note.beats - 1e-6) return t;
  }
  return timed.length > 0 ? timed[timed.length - 1] : undefined;
}

function arpSlots(totalBeats: number): { beat: number; beats: number }[] {
  const slots: { beat: number; beats: number }[] = [];
  let beat = 0;
  let guard = 0;
  while (beat < totalBeats - 1e-6 && guard < 64) {
    const dur = Math.min(0.5, totalBeats - beat);
    slots.push({ beat, beats: dur });
    beat += 0.5;
    guard += 1;
  }
  return slots;
}

/** 根据和弦 + 默认分解节奏型生成 × 伴奏事件 */
function buildAccompaniment(
  score: Score,
  mi: number,
  measure: Measure,
  totalBeats: number,
): TabEvent[] {
  const timed = timedNotes(measure.notes);
  const strokes = timed.filter((t) => !t.note.rest && t.note.stroke);

  if (strokes.length > 0) {
    // 谱面已标明扫弦方向：按音符位置生成跨弦扫弦箭头
    return strokes.map((t) => {
      const strum: "down" | "up" = t.note.stroke === "up" ? "up" : "down";
      const chord = chordAt(score.chords, mi, t.beatStart);
      const shape = getChord(chord?.name);
      const strings = shape ? playableStrings(shape) : [...TAB_STRINGS].reverse();
      const ordered = strum === "down" ? [...strings].sort((a, b) => a - b) : [...strings].sort((a, b) => b - a);
      return {
        beat: t.beatStart,
        beats: t.note.beats,
        strings: ordered,
        muted: true,
        strum,
        noteIndex: t.index,
      } satisfies TabEvent;
    });
  }

  return arpSlots(totalBeats).map((slot, k) => {
    const chord = chordAt(score.chords, mi, slot.beat);
    const shape = getChord(chord?.name);
    const playable = shape ? playableStrings(shape) : TAB_STRINGS;
    const desired = ARP_PATTERN[k % ARP_PATTERN.length] ?? 5;
    const string = nearestPlayable(desired, playable);
    const owner = noteAtBeat(timed, slot.beat);
    const event: TabEvent = {
      beat: slot.beat,
      beats: slot.beats,
      strings: [string],
      muted: true,
    };
    if (owner) event.noteIndex = owner.index;
    return event;
  });
}

/** 纯旋律 / 前奏段落：按音符生成弦 + 品位数字事件 */
function buildMelody(measure: Measure): TabEvent[] {
  return timedNotes(measure.notes).map(({ note, index, beatStart }) => {
    if (note.rest) {
      return { beat: beatStart, beats: note.beats, strings: [], rest: true, noteIndex: index } satisfies TabEvent;
    }
    let pos: { string: GuitarString; fret: number };
    const explicitTab = Array.isArray(note.tab) ? note.tab[0] : note.tab;
    if (explicitTab) {
      pos = { string: explicitTab.string, fret: explicitTab.fret };
    } else {
      const pitch = pitchOf(note);
      pos = pitch ? fretForPitch(midiOfPitch(pitch)) : { string: 1, fret: 0 };
    }
    const frets: Partial<Record<GuitarString, number>> = {};
    frets[pos.string] = pos.fret;
    return {
      beat: beatStart,
      beats: note.beats,
      strings: [pos.string],
      frets,
      muted: false,
      noteIndex: index,
    } satisfies TabEvent;
  });
}

export function buildMeasureTab(score: Score, mi: number): TabEvent[] {
  const measure = score.measures[mi];
  if (!measure) return [];
  if (measure.tab && measure.tab.length > 0) return measure.tab;

  const totalBeats = measureBeats(score.timeSignature);
  const hasLyrics = measure.notes.some((n) => !!n.lyric || !!n.lyric2);
  const hasChord = chordAt(score.chords, mi, totalBeats) !== null;

  if (hasLyrics && hasChord) return buildAccompaniment(score, mi, measure, totalBeats);
  return buildMelody(measure);
}

export function buildScoreTab(score: Score): TabEvent[][] {
  return score.measures.map((_, mi) => buildMeasureTab(score, mi));
}

/**
 * 把同一组里连续的八分/十六分音符归成横梁组。
 * 返回每个组的成员下标；beamSpan 决定按几拍分组（4/4 两拍、3/4 三拍、6/8 半小节）。
 */
export function beamGroups(events: TabEvent[], totalBeats: number, den: number): number[][] {
  const span = den === 8 ? totalBeats / 2 : totalBeats >= 4 ? 2 : totalBeats;
  const safeSpan = span > 0 ? span : 1;
  const buckets = new Map<number, number[]>();
  events.forEach((ev, i) => {
    if (ev.rest) return;
    if (ev.beats > 0.5 + 1e-6) return;
    const key = Math.floor(ev.beat / safeSpan + 1e-6);
    const list = buckets.get(key) ?? [];
    list.push(i);
    buckets.set(key, list);
  });
  return Array.from(buckets.values()).filter((g) => g.length >= 2);
}