import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Pause, Play, RotateCcw, Volume2 } from "lucide-react";

import { SheetMusic } from "@/components/SheetMusic";
import { UploadPanel } from "@/components/UploadPanel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { usePlayback } from "@/hooks/use-playback";
import { SONGS, flattenSong, noteLabel, type LabelMode } from "@/lib/music";
import { cn } from "@/lib/utils";

const DESCRIPTION =
  "Upload guitar sheet music, then follow an interactive staff with lyrics, note names and synced playback. Try the demo with a sample song.";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Guitar Sheet AI — interactive sheet music you can play along with" },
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
  const [songId, setSongId] = useState(SONGS[0]?.id ?? "");
  const [labelMode, setLabelMode] = useState<LabelMode>("letter");
  const [speed, setSpeed] = useState(1);
  const [readAloud, setReadAloud] = useState(false);

  const song = SONGS.find((s) => s.id === songId) ?? SONGS[0];
  const notes = useMemo(() => (song ? flattenSong(song) : []), [song]);
  const playback = usePlayback({ notes, bpm: song?.bpm ?? 96, speed, readAloud, labelMode });

  if (!song) return null;

  const playing = playback.status === "playing";
  const current = notes[playback.index];
  const playLabel = playing ? "Pause" : playback.status === "paused" ? "Resume" : "Play";

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo />
            <span className="truncate text-lg font-extrabold tracking-tight text-foreground">Guitar Sheet AI</span>
          </div>
          <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            Demo · sample songs
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Sheet music you can read, hear and follow.
          </h1>
          <p className="mt-3 text-base text-muted-foreground">
            See the staff with lyrics underneath, show note names, and play the melody while each note lights up.
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
          <UploadPanel />

          <section className="min-w-0 rounded-2xl border bg-card shadow-soft" aria-labelledby="sheet-title">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b p-5">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-widest text-primary/70">Sample song</p>
                <h2 id="sheet-title" className="mt-1 text-xl font-bold text-foreground">
                  {song.title}
                </h2>
                <p className="text-sm text-muted-foreground">{song.credit}</p>
              </div>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={song.id}
                aria-label="Choose a sample song"
                onValueChange={(v) => {
                  if (!v) return;
                  playback.stop();
                  setSongId(v);
                }}
              >
                {SONGS.map((s) => (
                  <ToggleGroupItem
                    key={s.id}
                    value={s.id}
                    className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {s.id === "twinkle" ? "Twinkle" : "Mary"}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>

            <div className="px-3 py-6 sm:px-6">
              <SheetMusic
                song={song}
                currentIndex={playback.index}
                labelMode={labelMode}
                onNoteClick={playback.jumpTo}
              />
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
                    <span className="sr-only sm:not-sr-only">Restart</span>
                  </Button>
                </div>

                <div
                  className={cn(
                    "flex h-11 min-w-20 flex-1 items-center sm:flex-none sm:min-w-28 justify-center gap-2 rounded-lg px-3 text-sm font-semibold",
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
                    "Ready"
                  )}
                </div>

                <div className="flex min-w-52 basis-full items-center gap-3 sm:basis-0 sm:flex-1">
                  <Label htmlFor="speed" className="shrink-0 text-sm font-semibold">
                    Speed
                  </Label>
                  <Slider
                    id="speed"
                    aria-label="Playback speed"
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
                  <span className="text-sm font-semibold text-foreground">Note names</span>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    size="sm"
                    value={labelMode}
                    aria-label="Note name style"
                    onValueChange={(v) => v && setLabelMode(v as LabelMode)}
                  >
                    {(
                      [
                        ["letter", "C4 D4 E4"],
                        ["solfege", "Do Re Mi"],
                        ["off", "Hide"],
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
                    Read note names aloud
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
