import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Pause, Play, RotateCcw, Volume2 } from "lucide-react";

import { ScoreSheet } from "@/components/ScoreSheet";
import { UploadPanel } from "@/components/UploadPanel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { usePlayback } from "@/hooks/use-playback";
import { noteLabel, type LabelMode } from "@/lib/music";
import { SAMPLE_SCORES } from "@/lib/samples";
import { toPlayableNotes, type Score } from "@/lib/score";
import { cn } from "@/lib/utils";

const DESCRIPTION =
  "上传吉他乐谱图片或 PDF，本地识谱并生成和弦图、六线谱、数字简谱与逐音对齐歌词，支持同步播放。";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Guitar Sheet AI — 能看、能听、能跟弹的乐谱" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Guitar Sheet AI" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Logo() {
  return (
    <svg viewBox="0 0 64 64" className="size-9 shrink-0" aria-hidden>
      <rect width="64" height="64" rx="14" className="fill-primary" />
      <g className="stroke-primary-foreground" strokeOpacity={0.35} strokeWidth={2}>
        <path d="M12 22h40M12 32h40M12 42h40" />
      </g>
      <ellipse
        cx="26"
        cy="43"
        rx="8"
        ry="6"
        transform="rotate(-22 26 43)"
        className="fill-primary-foreground"
      />
      <path
        d="M33 41V15l11 4v8l-8-3"
        fill="none"
        className="stroke-primary-foreground"
        strokeWidth={3.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Index() {
  const [songId, setSongId] = useState(SAMPLE_SCORES[0]?.id ?? "");
  const [recognized, setRecognized] = useState<Score | null>(null);
  const [labelMode, setLabelMode] = useState<LabelMode>("off");
  const [speed, setSpeed] = useState(1);
  const [readAloud, setReadAloud] = useState(false);

  const song = recognized ?? SAMPLE_SCORES.find((s) => s.id === songId) ?? SAMPLE_SCORES[0]!;
  const notes = useMemo(() => toPlayableNotes(song), [song]);
  const playback = usePlayback({ score: song, notes, bpm: song.bpm, speed, readAloud, labelMode });

  if (!song) return null;

  const playing = playback.status === "playing";
  const current = notes[playback.index];
  const playLabel = playing ? "暂停" : playback.status === "paused" ? "继续" : "播放";

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo />
            <span className="truncate text-lg font-extrabold tracking-tight text-foreground">
              Guitar Sheet AI
            </span>
          </div>
          <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            本地智能识谱
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            能看、能听、能跟弹的乐谱
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            上传图片或 PDF，和弦、吉他六线谱、数字简谱与歌词同步展示，跟着高亮练习弹唱。
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
          <UploadPanel
            onRecognized={(score) => {
              playback.stop();
              setRecognized(score);
            }}
            onClear={() => {
              playback.stop();
              setRecognized(null);
            }}
          />

          <section
            className="min-w-0 rounded-2xl border bg-card shadow-soft"
            aria-labelledby="sheet-title"
          >
            <div className="flex flex-wrap items-end justify-between gap-4 border-b p-5">
              <div className="min-w-0">
                <h2 id="sheet-title" className="text-base font-bold text-foreground">
                  {recognized ? "识谱结果" : "示例曲目"}
                </h2>
              </div>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={recognized ? "" : song.id}
                aria-label="选择示例曲目"
                onValueChange={(v) => {
                  if (!v) return;
                  playback.stop();
                  setRecognized(null);
                  setSongId(v);
                }}
              >
                {SAMPLE_SCORES.map((s) => (
                  <ToggleGroupItem
                    key={s.id}
                    value={s.id}
                    className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {s.id === "twinkle" ? "小星星" : "小羊羔"}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            <div className="sticky top-0 z-10 border-b bg-card/95 p-4 backdrop-blur-sm sm:p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-3 sm:gap-x-6">
                <div className="flex items-center gap-2">
                  <Button
                    size="lg"
                    onClick={playing ? playback.pause : playback.play}
                    className="min-w-28 sm:min-w-32"
                  >
                    {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
                    {playLabel}
                  </Button>
                  <Button size="lg" variant="outline" onClick={playback.restart}>
                    <RotateCcw className="size-4" />
                    <span className="sr-only sm:not-sr-only">重来</span>
                  </Button>
                </div>

                <div
                  className={cn(
                    "flex h-11 min-w-20 flex-1 items-center sm:flex-none sm:min-w-28 justify-center gap-2 rounded-lg px-3 text-sm font-semibold",
                    current
                      ? "bg-highlight text-highlight-foreground"
                      : "bg-secondary text-muted-foreground",
                  )}
                  aria-live="off"
                  data-testid="now-playing"
                >
                  {current ? (
                    <>
                      <span>
                        {current.pitch
                          ? noteLabel(current.pitch, labelMode === "off" ? "letter" : labelMode)
                          : current.rest
                            ? "休止"
                            : "节奏"}
                      </span>
                      <span className="font-serif font-medium">{current.lyric}</span>
                    </>
                  ) : (
                    "就绪"
                  )}
                </div>

                <div className="flex min-w-52 basis-full items-center gap-3 sm:basis-0 sm:flex-1">
                  <Label htmlFor="speed" className="shrink-0 text-sm font-semibold">
                    速度
                  </Label>
                  <Slider
                    id="speed"
                    aria-label="播放速度"
                    min={0.5}
                    max={1.5}
                    step={0.25}
                    value={[speed]}
                    onValueChange={(v) => setSpeed(v[0] ?? 1)}
                  />
                  <span className="w-12 shrink-0 text-right text-sm font-semibold tabular-nums text-foreground">
                    {speed.toFixed(2).replace(/0$/, "")}×
                  </span>
                </div>
              </div>
            </div>

            <div className="px-3 py-6 sm:px-6">
              <ScoreSheet
                score={song}
                currentIndex={playback.index}
                currentBeat={playback.beat}
                onBeatClick={playback.jumpToBeat}
                labelMode={labelMode}
                onNoteClick={playback.jumpTo}
              />
            </div>

            <div className="rounded-b-2xl border-t p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-foreground">音名</span>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    size="sm"
                    value={labelMode}
                    aria-label="音名显示方式"
                    onValueChange={(v) => v && setLabelMode(v as LabelMode)}
                  >
                    {(
                      [
                        ["letter", "C4 D4 E4"],
                        ["solfege", "Do Re Mi"],
                        ["off", "隐藏"],
                      ] as const
                    ).map(([value, text]) => (
                      <ToggleGroupItem
                        key={value}
                        value={value}
                        className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                      >
                        {text}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </div>
                <div className="flex items-center gap-2.5">
                  <Switch id="read-aloud" checked={readAloud} onCheckedChange={setReadAloud} />
                  <Label
                    htmlFor="read-aloud"
                    className="flex items-center gap-1.5 text-sm font-semibold"
                  >
                    <Volume2 className="size-4 text-primary" />
                    朗读音名
                  </Label>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
