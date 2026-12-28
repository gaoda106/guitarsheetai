import { withAutoTab } from "@/lib/fingering";
import type { Score } from "@/lib/score";

/** 小星星：数据已核对，用来验证新排版是否正确 */
export const TWINKLE: Score = withAutoTab({
  id: "twinkle",
  title: "小星星",
  artist: "传统旋律",
  keyOriginal: "C",
  keyPlay: "C",
  timeSignature: [4, 4],
  bpm: 96,
  chords: [
    { name: "C", measure: 0, beat: 0 },
    { name: "C", measure: 1, beat: 0 },
    { name: "F", measure: 2, beat: 0 },
    { name: "C", measure: 3, beat: 0 },
    { name: "F", measure: 4, beat: 0 },
    { name: "C", measure: 5, beat: 0 },
    { name: "G", measure: 6, beat: 0 },
    { name: "C", measure: 7, beat: 0 },
    { name: "C", measure: 8, beat: 0 },
    { name: "C", measure: 9, beat: 0 },
    { name: "F", measure: 10, beat: 0 },
    { name: "C", measure: 11, beat: 0 },
  ],
  measures: [
    { notes: [{ degree: 1, beats: 1, lyric: "一" }, { degree: 1, beats: 1, lyric: "闪" }, { degree: 5, beats: 1, lyric: "一" }, { degree: 5, beats: 1, lyric: "闪" }] },
    { notes: [{ degree: 6, beats: 1, lyric: "亮" }, { degree: 6, beats: 1, lyric: "晶" }, { degree: 5, beats: 2, lyric: "晶" }] },
    { notes: [{ degree: 4, beats: 1, lyric: "满" }, { degree: 4, beats: 1, lyric: "天" }, { degree: 3, beats: 1, lyric: "都" }, { degree: 3, beats: 1, lyric: "是" }] },
    { notes: [{ degree: 2, beats: 1, lyric: "小" }, { degree: 2, beats: 1, lyric: "星" }, { degree: 1, beats: 2, lyric: "星" }] },
    { notes: [{ degree: 5, beats: 1, lyric: "挂" }, { degree: 5, beats: 1, lyric: "在" }, { degree: 4, beats: 1, lyric: "天" }, { degree: 4, beats: 1, lyric: "空" }] },
    { notes: [{ degree: 3, beats: 1, lyric: "放" }, { degree: 3, beats: 1, lyric: "光" }, { degree: 2, beats: 2, lyric: "明" }] },
    { notes: [{ degree: 5, beats: 1, lyric: "好" }, { degree: 5, beats: 1, lyric: "像" }, { degree: 4, beats: 1, lyric: "许" }, { degree: 4, beats: 1, lyric: "多" }] },
    { notes: [{ degree: 3, beats: 1, lyric: "小" }, { degree: 3, beats: 1, lyric: "眼" }, { degree: 2, beats: 2, lyric: "睛" }] },
    { notes: [{ degree: 1, beats: 1, lyric: "一" }, { degree: 1, beats: 1, lyric: "闪" }, { degree: 5, beats: 1, lyric: "一" }, { degree: 5, beats: 1, lyric: "闪" }] },
    { notes: [{ degree: 6, beats: 1, lyric: "亮" }, { degree: 6, beats: 1, lyric: "晶" }, { degree: 5, beats: 2, lyric: "晶" }] },
    { notes: [{ degree: 4, beats: 1, lyric: "满" }, { degree: 4, beats: 1, lyric: "天" }, { degree: 3, beats: 1, lyric: "都" }, { degree: 3, beats: 1, lyric: "是" }] },
    { notes: [{ degree: 2, beats: 1, lyric: "小" }, { degree: 2, beats: 1, lyric: "星" }, { degree: 1, beats: 2, lyric: "星" }] },
  ],
});

/**
 * 樱花草（sweety）：仅抄录了参考图第 1 行（4 小节前奏）。
 * 时值划分需你对照原图核对——手机截图里下划线与附点的边界会糊。
 * 确认无误后我再补第 2-5 行。
 */
export const SAKURASOU_INTRO: Score = withAutoTab({
  id: "sakurasou-intro",
  title: "樱花草",
  artist: "sweety",
  keyOriginal: "D",
  keyPlay: "C",
  capo: 2,
  timeSignature: [4, 4],
  bpm: 82,
  chords: [
    { name: "C", measure: 0, beat: 0 },
    { name: "C", measure: 1, beat: 0 },
    { name: "C", measure: 2, beat: 0 },
    { name: "G", measure: 2, beat: 2 },
    { name: "C", measure: 3, beat: 0 },
  ],
  measures: [
    { notes: [{ degree: 1, beats: 0.5 }, { degree: 3, beats: 0.5 }, { degree: 2, beats: 1 }, { degree: 3, beats: 1 }, { degree: 1, beats: 0.5 }, { degree: 3, beats: 0.5 }, { degree: 2, beats: 1 }] },
    { notes: [{ degree: 1, beats: 0.5 }, { degree: 3, beats: 0.5 }, { degree: 2, beats: 1 }, { degree: 3, beats: 1 }, { degree: 1, beats: 1 }, { rest: true, degree: 1, beats: 1 }] },
    { notes: [{ degree: 1, beats: 0.5 }, { degree: 3, beats: 0.5 }, { degree: 2, beats: 1 }, { degree: 3, beats: 1 }, { degree: 5, beats: 1, dotted: true }, { degree: 3, beats: 0.5 }, { degree: 2, beats: 0.5 }] },
    { notes: [{ degree: 1, beats: 1 }, { degree: 1, beats: 1 }, { degree: 1, beats: 1 }, { degree: 3, beats: 1, dotted: true }, { degree: 2, beats: 1 }] },
  ],
});
