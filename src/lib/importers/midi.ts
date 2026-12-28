// Standard MIDI File (.mid / .midi) -> Score.
// Picks the most likely melody track, quantises it to a 16th-note grid,
// splits it at bar lines and maps pitches/MIDI lyrics onto numbered notation.

import type { Measure, Note, Score } from "@/lib/score";
import {
  buildScore,
  keyFromFifths,
  noteFromMidi,
  restNote,
  stripExtension,
  type ParsedKey,
} from "./common";

interface RawNote {
  midi: number;
  start: number;
  end: number;
  channel: number;
}

interface RawLyric {
  tick: number;
  text: string;
}

interface ParsedTrack {
  name: string;
  notes: RawNote[];
  lyrics: RawLyric[];
}

function decodeMidiText(data: Uint8Array): string {
  if (data.length >= 2 && data[0] === 0xff && data[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(data.subarray(2));
  }
  const utf8 = new TextDecoder("utf-8").decode(data);
  if (!utf8.includes("\uFFFD")) return utf8;
  try {
    return new TextDecoder("gb18030").decode(data);
  } catch {
    return utf8;
  }
}

export function parseMidi(buffer: ArrayBuffer, fileName: string, id: string): Score {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const tag = (off: number) =>
    String.fromCharCode(bytes[off] ?? 0, bytes[off + 1] ?? 0, bytes[off + 2] ?? 0, bytes[off + 3] ?? 0);

  if (bytes.length < 14 || tag(0) !== "MThd") {
    throw new Error("不是有效的 MIDI 文件（缺少 MThd 文件头）");
  }
  const headerLen = view.getUint32(4);
  const ntrks = view.getUint16(10);
  const division = view.getUint16(12);
  if ((division & 0x8000) !== 0) throw new Error("暂不支持 SMPTE 时间码的 MIDI 文件");
  const tpq = division || 480;

  let bpm = 96;
  let timeSignature: [number, number] = [4, 4];
  let key: ParsedKey = keyFromFifths(0, false);
  let sawKey = false;

  const tracks: ParsedTrack[] = [];
  let pos = 8 + headerLen;

  while (pos + 8 <= bytes.length) {
    const chunkType = tag(pos);
    const chunkLen = view.getUint32(pos + 4);
    if (chunkType !== "MTrk") {
      pos += 8 + chunkLen;
      continue;
    }
    const end = Math.min(bytes.length, pos + 8 + chunkLen);
    pos += 8;

    const name0 = "";
    let name = name0;
    const notes: RawNote[] = [];
    const lyrics: RawLyric[] = [];
    const active = new Map<string, { midi: number; start: number }[]>();
    let tick = 0;
    let running = 0;

    while (pos < end) {
      // Variable-length quantity delta time.
      let delta = 0;
      let b = 0;
      do {
        b = bytes[pos++] ?? 0;
        delta = (delta << 7) | (b & 0x7f);
      } while ((b & 0x80) !== 0 && pos < end);
      tick += delta;
      if (pos >= end) break;

      let status = bytes[pos]!;
      if ((status & 0x80) !== 0) {
        pos++;
        if (status < 0xf0) running = status;
      } else {
        status = running;
      }

      if (status === 0xff) {
        const type = bytes[pos++] ?? 0;
        let len = 0;
        do {
          b = bytes[pos++] ?? 0;
          len = (len << 7) | (b & 0x7f);
        } while ((b & 0x80) !== 0 && pos < end);
        const data = bytes.subarray(pos, pos + len);
        pos += len;
        if (type === 0x51 && len >= 3) {
          const us = ((data[0] ?? 0) << 16) | ((data[1] ?? 0) << 8) | (data[2] ?? 0);
          if (us > 0) bpm = Math.round(60000000 / us);
        } else if (type === 0x58 && len >= 2) {
          const nn = data[0] ?? 4;
          const dd = data[1] ?? 2;
          if (nn > 0 && dd >= 0 && dd <= 7) timeSignature = [nn, 1 << dd];
        } else if (type === 0x59 && len >= 1 && !sawKey) {
          const raw = data[0] ?? 0;
          const sf = raw > 127 ? raw - 256 : raw;
          const minor = len > 1 && data[1] === 1;
          key = keyFromFifths(sf, minor);
          sawKey = true;
        } else if (type === 0x03) {
          name = decodeMidiText(data).trim();
        } else if (type === 0x05 || type === 0x01) {
          if (type === 0x05) {
            const text = decodeMidiText(data).trim();
            if (text) lyrics.push({ tick, text });
          }
        } else if (type === 0x2f) {
          break;
        }
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        let len = 0;
        do {
          b = bytes[pos++] ?? 0;
          len = (len << 7) | (b & 0x7f);
        } while ((b & 0x80) !== 0 && pos < end);
        pos += len;
        continue;
      }
      if (status >= 0xf0) {
        if (status === 0xf2) pos += 2;
        else if (status === 0xf1 || status === 0xf3) pos += 1;
        continue;
      }

      const kind = status & 0xf0;
      const channel = status & 0x0f;
      let d1 = 0;
      let d2 = 0;
      if (kind === 0xc0 || kind === 0xd0) {
        d1 = bytes[pos++] ?? 0;
      } else {
        d1 = bytes[pos++] ?? 0;
        d2 = bytes[pos++] ?? 0;
      }

      if (kind === 0x90 && d2 > 0) {
        const k = `${channel}:${d1}`;
        const list = active.get(k) ?? [];
        list.push({ midi: d1, start: tick });
        active.set(k, list);
      } else if (kind === 0x80 || (kind === 0x90 && d2 === 0)) {
        const k = `${channel}:${d1}`;
        const list = active.get(k);
        if (list && list.length > 0) {
          const st = list.shift()!;
          notes.push({ midi: st.midi, start: st.start, end: tick, channel });
          if (list.length === 0) active.delete(k);
        }
      }
    }

    tracks.push({ name, notes, lyrics });
    pos = end;
  }

  if (tracks.length === 0) throw new Error("MIDI 文件里没有音轨");

  // Choose the melody track: lyrics and high average pitch are strong hints.
  let best: ParsedTrack | null = null;
  let bestScore = -Infinity;
  for (const tr of tracks) {
    const melodic = tr.notes.filter((n) => n.channel !== 9);
    if (melodic.length === 0) continue;
    const avg = melodic.reduce((s, n) => s + n.midi, 0) / melodic.length;
    const score = avg + (tr.lyrics.length > 0 ? 24 : 0) + Math.min(melodic.length, 200) * 0.02;
    if (score > bestScore) {
      bestScore = score;
      best = { ...tr, notes: melodic.sort((a, b) => a.start - b.start || b.midi - a.midi) };
    }
  }
  if (!best || best.notes.length === 0) throw new Error("MIDI 文件里没有找到旋律音符");

  const grid = tpq / 4; // 16th-note grid
  const quant = (t: number) => Math.round(t / grid) * grid;

  // One event per onset: keep the top note of simultaneous chords.
  const onsetMap = new Map<number, { start: number; end: number; midi: number }>();
  for (const n of best.notes) {
    const s = quant(n.start);
    let e = quant(n.end);
    if (e <= s) e = s + grid;
    const prev = onsetMap.get(s);
    if (!prev || n.midi > prev.midi) onsetMap.set(s, { start: s, end: e, midi: n.midi });
  }
  const events = Array.from(onsetMap.values()).sort((a, b) => a.start - b.start);

  // Assign lyrics to note onsets.
  const lyricByEvent = new Map<number, string>();
  const lyrics = best.lyrics.slice().sort((a, b) => a.tick - b.tick);
  let ei = 0;
  for (const ly of lyrics) {
    const lyTick = quant(ly.tick);
    let text = ly.text.replace(/[\r\n]+/g, " ").trim();
    if (!text || /^[\/\\_\s]+$/.test(text)) continue;
    text = text.replace(/[\\/]+$/g, "").trim();
    if (!text) continue;
    while (ei < events.length && events[ei]!.start < lyTick - grid * 0.75) ei++;
    if (ei < events.length && !lyricByEvent.has(ei)) {
      lyricByEvent.set(ei, text);
      ei++;
    }
  }

  const measureBeats = timeSignature[0] * (4 / timeSignature[1]);
  const measures: Measure[] = [];
  const ensure = (mi: number) => {
    while (measures.length <= mi) measures.push({ notes: [] });
    return measures[mi]!;
  };

  let globalBeat = 0;
  let lastNote: Note | null = null;

  const addRest = (beats: number) => {
    let left = beats;
    let guard = 0;
    while (left > 1e-6 && guard++ < 1000) {
      const mi = Math.floor((globalBeat + 1e-6) / measureBeats);
      const posIn = globalBeat - mi * measureBeats;
      const room = measureBeats - posIn || measureBeats;
      const take = Math.min(left, room);
      ensure(mi).notes.push(restNote(take));
      globalBeat += take;
      left -= take;
      lastNote = null;
    }
  };

  const addNote = (midi: number, beats: number, lyric: string | undefined) => {
    let left = beats;
    let first = true;
    let guard = 0;
    while (left > 1e-6 && guard++ < 1000) {
      const mi = Math.floor((globalBeat + 1e-6) / measureBeats);
      const posIn = globalBeat - mi * measureBeats;
      const room = measureBeats - posIn || measureBeats;
      const take = Math.min(left, room);
      const note = noteFromMidi(midi, take, key.tonicPc, key.flat, first ? lyric : undefined);
      if (!first && lastNote) lastNote.tie = true;
      ensure(mi).notes.push(note);
      globalBeat += take;
      left -= take;
      first = false;
      lastNote = note;
    }
  };

  events.forEach((ev, idx) => {
    const startBeat = ev.start / tpq;
    const endBeat = ev.end / tpq;
    const gap = startBeat - globalBeat;
    if (gap > 1e-6) addRest(gap);
    if (startBeat < globalBeat - 1e-6) {
      // Overlapping event (shouldn't happen after picking the top note); skip.
      return;
    }
    addNote(ev.midi, endBeat - startBeat, lyricByEvent.get(idx));
  });

  if (measures.length === 0) throw new Error("MIDI 文件里没有可播放的音符");

  return buildScore({
    id,
    title: best.name || stripExtension(fileName),
    artist: undefined,
    key,
    bpm,
    timeSignature,
    measures,
  });
}