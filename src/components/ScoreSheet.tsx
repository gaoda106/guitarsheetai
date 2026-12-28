import { useMemo, useState } from "react";

import { ChordDiagram } from "@/components/ChordDiagram";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { getChord } from "@/lib/chords";
import type { Note, Score, TabEvent } from "@/lib/score";
import {
  beamGroups,
  buildScoreTab,
  chordAt,
  measureBeats,
  STRING_LABELS,
} from "@/lib/tab";

const MEASURE_W = 170;
const PER_ROW = 4;
const LEFT_IN = 26;
const PAD_X = 16;

const H_CHORD = 94;
const H_TAB = 86;
const H_JIANPU = 64;
const H_LYRIC = 26;

const TAB_LINES_TOP = 10;
const TAB_GAP = 10;
const TAB_STAFF_H = TAB_GAP * 5;
const JIANPU_BASE = 38;

const SOLFEGE = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"] as const;

type JianpuMode = "number" | "solfege";

interface Placed {
  note: Note;
  index: number;
  measure: number;
  noteIndex: number;
  beatStart: number;
}

interface Props {
  score: Score;
  currentIndex?: number;
  onNoteClick?: (index: number) => void;
}

function place(score: Score): Placed[] {
  const out: Placed[] = [];
  score.measures.forEach((m, mi) => {
    let beat = 0;
    m.notes.forEach((n, ni) => {
      out.push({ note: n, index: out.length, measure: mi, noteIndex: ni, beatStart: beat });
      beat += n.beats;
    });
  });
  return out;
}

function lyricFontSize(text: string): number {
  if (text.length <= 1) return 13;
  return Math.max(9, 13 - (text.length - 1) * 1.3);
}

