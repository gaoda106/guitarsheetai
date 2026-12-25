import { describe, expect, it } from "vitest";

import { SONGS, flattenSong, frequency, noteLabel, spokenName, staffStep } from "@/lib/music";

describe("music helpers", () => {
  it("names notes as C4 or Do Re Mi", () => {
    expect(noteLabel("C4", "letter")).toBe("C4");
    expect(["C4", "D4", "E4"].map((p) => noteLabel(p, "solfege"))).toEqual(["Do", "Re", "Mi"]);
    expect(noteLabel("C4", "off")).toBe("");
    expect(spokenName("E4", "letter")).toBe("E");
  });

  it("places notes on the treble staff", () => {
    expect(staffStep("E4")).toBe(0); // bottom line
    expect(staffStep("C4")).toBe(-2); // middle C, one ledger line below
    expect(staffStep("F5")).toBe(8); // top line
  });

  it("tunes A4 to 440 Hz and C4 to middle C", () => {
    expect(frequency("A4")).toBeCloseTo(440, 5);
    expect(frequency("C4")).toBeCloseTo(261.63, 2);
  });

  it("fills every measure of every sample song exactly", () => {
    for (const song of SONGS) {
      for (const measure of song.measures) {
        expect(measure.reduce((sum, n) => sum + n.beats, 0)).toBe(song.beatsPerMeasure);
      }
      expect(flattenSong(song).every((n) => n.lyric.length > 0)).toBe(true);
    }
  });
});
