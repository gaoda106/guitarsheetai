import { SONGS } from "@/lib/music";
import { withGuitar } from "@/lib/chords";
import { degreeOf, type Score } from "@/lib/score";
import { TWINKLE } from "@/src/data/scores";
// Keep the existing built-in examples; imported scores never substitute example melodies.
const mary = SONGS.find((s) => s.id === "mary")!;
const pc: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const MARY: Score = {
  id: mary.id,
  title: mary.title,
  artist: mary.credit,
  keyOriginal: "C",
  keyPlay: "C",
  timeSignature: [4, 4],
  bpm: mary.bpm,
  measures: mary.measures.map((notes) => ({
    notes: notes.map((n) => ({
      ...degreeOf((Number(n.pitch[1]) + 1) * 12 + (pc[n.pitch[0]!] ?? 0), "C"),
      beats: n.beats,
      lyric: n.lyric,
    })),
  })),
  chords: ["C", "C", "G", "C", "C", "C", "G", "C"].map((name, measure) => ({
    name,
    measure,
    beat: 0,
  })),
};
export const SAMPLE_SCORES = [
  withGuitar({ ...TWINKLE, source: "sample" }),
  withGuitar({ ...MARY, source: "sample" }),
];
