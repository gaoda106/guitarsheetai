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
import { SAKURASOU_INTRO, TWINKLE } from "@/data/scores";
import { noteLabel, type LabelMode } from "@/lib/music";
import { toPlayableNotes, type Score } from "@/lib/score";
import type { ScoreImportFormat } from "@/lib/importers";
import { cn } from "@/lib/utils";

const SCORES = [TWINKLE, SAKURASOU_INTRO];
const SCORE_LABELS: Record<string, string> = {
  twinkle: "小星星",
  "sakurasou-intro": "樱花草",
};

function scoreTabLabel(s: Score): string {
  const known = SCORE_LABELS[s.id];
  if (known) return known;
  return s.title.length > 10 ? `${s.title.slice(0, 9)}…` : s.title;
}

const DESCRIPTION =
  "上传或导入吉他乐谱后，跟随带和弦与歌词的互动谱面练琴：和弦指法图在上，六线谱用 × 标出拨弦位置，底部数字简谱可切换为 Do Re Mi，歌词与简谱逐字对齐，播放时同步高亮。可直接导入 MusicXML、MIDI、ABC、JPWABC 文件，图片与 PDF 可借助开源悦谱（Dolce）识谱后导入。";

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
      <ellipse cx="26" cy="43" rx="8" ry="6" transform="rotate(-22 26 43)" className="fill-primary-foreground" />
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
  const [scoreId, setScoreId] = useState(SCORES[0]?.id ?? "");
  const [importedScores, setImportedScores] = useState<Score[]>([]);
  const [labelMode, setLabelMode] = useState<LabelMode>("letter");
  const [speed, setSpeed] = useState(1);
  const [readAloud, setReadAloud] = useState(false);

  const scores = useMemo(() => [...importedScores, ...SCORES], [importedScores]);
  const score = scores.find((s) => s.id === scoreId) ?? scores[0];
  const isImported = score ? importedScores.some((s) => s.id === score.id) : false;
  const notes = useMemo(() => (score ? toPlayableNotes(score) : []), [score]);
  const playback = usePlayback({ notes, bpm: score?.bpm ?? 96, speed, readAloud, labelMode });

  // ScoreSheet 的音序号包含休止符，播放序号不含，这里换算一次
  const sheetIndex = useMemo(() => {
    if (!score) return -1;
    let flat = 0;
    let playable = -1;
    for (const m of score.measures) {
      for (const n of m.notes) {
        if (!n.rest) {
          playable += 1;
          if (playable === playback.index) return flat;
        }
        flat += 1;
      }
    }
    return -1;
  }, [score, playback.index]);

  if (!score) return null;

  const handleImported = (next: Score, _format: ScoreImportFormat) => {
    playback.stop();
    setImportedScores((prev) => [next, ...prev.filter((s) => s.id !== next.id)].slice(0, 8));
    setScoreId(next.id);
  };

  const playing = playback.status === "playing";
  const current = notes[playback.index];
  const playLabel = playing ? "暂停" : playback.status === "paused" ? "继续" : "播放";

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo />
            <span className="truncate text-lg font-extrabold tracking-tight text-foreground">Guitar Sheet AI</span>
          </div>
          <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            {importedScores.length > 0 ? `已导入 ${importedScores.length} 首` : "支持导入乐谱 · 示例体验"}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            能看、能听、能跟弹的乐谱
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            和弦指法图在上，六线谱用 × 标出拨弦位置与节奏；底部第一行是曲调简谱（数字 / Do Re Mi 可切换），第二行歌词逐字对齐；播放时简谱、六线谱、和弦同步高亮。导入 MusicXML / MIDI / ABC / JPWABC 即可生成互动谱，图片和 PDF 可先用悦谱识谱再导入。
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
          <UploadPanel onImported={handleImported} />

          <section className="min-w-0 rounded-2xl border bg-card shadow-soft" aria-label="乐谱">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-primary/70">
                {isImported ? "导入曲目" : "曲目"}
              </p>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={score.id}
                aria-label="选择曲目"
                className="flex-wrap"
                onValueChange={(v) => {
                  if (!v) return;
                  playback.stop();
                  setScoreId(v);
                }}
              >
                {scores.map((s) => (
                  <ToggleGroupItem
                    key={s.id}
                    value={s.id}
                    title={s.title}
                    className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {scoreTabLabel(s)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            <div className="px-3 py-4 sm:px-6">
              <ScoreSheet score={score} currentIndex={sheetIndex} onNoteClick={playback.jumpTo} />
            </div>

            <div className="sticky bottom-0 border-t bg-card/95 p-4 backdrop-blur-sm sm:p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-3 sm:gap-x-6">
                <div className="flex items-center gap-2">
                  <Button size="lg" onClick={playing ? playback.pause : playback.play} className="min-w-28 sm:min-w-32">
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
                    "flex h-11 min-w-20 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold sm:min-w-28 sm:flex-none",
                    current ? "bg-highlight text-highlight-foreground" : "bg-secondary text-muted-foreground",
                  )}
                  aria-live="off"
                  data-testid="now-playing"
                >
                  {current ? (
                    <>
                      <span>{noteLabel(current.pitch, labelMode === "off" ? "letter" : labelMode)}</span>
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
                  <Label htmlFor="read-aloud" className="flex items-center gap-1.5 text-sm font-semibold">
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
