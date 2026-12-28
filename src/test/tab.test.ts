import { describe, expect, it } from "vitest";

import { SAKURASOU_INTRO, TWINKLE } from "@/data/scores";
import { getChord } from "@/lib/chords";
import type { Score } from "@/lib/score";
import {
  beamGroups,
  buildScoreTab,
  chordAt,
  fretForPitch,
  midiOfPitch,
  nearestPlayable,
  playableStrings,
} from "@/lib/tab";

describe("六线谱派生", () => {
  it("把简谱旋律音映射到低把位的弦 + 品", () => {
    expect(fretForPitch(midiOfPitch("C4"))).toEqual({ string: 2, fret: 1 });
    expect(fretForPitch(midiOfPitch("E4"))).toEqual({ string: 1, fret: 0 });
    expect(fretForPitch(midiOfPitch("D4"))).toEqual({ string: 2, fret: 3 });
  });

  it("补充了常见弹唱和弦", () => {
    for (const name of ["G6", "Am7/G", "Asus4", "C/G", "Em/G", "A/C#"]) {
      expect(getChord(name), name).not.toBeNull();
    }
    // 指法图上被闷住的弦不出现在伴奏 × 里
    expect(playableStrings(getChord("D")!)).toEqual([1, 2, 3, 4]);
    expect(nearestPlayable(5, [1, 2, 3, 4])).toBe(4);
  });

  it("带歌词 + 和弦的小节生成 × 分解节奏型", () => {
    const tabs = buildScoreTab(TWINKLE);
    const m0 = tabs[0]!;
    expect(m0).toHaveLength(8);
    expect(m0.every((e) => e.muted === true)).toBe(true);
    expect(m0[0]).toMatchObject({ beat: 0, beats: 0.5, strings: [5] });
    expect(m0[1]).toMatchObject({ beat: 0.5, strings: [3] });
    expect(m0[4]).toMatchObject({ beat: 2, strings: [1] });
    // 每小节和弦不同：F 小节（第 2 小节）第 1 拍仍是 6 弦（F 允许 6 弦）
    expect(tabs[2]![0]?.strings).toEqual([5]);
  });

  it("前奏纯旋律小节保留品位数字", () => {
    const tabs = buildScoreTab(SAKURASOU_INTRO);
    const m0 = tabs[0]!;
    expect(m0).toHaveLength(7);
    expect(m0[0]).toMatchObject({ muted: false, strings: [2], frets: { 2: 1 } });
    expect(m0[1]).toMatchObject({ strings: [1], frets: { 1: 0 } });
    expect(m0[2]).toMatchObject({ strings: [2], frets: { 2: 3 } });
    // 第 2 小节最后一拍是休止符，六线谱标记 rest
    expect(tabs[1]!.some((e) => e.rest)).toBe(true);
  });

  it("D 和弦下 × 只落在可弹的弦上，并跟随小节内和弦切换", () => {
    const score: Score = {
      id: "t",
      title: "t",
      artist: "",
      keyOriginal: "C",
      keyPlay: "C",
      timeSignature: [4, 4],
      bpm: 80,
      chords: [
        { name: "D", measure: 0, beat: 0 },
        { name: "G", measure: 0, beat: 2 },
      ],
      measures: [
        {
          notes: [
            { degree: 1, beats: 2, lyric: "a" },
            { degree: 5, beats: 2, lyric: "b" },
          ],
        },
      ],
    };
    const events = buildScoreTab(score)[0]!;
    expect(events[0]).toMatchObject({ beat: 0, strings: [4], muted: true });
    expect(events[3]).toMatchObject({ beat: 1.5, strings: [3], muted: true });
    // 第 2 拍切到 G 和弦后，高音 1 弦可以出现 ×
    expect(events[4]).toMatchObject({ beat: 2, strings: [1], muted: true });
    expect(chordAt(score.chords, 0, 2)?.name).toBe("G");
  });

  it("连续八分音符按两拍一组归入横梁组", () => {
    const events = buildScoreTab(TWINKLE)[0]!;
    const groups = beamGroups(events, 4, 4);
    expect(groups).toEqual([
      [0, 1, 2, 3],
      [4, 5, 6, 7],
    ]);
  });
});