export type Degree = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** 六线谱上的一个位置：第几弦（1 = 最细的高音 e 弦）第几品，0 = 空弦 */
export interface TabPosition {
  string: 1 | 2 | 3 | 4 | 5 | 6;
  fret: number;
}

export interface Note {
  /** 简谱级数 1-7 */
  degree: Degree;
  /** 八度：0 = 中音区，1 = 高音一点，-1 = 低音一点，可扩展到 ±2 及以上（每点一个八度） */
  octave?: number;
  accidental?: "#" | "b";
  /** 时值，四分音符 = 1；0.5 = 八分，0.25 = 十六分，2 = 二分 */
  beats: number;
  /** 附点 */
  dotted?: boolean;
  /** 延音线，连到下一个音 */
  tie?: boolean;
  /** 休止符 */
  rest?: boolean;
  /** 第一段歌词 */
  lyric?: string;
  /** 第二段歌词 */
  lyric2?: string;
  /** 六线谱位置：单个位置，或同一时刻的多根弦（数组）。不填时按标准调弦自动推算 */
  tab?: TabPosition | TabPosition[];
  /** 右手方向 */
  stroke?: "down" | "up";
}

export interface Measure {
  notes: Note[];
}

/** 和弦标记落在第 measure 小节的第 beat 拍上 */
export interface ChordMark {
  name: string;
  measure: number;
  beat: number;
}

export interface Score {
  id: string;
  title: string;
  artist: string;
  /** 可选：乐谱来源格式（MusicXML / MIDI / ABC / JPWABC 等），用于界面提示 */
  sourceFormat?: string;
  keyOriginal: string;
  keyPlay: string;
  capo?: number;
  timeSignature: [number, number];
  bpm: number;
  measures: Measure[];
  chords: ChordMark[];
}

export interface PlayableNote {
  pitch: string;
  beats: number;
  lyric: string;
  index: number;
  measure: number;
  beatStart: number;
}

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;

/** 简谱级数 → 音名（默认按 1=C 中音区 C4 起算） */
export function pitchOf(note: Note): string | null {
  if (note.rest) return null;
  const letter = LETTERS[note.degree - 1];
  const acc = note.accidental ?? "";
  return `${letter}${acc}${4 + (note.octave ?? 0)}`;
}

/** 转成现有播放钩子需要的格式，播放功能不用改写 */
export function toPlayableNotes(score: Score): PlayableNote[] {
  const out: PlayableNote[] = [];
  score.measures.forEach((m, mi) => {
    let beat = 0;
    for (const n of m.notes) {
      const pitch = pitchOf(n);
      if (pitch) {
        out.push({ pitch, beats: n.beats, lyric: n.lyric ?? "", index: out.length, measure: mi, beatStart: beat });
      }
      beat += n.beats;
    }
  });
  return out;
}


/** 播放序号（不含休止符）→ 谱面序号（含休止符） */
export function playableToSheetIndex(score: Score, playable: number): number {
  if (playable < 0) return -1;
  let flat = 0;
  let count = -1;
  for (const m of score.measures) {
    for (const n of m.notes) {
      if (!n.rest) {
        count += 1;
        if (count === playable) return flat;
      }
      flat += 1;
    }
  }
  return -1;
}

/** 谱面序号 → 播放序号；点到休止符时落到它后面的第一个音，后面没有音则返回 -1 */
export function sheetToPlayableIndex(score: Score, sheet: number): number {
  if (sheet < 0) return -1;
  let flat = 0;
  let count = 0;
  for (const m of score.measures) {
    for (const n of m.notes) {
      if (flat >= sheet && !n.rest) return count;
      if (!n.rest) count += 1;
      flat += 1;
    }
  }
  return -1;
}
