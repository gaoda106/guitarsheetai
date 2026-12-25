import { useEffect, useMemo, useRef, useState } from "react";
import { ChordDiagram } from "@/components/ChordDiagram";
import { getChord } from "@/lib/chords";
import {
  activeChord,
  measureLength,
  measureStarts,
  toPlayableNotes,
  type GuitarEvent,
  type PlayableNote,
  type Score,
} from "@/lib/score";
import { noteLabel, type LabelMode } from "@/lib/music";

const LEFT = 38,
  CHORD_H = 99,
  TAB_TOP = 130,
  STRING_GAP = 11,
  JIANPU_Y = 228,
  LYRIC_Y = 272;
const xPad = 42,
  endPad = 27;
type Position = { beat: number; x: number };
interface Layout {
  measure: number;
  width: number;
  positions: Position[];
  length: number;
}
const at = (layout: Layout, beat: number) => {
  const exact = layout.positions.find((p) => Math.abs(p.beat - beat) < 1e-5);
  if (exact) return exact.x;
  const next = layout.positions.findIndex((p) => p.beat > beat);
  if (next < 1) return next === 0 ? layout.positions[0]!.x : layout.width - endPad;
  const a = layout.positions[next - 1]!,
    b = layout.positions[next]!;
  return a.x + ((b.x - a.x) * (beat - a.beat)) / (b.beat - a.beat);
};
function layoutFor(score: Score, i: number, notes: PlayableNote[]): Layout {
  const length = Math.max(0.25, measureLength(score, i));
  const chords = score.chords.filter((c) => c.measure === i);
  const m = score.measures[i]!;
  const points = [
    ...new Set([
      0,
      ...notes.map((n) => n.beatStart),
      ...chords.map((c) => c.beat),
      ...(m.guitar ?? []).map((g) => g.beat),
      length,
    ]),
  ].sort((a, b) => a - b);
  let x = xPad,
    lastChordX = -Infinity;
  const positions: Position[] = [];
  for (const [j, beat] of points.entries()) {
    if (j) {
      const prev = points[j - 1]!;
      const prevNote = notes.find((n) => n.beatStart === prev),
        note = notes.find((n) => n.beatStart === beat);
      const lyricSpace =
        Math.max(prevNote?.lyric?.length ?? 0, prevNote?.lyric2?.length ?? 0) * 7 +
        Math.max(note?.lyric?.length ?? 0, note?.lyric2?.length ?? 0) * 7 +
        8;
      x += Math.max(23, (beat - prev) * 39, lyricSpace);
    }
    if (chords.some((c) => Math.abs(c.beat - beat) < 1e-5)) {
      x = Math.max(x, lastChordX + 80);
      lastChordX = x;
    }
    positions.push({ beat, x });
  }
  return { measure: i, positions, length, width: Math.max(190, x + endPad) };
}
interface Props {
  score: Score;
  currentIndex?: number;
  currentBeat?: number;
  labelMode?: LabelMode;
  onNoteClick?: (index: number) => void;
  onBeatClick?: (beat: number) => void;
}
export function ScoreSheet({
  score,
  currentIndex = -1,
  currentBeat = -1,
  labelMode = "off",
  onNoteClick,
  onBeatClick,
}: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(820);
  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    const update = () => setWidth(node.clientWidth || 820);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  const notes = useMemo(() => toPlayableNotes(score), [score]);
  const starts = useMemo(() => measureStarts(score), [score]);
  const layouts = useMemo(
    () =>
      score.measures.map((_, i) =>
        layoutFor(
          score,
          i,
          notes.filter((n) => n.measure === i),
        ),
      ),
    [score, notes],
  );
  const rows = useMemo(() => {
    const result: Layout[][] = [];
    let row: Layout[] = [],
      sum = LEFT;
    for (const l of layouts) {
      if (row.length && (sum + l.width > Math.max(680, width) || row.length >= 4)) {
        result.push(row);
        row = [];
        sum = LEFT;
      }
      row.push(l);
      sum += l.width;
    }
    if (row.length) result.push(row);
    return result;
  }, [layouts, width]);
  const activeMeasure =
    currentBeat < 0
      ? notes[currentIndex]?.measure
      : starts.filter((b) => b <= currentBeat + 1e-6).length - 1;
  const beatInMeasure =
    currentBeat < 0
      ? (notes[currentIndex]?.beatStart ?? -1)
      : currentBeat - (starts[activeMeasure ?? -1] ?? 0);
  const chord =
    activeMeasure !== undefined && activeMeasure >= 0
      ? activeChord(score, activeMeasure, beatInMeasure)
      : undefined;
  const hasVerse2 = notes.some((n) => n.lyric2);
  const height = LYRIC_Y + (hasVerse2 ? 49 : 26) + (labelMode !== "off" ? 18 : 0);
  return (
    <div data-testid="sheet">
      <div className="mb-5 border-b pb-4">
        <h3 className="text-center font-serif text-2xl font-bold text-foreground">{score.title}</h3>
        {score.artist && (
          <p className="mt-1 text-center text-sm text-muted-foreground">{score.artist}</p>
        )}
        <div className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-medium">
          <span>原调：{score.keyOriginal}</span>
          <span>选调：{score.keyPlay}</span>
          <span>拍号：{score.timeSignature.join("/")}</span>
          <span>♩ = {Math.round(score.bpm)}</span>
          <span>变调夹：{score.capo ?? 0} 品</span>
        </div>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          {score.arrangement === "generated"
            ? "吉他 TAB 为自动练习编配（非原谱）"
            : score.arrangement === "mixed"
              ? "原谱 TAB 与自动编配混合，需核对"
              : "吉他 TAB 来自识别/原始谱面"}
        </p>
      </div>
      {!!score.warnings?.length && (
        <details className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          <summary className="cursor-pointer font-semibold">
            识谱核对提示（{score.warnings.length}）
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {score.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </details>
      )}
      <p className="mb-2 text-xs text-muted-foreground sm:hidden">
        左右滑动查看完整谱面 · 点击音符从此处播放
      </p>
      <div ref={viewport} className="max-w-full overflow-x-auto pb-3" data-testid="score-scroll">
        {rows.map((row, ri) => {
          const systemW = LEFT + row.reduce((sum, m) => sum + m.width, 0) + 4;
          let offset = LEFT;
          return (
            <svg
              key={ri}
              width={systemW}
              height={height}
              viewBox={`0 0 ${systemW} ${height}`}
              className="mb-4 block max-w-none"
              role="group"
              aria-label={`第 ${ri + 1} 行弹唱谱`}
            >
              <g fontSize={10} className="fill-muted-foreground">
                <text x={0} y={15}>
                  和弦
                </text>
                <text x={0} y={CHORD_H + 13}>
                  节奏
                </text>
                <text x={0} y={JIANPU_Y}>
                  简谱
                </text>
                <text x={0} y={LYRIC_Y}>
                  歌词
                </text>
                {["e", "B", "G", "D", "A", "E"].map((s, i) => (
                  <text key={i} x={13} y={TAB_TOP + i * STRING_GAP + 4}>
                    {s}
                  </text>
                ))}
              </g>
              {Array.from({ length: 6 }, (_, i) => (
                <line
                  key={i}
                  x1={LEFT}
                  x2={systemW - 4}
                  y1={TAB_TOP + i * STRING_GAP}
                  y2={TAB_TOP + i * STRING_GAP}
                  className="stroke-staff"
                  strokeWidth={0.85}
                />
              ))}
              {row.map((layout, li) => {
                const mi = layout.measure,
                  start = offset;
                offset += layout.width;
                const m = score.measures[mi]!,
                  inMeasure = notes.filter((n) => n.measure === mi);
                const marks = score.chords.filter(
                  (c) => c.measure === mi && c.beat < layout.length + 1e-6,
                );
                // Repeat an inherited chord at the first measure of each system.
                const inherited = activeChord(score, mi, 0);
                const display =
                  marks.some((c) => c.beat === 0) || li !== 0 || !inherited
                    ? marks
                    : [{ ...inherited, measure: mi, beat: 0 }, ...marks];
                const currentGuitar =
                  activeMeasure === mi
                    ? [...(m.guitar ?? [])]
                        .reverse()
                        .find(
                          (g) =>
                            g.beat <= beatInMeasure + 1e-6 &&
                            beatInMeasure < g.beat + g.beats - 1e-6,
                        )
                    : undefined;
                return (
                  <g key={mi} data-measure={mi}>
                    <text
                      x={start + 4}
                      y={CHORD_H + 12}
                      fontSize={9}
                      className="fill-muted-foreground"
                    >
                      {mi + 1}
                    </text>
                    {m.timeSignature && (
                      <text
                        x={start + 7}
                        y={JIANPU_Y - 20}
                        fontSize={10}
                        className="fill-muted-foreground"
                      >
                        {m.timeSignature.join("/")}
                      </text>
                    )}
                    {m.key && (
                      <text
                        x={start + 7}
                        y={JIANPU_Y - 8}
                        fontSize={10}
                        className="fill-muted-foreground"
                      >
                        1={m.key}
                      </text>
                    )}
                    <line
                      x1={start}
                      x2={start}
                      y1={TAB_TOP}
                      y2={TAB_TOP + 5 * STRING_GAP}
                      className="stroke-staff"
                      strokeWidth={1.2}
                    />
                    <line
                      x1={start}
                      x2={start}
                      y1={JIANPU_Y - 19}
                      y2={JIANPU_Y + 13}
                      className="stroke-staff"
                      strokeWidth={1}
                    />
                    {display.map((c, k) => {
                      const x = start + at(layout, c.beat);
                      const shape = getChord(c.name);
                      const isActive =
                        !!chord &&
                        chord.name === c.name &&
                        ((chord.measure === c.measure && chord.beat === c.beat) ||
                          (li === 0 &&
                            c.beat === 0 &&
                            activeMeasure === mi &&
                            inherited === chord));
                      return (
                        <g
                          key={k}
                          transform={`translate(${x - 37},0)`}
                          onClick={() => onBeatClick?.(starts[mi]! + c.beat)}
                          className="cursor-pointer"
                        >
                          {shape ? (
                            <ChordDiagram shape={shape} active={isActive} />
                          ) : (
                            <g data-chord={c.name} data-active={isActive}>
                              <rect
                                width={74}
                                height={88}
                                rx={6}
                                className={isActive ? "fill-highlight" : "fill-secondary"}
                              />
                              <text
                                x={37}
                                y={17}
                                textAnchor="middle"
                                fontSize={12}
                                className="fill-foreground"
                              >
                                {c.name}
                              </text>
                              <text
                                x={37}
                                y={45}
                                textAnchor="middle"
                                fontSize={10}
                                className="fill-muted-foreground"
                              >
                                指法待核
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}
                    {(m.guitar ?? []).map((g, i) => (
                      <TabGlyph
                        key={i}
                        event={g}
                        x={start + at(layout, g.beat)}
                        active={g === currentGuitar}
                        onClick={() => onBeatClick?.(starts[mi]! + g.beat)}
                      />
                    ))}
                    {inMeasure.map((n, i) => {
                      const x = start + at(layout, n.beatStart);
                      const nx = start + at(layout, n.beatStart + n.beats);
                      const next = inMeasure[i + 1];
                      const tieEnd = next
                        ? start + at(layout, next.beatStart)
                        : start + layout.width - 6;
                      return (
                        <JianpuGlyph
                          key={n.index}
                          note={n}
                          x={x}
                          endX={nx}
                          tieEnd={tieEnd}
                          active={n.index === currentIndex}
                          labelMode={labelMode}
                          verse2={hasVerse2}
                          onClick={() => onNoteClick?.(n.index)}
                        />
                      );
                    })}
                  </g>
                );
              })}
              <line
                x1={systemW - 4}
                x2={systemW - 4}
                y1={TAB_TOP}
                y2={TAB_TOP + 5 * STRING_GAP}
                className="stroke-staff"
                strokeWidth={ri === rows.length - 1 ? 3 : 1.2}
              />
              <line
                x1={systemW - 4}
                x2={systemW - 4}
                y1={JIANPU_Y - 19}
                y2={JIANPU_Y + 13}
                className="stroke-staff"
                strokeWidth={ri === rows.length - 1 ? 3 : 1.2}
              />
            </svg>
          );
        })}
      </div>
    </div>
  );
}
function TabGlyph({
  event,
  x,
  active,
  onClick,
}: {
  event: GuitarEvent;
  x: number;
  active: boolean;
  onClick: () => void;
}) {
  const color = active
    ? "fill-highlight-strong stroke-highlight-strong"
    : "fill-staff stroke-staff";
  return (
    <g onClick={onClick} className="cursor-pointer" data-tab-beat={event.beat} data-active={active}>
      {active && (
        <rect
          x={x - 12}
          y={CHORD_H + 4}
          width={24}
          height={100}
          rx={4}
          className="fill-highlight"
          opacity={0.6}
        />
      )}
      <rect x={x - 11} y={CHORD_H} width={22} height={105} fill="transparent" />
      {event.stroke && (
        <text
          x={x}
          y={TAB_TOP - 12}
          textAnchor="middle"
          fontSize={22}
          fontWeight={700}
          className={active ? "fill-highlight-strong" : "fill-staff"}
        >
          {event.stroke === "down" ? "↓" : "↑"}
        </text>
      )}
      {event.frets.map((f, i) => (
        <g key={i}>
          <rect
            x={x - 7}
            y={TAB_TOP + (f.string - 1) * STRING_GAP - 6}
            width={14}
            height={12}
            rx={2}
            className={active ? "fill-highlight" : "fill-card"}
          />
          <text
            x={x}
            y={TAB_TOP + (f.string - 1) * STRING_GAP + 4}
            fontSize={11}
            textAnchor="middle"
            fontWeight={600}
            className={color}
            strokeWidth={0.12}
          >
            {f.fret}
          </text>
        </g>
      ))}
      <line
        x1={x}
        x2={x}
        y1={TAB_TOP + 5 * STRING_GAP + 6}
        y2={TAB_TOP + 5 * STRING_GAP + 16}
        className={color}
        strokeWidth={1}
      />
      {event.beats < 1 && (
        <line
          x1={x}
          x2={x + 8}
          y1={TAB_TOP + 5 * STRING_GAP + 16}
          y2={TAB_TOP + 5 * STRING_GAP + 16}
          className={color}
          strokeWidth={1.4}
        />
      )}
    </g>
  );
}
function JianpuGlyph({
  note,
  x,
  endX,
  tieEnd,
  active,
  labelMode,
  verse2,
  onClick,
}: {
  note: PlayableNote;
  x: number;
  endX: number;
  tieEnd: number;
  active: boolean;
  labelMode: LabelMode;
  verse2: boolean;
  onClick: () => void;
}) {
  const ink = active ? "fill-highlight-strong" : "fill-staff";
  const underline = note.underline ?? (note.beats <= 0.25 ? 2 : note.beats <= 0.5 ? 1 : 0);
  const extensions = note.extensions ?? Math.max(0, Math.floor(note.beats) - 1);
  const dotCount = note.dots ?? (note.dotted ? 1 : 0);
  const label = note.pitch ? noteLabel(note.pitch, labelMode) : "";
  const lyricWidth = Math.max(
    26,
    (note.lyric?.length ?? 0) * 15 + 8,
    (note.lyric2?.length ?? 0) * 15 + 8,
  );
  return (
    <g
      data-testid={`note-${note.index}`}
      data-active={active}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`${note.rest ? "休止" : note.rhythm ? "节奏" : (note.pitch ?? note.degree)} ${note.lyric ?? ""}`}
      className="cursor-pointer"
    >
      <rect x={x - 13} y={JIANPU_Y - 30} width={26} height={90} fill="transparent" />
      {active && (
        <>
          <rect
            x={x - 13}
            y={JIANPU_Y - 22}
            width={26}
            height={42}
            rx={5}
            className="fill-highlight"
          />
          <rect
            x={x - lyricWidth / 2}
            y={LYRIC_Y - 17}
            width={lyricWidth}
            height={verse2 ? 48 : 25}
            rx={6}
            className="fill-highlight"
          />
        </>
      )}
      {note.uncertain && <circle cx={x + 13} cy={JIANPU_Y - 15} r={3} fill="#d97706" />}
      <text
        x={x}
        y={JIANPU_Y}
        fontSize={19}
        fontWeight={active ? 800 : 600}
        textAnchor="middle"
        className={ink}
      >
        {note.rest ? "0" : note.rhythm ? "×" : note.degree}
      </text>
      {note.accidental && !note.rest && (
        <text x={x - 13} y={JIANPU_Y} fontSize={12} className={ink}>
          {note.accidental === "natural" ? "♮" : note.accidental === "b" ? "♭" : "♯"}
        </text>
      )}
      {!note.rest &&
        Array.from({ length: Math.min(4, Math.abs(note.octave ?? 0)) }, (_, i) => (
          <circle
            key={i}
            cx={x}
            cy={
              (note.octave ?? 0) > 0 ? JIANPU_Y - 23 - i * 5 : JIANPU_Y + 7 + underline * 3 + i * 5
            }
            r={1.7}
            className={ink}
          />
        ))}
      {Array.from({ length: Math.min(3, underline) }, (_, i) => (
        <line
          key={i}
          x1={x - 6}
          x2={x + 6}
          y1={JIANPU_Y + 3 + i * 3}
          y2={JIANPU_Y + 3 + i * 3}
          className="stroke-staff"
          strokeWidth={1.15}
        />
      ))}
      {Array.from({ length: Math.min(dotCount, 3) }, (_, i) => (
        <circle key={i} cx={x + 11 + i * 5} cy={JIANPU_Y - 6} r={1.65} className={ink} />
      ))}
      {Array.from({ length: Math.min(extensions, 16) }, (_, i) => {
        const dx = x + ((endX - x) * (i + 1)) / (extensions + 1);
        return (
          <text key={i} x={dx} y={JIANPU_Y} textAnchor="middle" fontSize={17} className={ink}>
            —
          </text>
        );
      })}
      {note.tie && (
        <path
          d={`M ${x + 4} ${JIANPU_Y - 19} Q ${(x + tieEnd) / 2} ${JIANPU_Y - 33} ${tieEnd - 3} ${JIANPU_Y - 19}`}
          fill="none"
          className="stroke-staff"
          strokeWidth={1.1}
        />
      )}
      <text
        x={x}
        y={LYRIC_Y}
        fontSize={16}
        fontWeight={active ? 700 : 500}
        textAnchor="middle"
        className={active ? "fill-highlight-foreground" : "fill-foreground"}
      >
        {note.lyric}
      </text>
      {verse2 && (
        <text
          x={x}
          y={LYRIC_Y + 23}
          fontSize={15}
          textAnchor="middle"
          className={active ? "fill-highlight-foreground" : "fill-foreground"}
        >
          {note.lyric2}
        </text>
      )}
      {label && (
        <text
          x={x}
          y={LYRIC_Y + (verse2 ? 45 : 24)}
          fontSize={10}
          textAnchor="middle"
          className="fill-muted-foreground"
        >
          {label}
        </text>
      )}
    </g>
  );
}
