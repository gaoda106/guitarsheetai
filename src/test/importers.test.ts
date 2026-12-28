import { describe, expect, it } from "vitest";

import { classifyUpload } from "@/lib/importers";
import { parseAbc } from "@/lib/importers/abc";
import { decodeText } from "@/lib/importers/common";
import { parseJpwabc } from "@/lib/importers/jpwabc";
import { parseMidi } from "@/lib/importers/midi";
import { parseMusicXml } from "@/lib/importers/musicxml";
import { frequency, parsePitch } from "@/lib/music";
import { pitchOf, toPlayableNotes } from "@/lib/score";

const MUSICXML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <work><work-title>测试曲</work-title></work>
  <part-list><score-part id="P1"><part-name>Melody</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
      </attributes>
      <direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>88</per-minute></metronome></direction-type><sound tempo="88"/></direction>
      <harmony><root><root-step>C</root-step></root><kind>major</kind></harmony>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration><type>quarter</type><lyric number="1"><text>一</text></lyric></note>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>2</duration><type>quarter</type></note>
      <note><pitch><step>F</step><alter>1</alter><octave>4</octave></pitch><duration>4</duration><type>half</type><lyric number="1"><text>二</text></lyric></note>
    </measure>
  </part>
</score-partwise>`;

const ABC = `X:1
T:小测试
C:佚名
M:4/4
L:1/4
Q:1/4=100
K:C
"Am" C D E F | G A B c |]
w: 一 闪 一 闪 亮 晶 晶 晶
`;

function ascii(text: string): number[] {
  return Array.from(text).map((ch) => ch.charCodeAt(0) & 0x7f);
}

function vlq(value: number): number[] {
  const out = [value & 0x7f];
  let v = value >> 7;
  while (v > 0) {
    out.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return out;
}

function buildMidi(): ArrayBuffer {
  const tpq = 480;
  const ev: number[] = [];
  const push = (delta: number, bytes: number[]) => ev.push(...vlq(delta), ...bytes);

  // tempo 500000us => 120 bpm, 4/4, key C
  push(0, [0xff, 0x51, 0x03, 0x07, 0xa1, 0x20]);
  push(0, [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08]);
  push(0, [0xff, 0x59, 0x02, 0x00, 0x00]);
  push(0, [0xff, 0x03, ...vlq(6), ...ascii("Melody")]);

  // C4(60) quarter, D4(62) quarter, E4(64) half, with lyrics
  push(0, [0x90, 60, 100]);
  push(0, [0xff, 0x05, 2, ...ascii("Do")]);
  push(480, [0x80, 60, 0]);
  push(0, [0x90, 62, 100]);
  push(0, [0xff, 0x05, 2, ...ascii("Re")]);
  push(480, [0x80, 62, 0]);
  push(0, [0x90, 64, 100]);
  push(0, [0xff, 0x05, 2, ...ascii("Mi")]);
  push(960, [0x80, 64, 0]);
  push(0, [0xff, 0x2f, 0x00]);

  const track: number[] = [...ascii("MTrk"), 0, 0, 0, 0, ...ev];
  track[4] = (ev.length >> 24) & 0xff;
  track[5] = (ev.length >> 16) & 0xff;
  track[6] = (ev.length >> 8) & 0xff;
  track[7] = ev.length & 0xff;

  const header = [...ascii("MThd"), 0, 0, 0, 6, 0, 0, 0, 1, (tpq >> 8) & 0xff, tpq & 0xff];
  return new Uint8Array([...header, ...track]).buffer;
}

describe("importer: MusicXML", () => {
  it("reads title, tempo, chord, pitches, accidentals and lyrics", () => {
    const score = parseMusicXml(MUSICXML, "test.xml", "mx-1");
    expect(score.title).toBe("测试曲");
    expect(score.bpm).toBe(88);
    expect(score.timeSignature).toEqual([4, 4]);
    expect(score.measures).toHaveLength(1);
    const notes = score.measures[0]!.notes;
    expect(notes.map((n) => n.degree)).toEqual([1, 2, 4]);
    expect(notes.map((n) => n.beats)).toEqual([1, 1, 2]);
    expect(notes[2]!.accidental).toBe("#");
    expect(notes[0]!.lyric).toBe("一");
    expect(notes[2]!.lyric).toBe("二");
    expect(score.chords[0]).toMatchObject({ name: "C", measure: 0, beat: 0 });
    expect(pitchOf(notes[2]!)).toBe("F#4");
  });

  it("rejects invalid XML", () => {
    expect(() => parseMusicXml("<foo/>", "bad.xml", "mx-bad")).toThrow();
  });
});

describe("importer: ABC", () => {
  it("parses header, measures, chord symbol and lyrics", () => {
    const score = parseAbc(ABC, "twinkle.abc", "abc-1");
    expect(score.title).toBe("小测试");
    expect(score.artist).toBe("佚名");
    expect(score.bpm).toBe(100);
    expect(score.measures).toHaveLength(2);
    expect(score.measures[0]!.notes.map((n) => n.degree)).toEqual([1, 2, 3, 4]);
    expect(score.measures[1]!.notes.map((n) => n.degree)).toEqual([5, 6, 7, 1]);
    expect(score.measures[1]!.notes[3]!.octave).toBe(1);
    expect(score.measures[0]!.notes[0]!.lyric).toBe("一");
    expect(score.chords[0]).toMatchObject({ name: "Am", measure: 0 });
  });

  it("handles rests, accidentals and 6/8 meter", () => {
    const abc = "T:R\nM:6/8\nL:1/8\nK:G\nG A B ^c d e | z3 g3 |]\n";
    const score = parseAbc(abc, "r.abc", "abc-2");
    expect(score.keyOriginal).toBe("G");
    expect(score.timeSignature).toEqual([6, 8]);
    const first = score.measures[0]!.notes;
    // 1=G, so G is degree 1; B is 3; C# is 4#
    expect(first.map((n) => n.degree)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(first[3]!.accidental).toBe("#");
    const second = score.measures[1]!.notes;
    expect(second[0]!.rest).toBe(true);
    expect(second[0]!.beats).toBe(1.5);
    expect(second[1]!.degree).toBe(1);
    expect(second[1]!.octave).toBe(1);
    expect(second[1]!.beats).toBe(1.5);
  });
});

describe("importer: MIDI", () => {
  it("builds a score from a type-0 file with tempo, lyrics and measure splitting", () => {
    const score = parseMidi(buildMidi(), "melody.mid", "midi-1");
    expect(score.title).toBe("Melody");
    expect(score.bpm).toBe(120);
    expect(score.timeSignature).toEqual([4, 4]);
    const notes = score.measures.flatMap((m) => m.notes);
    expect(notes.map((n) => n.degree)).toEqual([1, 2, 3]);
    expect(notes.map((n) => n.beats)).toEqual([1, 1, 2]);
    expect(notes.map((n) => n.lyric)).toEqual(["Do", "Re", "Mi"]);
  });

  it("rejects non-MIDI data", () => {
    expect(() => parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]).buffer, "x.mid", "m")).toThrow();
  });
});

describe("importer: JPWABC", () => {
  const JPW = `// ************** JPW-ABC File Ver 1.0 (for JP-Word v5.50m) **************
