export type Degree = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** 六线谱弦号：1 = 高音 e 弦，6 = 低音 E 弦 */
export type GuitarString = 1 | 2 | 3 | 4 | 5 | 6;

/** 一个音的六线谱位置：第几弦第几品 */
export interface TabPosition {
  string: GuitarString;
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
  /** 六线谱位置，需要精确指弹时填；也兼容多个位置（数组）写法 */
  tab?: TabPosition | TabPosition[];
  /** 右手方向 */
  stroke?: "down" | "up";
}

/** 六线谱上的一个事件：× 拨弦位、扫弦或旋律品位数字 */
export interface TabEvent {
  /** 小节内起始拍（四分音符 = 1） */
  beat: number;
  /** 时值（四分音符 = 1），用于画符干/符尾/横梁 */
  beats: number;
  /** 需要弹响的弦 */
  strings: GuitarString[];
  /** 旋律/指弹写法下各弦的品位；伴奏 × 写法不填 */
  frets?: Partial<Record<GuitarString, number>>;
  /** true = 画 ×（按上方和弦指法弹这些弦）；缺省/false = 画品位数字 */
  muted?: boolean;
  /** 扫弦方向（画跨弦箭头） */
  strum?: "down" | "up";
  /** 休止符 */
  rest?: boolean;
  /** 对应本小节 notes 数组中的下标，用于点击与高亮 */
  noteIndex?: number;
}

export interface Measure {
  notes: Note[];
  /** 可选：手写的六线谱事件；没有时按和弦 + 默认分解节奏型或旋律自动生成 */
  tab?: TabEvent[];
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
