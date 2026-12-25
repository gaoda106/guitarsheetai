import { useCallback, useEffect, useRef, useState } from "react";

import { frequency, spokenName, type FlatNote, type LabelMode } from "@/lib/music";

export type PlaybackStatus = "idle" | "playing" | "paused";

interface Options {
  notes: FlatNote[];
  bpm: number;
  speed: number;
  readAloud: boolean;
  labelMode: LabelMode;
}

/** Steps through the notes one by one, playing a plucked tone for each. */
export function usePlayback({ notes, bpm, speed, readAloud, labelMode }: Options) {
  const [status, setStatus] = useState<PlaybackStatus>("idle");
  const [index, setIndex] = useState(-1);

  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const indexRef = useRef(-1);
  const live = useRef({ notes, bpm, speed, readAloud, labelMode });
  live.current = { notes, bpm, speed, readAloud, labelMode };

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  const silenceVoice = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  const pluck = (pitch: string, seconds: number, quiet: boolean) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    const peak = quiet ? 0.12 : 0.3;
    const length = Math.min(Math.max(seconds * 1.1, 0.35), 1.8);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    gain.connect(ctx.destination);

    const body = ctx.createOscillator();
    body.type = "triangle";
    body.frequency.value = frequency(pitch);
    body.connect(gain);

    const shimmer = ctx.createOscillator();
    const shimmerGain = ctx.createGain();
    shimmer.type = "sine";
    shimmer.frequency.value = frequency(pitch) * 2;
    shimmerGain.gain.value = 0.25;
    shimmer.connect(shimmerGain).connect(gain);

    for (const osc of [body, shimmer]) {
      osc.start(now);
      osc.stop(now + length + 0.05);
    }
  };

  const speak = (pitch: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const { speed: s, labelMode: mode } = live.current;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenName(pitch, mode));
    utterance.lang = "en-US";
    utterance.rate = Math.min(2, Math.max(0.8, 1.2 * s));
    window.speechSynthesis.speak(utterance);
  };

  const playFrom = useCallback((i: number) => {
    clearTimer();
    const { notes: list, bpm: tempo, speed: s, readAloud: aloud } = live.current;
    const note = list[i];
    if (!note) {
      indexRef.current = -1;
      setIndex(-1);
      setStatus("idle");
      return;
    }
    indexRef.current = i;
    setIndex(i);
    setStatus("playing");
    const seconds = (note.beats * 60) / (tempo * s);
    pluck(note.pitch, seconds, aloud);
    if (aloud) speak(note.pitch);
    timerRef.current = setTimeout(() => playFrom(i + 1), seconds * 1000);
  }, []);

  const ensureAudio = () => {
    if (!ctxRef.current) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) ctxRef.current = new Ctor();
    }
    void ctxRef.current?.resume();
  };

  const play = useCallback(() => {
    ensureAudio();
    playFrom(indexRef.current >= 0 ? indexRef.current : 0);
  }, [playFrom]);

  const pause = useCallback(() => {
    clearTimer();
    silenceVoice();
    setStatus((s) => (s === "playing" ? "paused" : s));
  }, []);

  const restart = useCallback(() => {
    ensureAudio();
    silenceVoice();
    playFrom(0);
  }, [playFrom]);

  const jumpTo = useCallback(
    (i: number) => {
      ensureAudio();
      playFrom(i);
    },
    [playFrom],
  );

  const stop = useCallback(() => {
    clearTimer();
    silenceVoice();
    indexRef.current = -1;
    setIndex(-1);
    setStatus("idle");
  }, []);

  useEffect(
    () => () => {
      clearTimer();
      silenceVoice();
      void ctxRef.current?.close();
    },
    [],
  );

  return { status, index, play, pause, restart, jumpTo, stop };
}