.Title
Title={小星星}
WordsByAndMusicBy={传统}
KeyAndMeters={1=G,2/4}
Expression={♩=80}
.Voice
1 1 | 5 5 | 6 6 | 5- |
.Words
W1(@0,0):一 闪 一 闪
W2(@0,0):亮 晶 晶 晶
`;

  it("parses title, key/meter, notes and lyrics", () => {
    const score = parseJpwabc(JPW, "twinkle.jpwabc", "jpw-1");
    expect(score.title).toBe("小星星");
    expect(score.artist).toBe("传统");
    expect(score.keyOriginal).toBe("G");
    expect(score.timeSignature).toEqual([2, 4]);
    expect(score.bpm).toBe(80);
    expect(score.measures).toHaveLength(4);
    const notes = score.measures.flatMap((m) => m.notes);
    expect(notes.map((n) => n.degree)).toEqual([1, 1, 5, 5, 6, 6, 5]);
    expect(notes[6]!.beats).toBe(2);
    expect(notes[0]!.lyric).toBe("一");
    expect(notes[0]!.lyric2).toBe("亮");
  });

  it("supports ties, octaves and shortened notes", () => {
    const jpw = `.Title
Title={T}
KeyAndMeters={1=C,4/4}
.Voice
1 (1) 1_ 2' | 3_ 4 5 0 |
`;
    const score = parseJpwabc(jpw, "t.jpwabc", "jpw-2");
    const notes = score.measures[0]!.notes;
    expect(notes[0]!.tie).toBe(true);
    expect(notes[2]!.beats).toBe(0.5);
    expect(notes[3]!.octave).toBe(1);
    expect(score.measures[1]!.notes.some((n) => n.rest)).toBe(true);
  });

  it("decodes UTF-16LE BOM text", () => {
    const text = ".Title\nTitle={中文}\n";
    const bytes = new Uint8Array(2 + text.length * 2);
    bytes[0] = 0xff;
    bytes[1] = 0xfe;
    for (let i = 0; i < text.length; i++) {
      bytes[2 + i * 2] = text.charCodeAt(i) & 0xff;
      bytes[3 + i * 2] = text.charCodeAt(i) >> 8;
    }
    expect(decodeText(bytes.buffer)).toContain("Title={中文}");
  });
});

describe("importer helpers", () => {
  it("classifies uploads by extension", () => {
    expect(classifyUpload("a.xml")).toBe("musicxml");
    expect(classifyUpload("a.mxl")).toBe("musicxml");
    expect(classifyUpload("a.mid")).toBe("midi");
    expect(classifyUpload("a.abc")).toBe("abc");
    expect(classifyUpload("a.jpwabc")).toBe("jpwabc");
    expect(classifyUpload("a.gp5")).toBe("guitarpro");
    expect(classifyUpload("score.PDF")).toBe("pdf");
    expect(classifyUpload("scan.jpg")).toBe("image");
    expect(classifyUpload("a.txt")).toBe("unsupported");
  });

  it("plays accidentals and multi-digit octaves", () => {
    expect(parsePitch("F#4")).toEqual({ letter: "F", accidental: "#", octave: 4 });
    expect(frequency("A4")).toBeCloseTo(440, 5);
    expect(frequency("C#4")).toBeCloseTo(277.18, 1);
    expect(frequency("C-1")).toBeGreaterThan(0);
  });

  it("turns imported scores into playable notes with rests skipped", () => {
    const score = parseMusicXml(MUSICXML, "test.xml", "mx-2");
    const playable = toPlayableNotes(score);
    expect(playable.map((p) => p.pitch)).toEqual(["C4", "D4", "F#4"]);
  });
});