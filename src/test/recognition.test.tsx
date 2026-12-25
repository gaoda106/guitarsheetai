import { describe, expect, it } from "vitest";
import { fromJianpu, fromMusicXml } from "@/lib/recognition";
import { activeChord, toPlayableNotes, measureStarts } from "@/lib/score";
import { getChord } from "@/lib/chords";
import { playbackSounds } from "@/hooks/use-playback";
import { render, screen } from "@testing-library/react";
import { ScoreSheet } from "@/components/ScoreSheet";

describe("recognized score timeline", () => {
  const score = fromJianpu(
    {
      key: "D",
      fifths: 2,
      beats: 4,
      beatType: 4,
      tempo: 100,
      rows: [
        {
          barlineXs: [100],
          nums: [
            {
              digit: 1,
              bbox: { x: 10, w: 5 },
              dot: 0,
              div: 0,
              octave: 0,
              augment: 0,
              lyrics: ["春"],
              chord: "D",
            },
            { digit: 0, bbox: { x: 25, w: 5 }, dot: 0, div: 0, octave: 0, augment: 0 },
            {
              digit: 2,
              bbox: { x: 55, w: 5 },
              dot: 1,
              div: 1,
              octave: 1,
              augment: 0,
              lyrics: ["风"],
            },
            {
              digit: 3,
              bbox: { x: 71, w: 5 },
              dot: 0,
              div: 2,
              octave: 0,
              augment: 1,
              lyrics: ["吹"],
            },
            {
              digit: 5,
              bbox: { x: 120, w: 5 },
              dot: 0,
              div: 0,
              octave: 0,
              augment: 3,
              lyrics: ["过"],
            },
          ],
        },
      ],
    },
    "fixture",
  );
  it("keeps rests, rhythm, scale degree and lyric indices on a shared timeline", () => {
    const notes = toPlayableNotes(score);
    expect(notes.map((n) => n.absoluteBeat)).toEqual([0, 1, 2, 2.75, 4]);
    expect(notes.map((n) => n.pitch)).toEqual(["D4", null, "E5", "F#4", "A4"]);
    expect(measureStarts(score)).toEqual([0, 4]);
    expect(activeChord(score, 1, 1)?.name).toBe("D");
    expect(
      playbackSounds(score, notes)
        .filter((x) => !x.quiet)
        .map((x) => x.beat),
    ).toEqual([0, 2, 2.75, 4]);
  });
  it("highlights the actual rest, current guitar event and chord together", () => {
    const { container } = render(<ScoreSheet score={score} currentIndex={1} currentBeat={1.1} />);
    expect(screen.getByTestId("note-1")).toHaveAttribute("data-active", "true");
    expect(container.querySelector('[data-tab-beat="1"][data-active="true"]')).not.toBeNull();
    expect(container.querySelector('[data-chord="D"][data-active="true"]')).not.toBeNull();
  });
  it("returns standard usable chord fingerings", () => {
    for (const chord of ["C", "G", "Am", "Em", "F", "Dm", "Fmaj7", "Bb", "F#m"])
      expect(getChord(chord)?.frets).toHaveLength(6);
    expect(getChord("C")?.frets).toEqual([-1, 3, 2, 0, 1, 0]);
  });
  it("converts score-partwise XML including technical TAB and per-note lyrics", () => {
    const xml =
      '<score-partwise><work><work-title>Original exercise</work-title></work><part id="P1"><measure number="1"><attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes><harmony><root><root-step>C</root-step></root><kind>major</kind></harmony><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><lyric><text>春</text></lyric><notations><technical><string>2</string><fret>1</fret></technical></notations></note><note><rest/><duration>4</duration></note><note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>8</duration><lyric><text>风</text></lyric><notations><technical><string>1</string><fret>2</fret></technical></notations></note></measure></part></score-partwise>';
    const result = fromMusicXml(xml, "fixture");
    expect(result.title).toBe("Original exercise");
    expect(result.arrangement).toBe("original");
    expect(result.measures[0]?.guitar?.[0]?.frets).toEqual([{ string: 2, fret: 1 }]);
    expect(toPlayableNotes(result).map((n) => n.pitch)).toEqual(["C4", null, "F#4"]);
    expect(result.chords[0]?.name).toBe("C");
  });
});
