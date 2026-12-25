import { useCallback, useEffect, useRef, useState } from "react";
import { spokenName, type LabelMode } from "@/lib/music";
import { measureStarts, totalBeats, type PlayableNote, type Score } from "@/lib/score";
import { TUNING } from "@/lib/chords";
export type PlaybackStatus = "idle" | "playing" | "paused";
interface Options {
  score: Score;
  notes: PlayableNote[];
  bpm: number;
  speed: number;
  readAloud: boolean;
  labelMode: LabelMode;
}
type Sound = {
  beat: number;
  beats: number;
  pitch: number;
  quiet?: boolean;
  delay?: number;
  read?: string;
};
function midi(pitch: string) {
  const match = /^([A-G])([#b]?)(-?\d+)$/.exec(pitch);
  const values: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  return match
    ? 12 * (Number(match[3]) + 1) +
        (values[match[1]!] ?? 0) +
        (match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0)
    : 60;
}
export function playbackSounds(score: Score, notes: PlayableNote[]): Sound[] {
  const sounds: Sound[] = [];
  const starts = measureStarts(score);
  for (const [i, n] of notes.entries())
    if (n.pitch && !n.tieStop) {
      let beats = n.beats,
        j = i;
      while (notes[j]?.tie && notes[j + 1]?.tieStop && notes[j + 1]?.pitch === n.pitch) {
        j++;
        beats += notes[j]!.beats;
      }
      sounds.push({ beat: n.absoluteBeat, beats, pitch: midi(n.pitch), read: n.pitch });
    }
  score.measures.forEach((m, i) => {
    for (const g of m.guitar ?? []) {
      const frets = [...g.frets].sort((a, b) =>
        g.stroke === "up" ? a.string - b.string : b.string - a.string,
      );
      for (const [j, f] of frets.entries())
        sounds.push({
          beat: starts[i]! + g.beat,
          beats: g.beats,
          pitch: (TUNING[f.string - 1] ?? 40) + f.fret + (score.capo ?? 0),
          quiet: true,
          delay: g.stroke ? j * 0.018 : 0,
        });
    }
  });
  return sounds.sort((a, b) => a.beat - b.beat);
}
export function usePlayback(options: Options) {
  const [status, setStatus] = useState<PlaybackStatus>("idle");
  const [index, setIndex] = useState(-1);
  const [beat, setBeat] = useState(-1);
  const live = useRef(options);
  live.current = options;
  const ctx = useRef<AudioContext | null>(null);
  const nodes = useRef(new Set<OscillatorNode>());
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const position = useRef(0),
    lastTime = useRef(0),
    sounds = useRef<Sound[]>([]),
    next = useRef(0);
  const silence = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    for (const node of nodes.current) {
      try {
        node.stop();
      } catch {
        /* already ended */
      }
    }
    nodes.current.clear();
    if (typeof window !== "undefined" && "speechSynthesis" in window)
      window.speechSynthesis.cancel();
  }, []);
  const pluck = useCallback((event: Sound) => {
    const audio = ctx.current;
    if (!audio) return;
    const now = audio.currentTime + (event.delay ?? 0);
    const length = Math.max(
      0.08,
      Math.min(3, (event.beats * 60) / (live.current.bpm * live.current.speed)),
    );
    const gain = audio.createGain();
    gain.connect(audio.destination);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(
      event.quiet ? 0.035 : live.current.readAloud ? 0.1 : 0.22,
      now + 0.012,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    const oscillator = audio.createOscillator();
    oscillator.type = "triangle";
    oscillator.frequency.value = 440 * Math.pow(2, (event.pitch - 69) / 12);
    oscillator.connect(gain);
    nodes.current.add(oscillator);
    oscillator.onended = () => {
      nodes.current.delete(oscillator);
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(now);
    oscillator.stop(now + length + 0.02);
    if (event.read && live.current.readAloud && "speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(
        spokenName(event.read, live.current.labelMode),
      );
      utterance.lang = "en-US";
      utterance.rate = Math.min(2, Math.max(0.8, 1.2 * live.current.speed));
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  }, []);
  const display = useCallback((pos: number) => {
    const list = live.current.notes;
    const active = list.find(
      (n) => n.absoluteBeat <= pos + 1e-6 && pos < n.absoluteBeat + n.beats - 1e-6,
    );
    setIndex(active?.index ?? -1);
    setBeat(pos);
  }, []);
  const stop = useCallback(() => {
    silence();
    position.current = 0;
    setIndex(-1);
    setBeat(-1);
    setStatus("idle");
  }, [silence]);
  const tick = useCallback(() => {
    const now = performance.now(),
      o = live.current;
    position.current += (((now - lastTime.current) / 1000) * o.bpm * o.speed) / 60;
    lastTime.current = now;
    if (position.current >= totalBeats(o.score) - 1e-6) {
      stop();
      return;
    }
    display(position.current);
    while (
      sounds.current[next.current] &&
      sounds.current[next.current]!.beat <= position.current + 1e-6
    ) {
      pluck(sounds.current[next.current]!);
      next.current++;
    }
  }, [display, pluck, stop]);
  const start = useCallback(
    (pos: number) => {
      silence();
      const o = live.current;
      if (!o.notes.length) return;
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!ctx.current && Ctor) ctx.current = new Ctor();
      void ctx.current?.resume();
      position.current = Math.max(0, Math.min(pos, totalBeats(o.score) - 0.001));
      sounds.current = playbackSounds(o.score, o.notes);
      next.current = sounds.current.findIndex((s) => s.beat >= position.current - 1e-6);
      if (next.current < 0) next.current = sounds.current.length;
      // Resume sustained notes after a mid-note pause, without replaying past strums.
      const sustained = sounds.current.find(
        (s) => !s.quiet && s.beat < position.current && s.beat + s.beats > position.current,
      );
      if (sustained)
        pluck({ ...sustained, beats: sustained.beat + sustained.beats - position.current });
      lastTime.current = performance.now();
      setStatus("playing");
      display(position.current);
      tick();
      timer.current = setInterval(tick, 20);
    },
    [silence, display, pluck, tick],
  );
  const play = useCallback(() => start(position.current), [start]);
  const pause = useCallback(() => {
    silence();
    setStatus((s) => (s === "playing" ? "paused" : s));
  }, [silence]);
  const restart = useCallback(() => start(0), [start]);
  const jumpTo = useCallback(
    (i: number) => {
      const n = live.current.notes[i];
      if (n) start(n.absoluteBeat);
    },
    [start],
  );
  useEffect(
    () => () => {
      silence();
      void ctx.current?.close();
      ctx.current = null;
    },
    [silence],
  );
  return { status, index, beat, play, pause, restart, jumpTo, jumpToBeat: start, stop };
}