export function ScoreSheet({ score, currentIndex = -1, onNoteClick }: Props) {
  const [jianpuMode, setJianpuMode] = useState<JianpuMode>("number");
  const placed = useMemo(() => place(score), [score]);
  const tabs = useMemo(() => buildScoreTab(score), [score]);
  const [num, den] = score.timeSignature;
  const totalBeats = measureBeats(score.timeSignature);
  const verseCount = useMemo(
    () => (score.measures.some((m) => m.notes.some((n) => n.lyric2)) ? 2 : 1),
    [score],
  );

  const rows = useMemo(() => {
    const out: number[][] = [];
    score.measures.forEach((_, i) => {
      const r = Math.floor(i / PER_ROW);
      (out[r] ??= []).push(i);
    });
    return out;
  }, [score]);

  const systemW = LEFT_IN + PER_ROW * MEASURE_W + 8;
  const lyricTop = H_CHORD + H_TAB + H_JIANPU;
  const systemH = H_CHORD + H_TAB + H_JIANPU + H_LYRIC * verseCount + 8;

  const tabTop = H_CHORD;
  const staffTop = tabTop + TAB_LINES_TOP;
  const staffBottom = staffTop + TAB_STAFF_H;
  const jianpuTop = H_CHORD + H_TAB;
  const baseY = jianpuTop + JIANPU_BASE;

  const stringY = (string: number) => staffTop + (string - 1) * TAB_GAP;

  const cur = placed[currentIndex];
  const activeChord = cur ? chordAt(score.chords, cur.measure, cur.beatStart) : null;

  const activeTabEvent = (() => {
    if (!cur || cur.note.rest) return -1;
    const evs = tabs[cur.measure] ?? [];
    let idx = evs.findIndex((e) => !e.rest && e.noteIndex === cur.noteIndex);
    if (idx < 0) {
      idx = evs.findIndex(
        (e) =>
          !e.rest &&
          e.beat >= cur.beatStart - 1e-6 &&
          e.beat < cur.beatStart + cur.note.beats - 1e-6,
      );
    }
    if (idx < 0) {
      for (let i = evs.length - 1; i >= 0; i -= 1) {
        const ev = evs[i];
        if (ev && !ev.rest && ev.beat <= cur.beatStart + 1e-6) {
          idx = i;
          break;
        }
      }
    }
    return idx;
  })();

  const jumpToEvent = (m: number, ev: TabEvent) => {
    if (!onNoteClick) return;
    const inMeasure = placed.filter((p) => p.measure === m);
    let target = ev.noteIndex !== undefined ? inMeasure.find((p) => p.noteIndex === ev.noteIndex) : undefined;
    if (!target) {
      target =
        inMeasure.find((p) => ev.beat >= p.beatStart - 1e-6 && ev.beat < p.beatStart + p.note.beats - 1e-6) ??
        inMeasure[inMeasure.length - 1];
    }
    if (target) onNoteClick(target.index);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="text-base font-bold text-foreground">{score.title}</span>
          <span>{score.artist}</span>
          <span>原调 {score.keyOriginal}</span>
          <span>选调 {score.keyPlay}</span>
          {score.capo ? <span>变调夹 {score.capo} 品</span> : null}
          <span>
            {num}/{den} 拍
          </span>
          <span>{score.bpm} BPM</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground">简谱</span>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={jianpuMode}
            aria-label="简谱显示方式"
            onValueChange={(v) => {
              if (v) setJianpuMode(v as JianpuMode);
            }}
          >
            <ToggleGroupItem
              value="number"
              data-testid="jianpu-mode-number"
              className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              数字
            </ToggleGroupItem>
            <ToggleGroupItem
              value="solfege"
              data-testid="jianpu-mode-solfege"
              className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
            >
              Do Re Mi
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      <p className="mb-3 text-[11px] leading-relaxed text-muted-foreground">
        六线谱：<span className="font-semibold text-primary">×</span> 表示该拍要拨/扫的弦（按上方和弦指法图），数字表示品位；底部第一行为曲调简谱，第二行为与简谱逐字对齐的歌词。
      </p>

      <div className="overflow-x-auto pb-2">
        <div style={{ width: systemW }}>
          {rows.map((row, ri) => {
            const inRow = placed.filter((p) => row.includes(p.measure));
            const chords = score.chords
              .map((c, idx) => ({ c, idx }))
              .filter(({ c }) => row.includes(c.measure));
            const rowStart = row[0] ?? 0;
            // 每一行都从行首小节重新起算横坐标，否则第 2 行以后会画到 SVG 画布之外
            const xOf = (measure: number, beat: number) =>
              LEFT_IN +
              (measure - rowStart) * MEASURE_W +
              PAD_X +
              (beat / totalBeats) * (MEASURE_W - PAD_X * 2);
            const offset = (m: number) => LEFT_IN + (m - rowStart) * MEASURE_W + PAD_X;

            return (
              <svg
                key={ri}
                viewBox={`0 0 ${systemW} ${systemH}`}
                width={systemW}
                height={systemH}
                className="mb-4 block"
                aria-label={`${score.title} 第 ${ri + 1} 行谱`}
              >
                {/* 1. 和弦指法图，位于六线谱正上方 */}
                {chords.map(({ c, idx }) => {
                  const shape = getChord(c.name);
                  const cx = LEFT_IN + (c.measure - rowStart) * MEASURE_W + PAD_X +
                    (c.beat / totalBeats) * (MEASURE_W - PAD_X * 2);
                  const isActive =
                    !!activeChord &&
                    activeChord.name === c.name &&
                    activeChord.measure === c.measure &&
                    activeChord.beat === c.beat;
                  const left = Math.max(LEFT_IN + (c.measure - rowStart) * MEASURE_W + 2, cx - 32);
                  if (!shape) {
                    return (
                      <g key={`chord-${idx}`} transform={`translate(${cx}, 0)`}>
                        <rect
                          x={-24}
                          y={20}
                          width={48}
                          height={22}
                          rx={6}
                          className={isActive ? "fill-highlight stroke-primary" : "fill-background stroke-border"}
                          strokeWidth={1}
                        />
                        <text
                          x={0}
                          y={35}
                          textAnchor="middle"
                          fontSize={11}
                          fontWeight={700}
                          className={isActive ? "fill-primary" : "fill-foreground"}
                        >
                          {c.name}
                        </text>
                      </g>
                    );
                  }
                  return (
                    <g key={`chord-${idx}`} transform={`translate(${left}, 0)`}>
                      <ChordDiagram shape={shape} active={isActive} />
                    </g>
                  );
                })}

                {/* 2. 六线谱：六根弦 + × 拨弦位 / 品位数字 + 节奏符干横梁 */}
                {Array.from({ length: 6 }).map((_, i) => (
                  <line
                    key={`s${i}`}
                    x1={LEFT_IN}
                    x2={systemW - 8}
                    y1={staffTop + i * TAB_GAP}
                    y2={staffTop + i * TAB_GAP}
                    className="stroke-foreground/40"
                    strokeWidth={0.9}
                  />
                ))}
                {STRING_LABELS.map((label, i) => (
                  <text
                    key={`l${label}-${i}`}
                    x={4}
                    y={staffTop + i * TAB_GAP + 3}
                    fontSize={8}
                    fontWeight={600}
                    className="fill-muted-foreground"
                  >
                    {label}
                  </text>
                ))}

                {/* 小节线与简谱小节线 */}
                {row.map((m) => (
                  <g key={`bar-${m}`}>
                    <line
                      x1={offset(m) - PAD_X}
                      x2={offset(m) - PAD_X}
                      y1={staffTop - 2}
                      y2={staffBottom + 4}
                      className="stroke-foreground/30"
                      strokeWidth={1}
                    />
                    <line
                      x1={offset(m) - PAD_X}
                      x2={offset(m) - PAD_X}
                      y1={baseY - 22}
                      y2={baseY + 12}
                      className="stroke-foreground/20"
                      strokeWidth={1}
                    />
                  </g>
                ))}
                <g>
                  <line
                    x1={systemW - 8}
                    x2={systemW - 8}
                    y1={staffTop - 2}
                    y2={staffBottom + 4}
                    className="stroke-foreground/30"
                    strokeWidth={1.2}
                  />
                  <line
                    x1={systemW - 8}
                    x2={systemW - 8}
                    y1={baseY - 22}
                    y2={baseY + 12}
                    className="stroke-foreground/20"
                    strokeWidth={1.2}
                  />
                </g>

                {/* 六线谱事件 */}
                {row.map((m) => {
                  const events = tabs[m] ?? [];
                  const groups = beamGroups(events, totalBeats, den);
                  return (
                    <g key={`tab-m-${m}`}>
                      {events.map((ev, ei) => {
                        if (ev.rest) return null;
                        const x = xOf(m, ev.beat);
                        const isActive = cur?.measure === m && ei === activeTabEvent;
                        const colorClass = isActive ? "fill-primary" : "fill-foreground";

                        return (
                          <g
                            key={`ev-${m}-${ei}`}
                            data-testid={`tab-event-${m}-${ei}`}
                            onClick={() => jumpToEvent(m, ev)}
                            className="cursor-pointer"
                          >
                            {isActive && (
                              <rect
                                x={x - 8}
                                y={staffTop - 9}
                                width={16}
                                height={TAB_STAFF_H + 26}
                                rx={5}
                                className="fill-highlight"
                                opacity={0.9}
                              />
                            )}

                            {ev.strum ? (
                              (() => {
                                const down = ev.strum === "down";
                                const y1 = down ? stringY(1) - 2 : stringY(6) + 2;
                                const y2 = down ? stringY(6) + 4 : stringY(1) - 4;
                                const headY = down ? y2 : y2;
                                return (
                                  <g>
                                    <line
                                      x1={x}
                                      x2={x}
                                      y1={y1}
                                      y2={headY}
                                      className={isActive ? "stroke-primary" : "stroke-foreground"}
                                      strokeWidth={1.6}
                                    />
                                    <polygon
                                      points={`${x},${headY + (down ? 4 : -4)} ${x - 4},${headY + (down ? -1 : 1)} ${x + 4},${headY + (down ? -1 : 1)}`}
                                      className={isActive ? "fill-primary" : "fill-foreground"}
                                    />
                                  </g>
                                );
                              })()
                            ) : ev.muted ? (
                              ev.strings.map((s) => (
                                <text
                                  key={`x-${s}`}
                                  x={x}
                                  y={stringY(s) + 3.4}
                                  textAnchor="middle"
                                  fontSize={12}
                                  fontWeight={700}
                                  className={colorClass}
                                >
                                  ×
                                </text>
                              ))
                            ) : (
                              ev.strings.map((s) => {
                                const fret = ev.frets?.[s];
                                if (fret === undefined) return null;
                                return (
                                  <g key={`f-${s}`}>
                                    <rect
                                      x={x - 7}
                                      y={stringY(s) - 5.5}
                                      width={14}
                                      height={11}
                                      rx={2}
                                      className="fill-background"
                                    />
                                    <text
                                      x={x}
                                      y={stringY(s) + 3.4}
                                      textAnchor="middle"
                                      fontSize={10}
                                      fontWeight={700}
                                      className={colorClass}
                                    >
                                      {fret}
                                    </text>
                                  </g>
                                );
                              })
                            )}

                            {/* 节奏符干与附点 */}
                            {ev.beats >= 0.25 && (
                              <line
                                x1={x}
                                x2={x}
                                y1={staffBottom + 1}
                                y2={staffBottom + (ev.beats <= 0.25 ? 17 : 14)}
                                className={isActive ? "stroke-primary" : "stroke-foreground/80"}
                                strokeWidth={1.1}
                              />
                            )}
                            {(ev.beats === 1.5 || ev.beats === 0.75) && (
                              <circle cx={x + 5} cy={staffBottom + 10} r={1.4} className={colorClass} />
                            )}
                          </g>
                        );
                      })}

                      {/* 横梁：把连续的八分/十六分音符连起来 */}
                      {groups.map((group, gi) => {
                        const xs = group.map((i) => xOf(m, events[i]?.beat ?? 0));
                        const x1 = xs[0] ?? 0;
                        const x2 = xs[xs.length - 1] ?? x1;
                        const has16 = group.some((i) => (events[i]?.beats ?? 1) <= 0.25);
                        const beamY = staffBottom + 14;
                        const xs16 = group
                          .filter((i) => (events[i]?.beats ?? 1) <= 0.25)
                          .map((i) => xOf(m, events[i]?.beat ?? 0));
                        const x16a = xs16[0] ?? x1;
                        const x16b = xs16[xs16.length - 1] ?? x2;
                        return (
                          <g key={`beam-${m}-${gi}`}>
                            <line
                              x1={x1}
                              x2={x2}
                              y1={beamY}
                              y2={beamY}
                              className="stroke-foreground"
                              strokeWidth={2.6}
                              strokeLinecap="round"
                            />
                            {has16 && (
                              <line
                                x1={x16a}
                                x2={Math.max(x16a + 2, x16b)}
                                y1={beamY + 3.4}
                                y2={beamY + 3.4}
                                className="stroke-foreground"
                                strokeWidth={2.2}
                                strokeLinecap="round"
                              />
                            )}
                          </g>
                        );
                      })}
                    </g>
                  );
                })}

                {/* 3. 底部第一行：曲调简谱（数字 / Do Re Mi 可切换） */}
                {inRow.map((p) => {
                  const x = xOf(p.measure, p.beatStart);
                  const active = p.index === currentIndex;
                  const { note } = p;
                  const octave = note.octave ?? 0;
                  const underlines =
                    note.beats <= 0.125 ? 3 : note.beats <= 0.25 ? 2 : note.beats <= 0.5 ? 1 : 0;
                  const isDotted = note.dotted || note.beats === 1.5 || note.beats === 0.75;
                  const solfege = jianpuMode === "solfege";
                  const accText = note.accidental === "#" ? "♯" : note.accidental === "b" ? "♭" : "";
                  const solfegeText = `${accText}${SOLFEGE[note.degree - 1] ?? ""}`;
                  const tokenW = note.rest ? 11 : solfege ? (accText ? 30 : 22) : accText ? 15 : 11;
                  const numberX = x + (note.accidental ? 4 : 0);
                  const dashCount = !note.rest && note.beats >= 2 ? Math.min(3, Math.round(note.beats) - 1) : 0;

                  return (
                    <g
                      key={`jp-${p.index}`}
                      data-testid={`jianpu-${p.index}`}
                      onClick={() => onNoteClick?.(p.index)}
                      className="cursor-pointer"
                    >
                      {active && (
                        <rect
                          x={x - tokenW / 2 - 5}
                          y={jianpuTop + 3}
                          width={tokenW + 10}
                          height={H_JIANPU - 8}
                          rx={6}
                          className="fill-highlight"
                          opacity={0.95}
                        />
                      )}

                      {note.rest ? (
                        <text
                          x={x}
                          y={baseY}
                          textAnchor="middle"
                          fontSize={15}
                          fontWeight={active ? 700 : 500}
                          className={active ? "fill-primary" : "fill-foreground"}
                        >
                          0
                        </text>
                      ) : solfege ? (
                        <text
                          x={x}
                          y={baseY}
                          textAnchor="middle"
                          fontSize={note.accidental ? 11 : 12.5}
                          fontWeight={active ? 700 : 600}
                          className={active ? "fill-primary" : "fill-foreground"}
                        >
                          {solfegeText}
                        </text>
                      ) : (
                        <>
                          {note.accidental && (
                            <text
                              x={x - 6}
                              y={baseY - 5}
                              textAnchor="middle"
                              fontSize={10}
                              fontWeight={700}
                              className={active ? "fill-primary" : "fill-foreground"}
                            >
                              {note.accidental === "#" ? "♯" : "♭"}
                            </text>
                          )}
                          <text
                            x={numberX}
                            y={baseY}
                            textAnchor="middle"
                            fontSize={15}
                            fontWeight={active ? 700 : 500}
                            className={active ? "fill-primary" : "fill-foreground"}
                          >
                            {note.degree}
                          </text>
                        </>
                      )}

                      {/* 高低音点 */}
                      {!note.rest &&
                        Array.from({ length: Math.min(4, Math.max(0, octave)) }).map((_, k) => (
                          <circle
                            key={`hi${k}`}
                            cx={x}
                            cy={baseY - 15 - k * 3.6}
                            r={1.6}
                            className={active ? "fill-primary" : "fill-foreground"}
                          />
                        ))}
                      {!note.rest &&
                        Array.from({ length: Math.min(4, Math.max(0, -octave)) }).map((_, k) => (
                          <circle
                            key={`lo${k}`}
                            cx={x}
                            cy={baseY + 6 + k * 3.6}
                            r={1.6}
                            className={active ? "fill-primary" : "fill-foreground"}
                          />
                        ))}

                      {/* 减时线 */}
                      {Array.from({ length: underlines }).map((_, k) => (
                        <line
                          key={`ul${k}`}
                          x1={x - tokenW / 2}
                          x2={x + tokenW / 2}
                          y1={baseY + 4 + k * 3}
                          y2={baseY + 4 + k * 3}
                          className={active ? "stroke-primary" : "stroke-foreground"}
                          strokeWidth={1}
                        />
                      ))}

                      {/* 附点 */}
                      {isDotted && !note.rest && (
                        <circle
                          cx={x + tokenW / 2 + 3}
                          cy={baseY - 2}
                          r={1.6}
                          className={active ? "fill-primary" : "fill-foreground"}
                        />
                      )}

                      {/* 增时线 — */}
                      {Array.from({ length: dashCount }).map((_, k) => (
                        <text
                          key={`dash${k}`}
                          x={x + 12 * (k + 1)}
                          y={baseY}
                          textAnchor="middle"
                          fontSize={12}
                          fontWeight={600}
                          className={active ? "fill-primary" : "fill-foreground"}
                        >
                          —
                        </text>
                      ))}

                      {/* 延音线 */}
                      {note.tie && (
                        <path
                          d={`M ${x + tokenW / 2 + 1} ${baseY - 11} q 7 -6 14 0`}
                          fill="none"
                          className={active ? "stroke-primary" : "stroke-foreground"}
                          strokeWidth={1}
                        />
                      )}
                    </g>
                  );
                })}

                {/* 4. 底部第二行：歌词，与对应简谱音符共用同一 x 坐标 */}
                {inRow.map((p) => {
                  const x = xOf(p.measure, p.beatStart);
                  const active = p.index === currentIndex;
                  const { note } = p;
                  return (
                    <g key={`ly-${p.index}`}>
                      {note.lyric && (
                        <text
                          x={x}
                          y={lyricTop + 17}
                          textAnchor="middle"
                          fontSize={lyricFontSize(note.lyric)}
                          fontWeight={active ? 700 : 500}
                          className={active ? "fill-primary" : "fill-foreground"}
                          data-testid={`lyric-${p.index}`}
                        >
                          {note.lyric}
                        </text>
                      )}
                      {note.lyric2 && (
                        <text
                          x={x}
                          y={lyricTop + 17 + H_LYRIC}
                          textAnchor="middle"
                          fontSize={lyricFontSize(note.lyric2)}
                          fontWeight={active ? 700 : 500}
                          className={active ? "fill-primary" : "fill-muted-foreground"}
                          data-testid={`lyric2-${p.index}`}
                        >
                          {note.lyric2}
                        </text>
                      )}
                    </g>
                  );
                })}

                </svg>
            );
          })}
        </div>
      </div>
    </div>
  );
}