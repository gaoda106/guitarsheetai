import { useMemo } from "react";

import { ChordDiagram } from "@/components/ChordDiagram";
import { getChord } from "@/lib/chords";
import { resolveTab } from "@/lib/fingering";
import type { Note, Score } from "@/lib/score";

const MEASURE_W = 108;
const PER_ROW = 4;
const LEFT_IN = 18;

const H_CHORD = 96;
const H_TAB = 76;
const H_JIANPU = 60;
const H_LYRIC = 26;

const TAB_TOP = 8;
const TAB_GAP = 11;
const JIANPU_BASE = 34;

interface Placed {
  note: Note;
  index: number;
  measure: number;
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
    for (const n of m.notes) {
      out.push({ note: n, index: out.length, measure: mi, beatStart: beat });
      beat += n.beats;
    }
  });
  return out;
}

export function ScoreSheet({ score, currentIndex = -1, onNoteClick }: Props) {
  const placed = useMemo(() => place(score), [score]);
  const [num, den] = score.timeSignature;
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

  const systemW = LEFT_IN + PER_ROW * MEASURE_W + 6;
  const systemH = H_CHORD + H_TAB + H_JIANPU + H_LYRIC * verseCount + 6;

  const xOf = (measure: number, beat: number) =>
    LEFT_IN + measure * MEASURE_W + 14 + (beat / num) * (MEASURE_W - 28);

  const tabTop = H_CHORD;
  const jianpuTop = H_CHORD + H_TAB;
  const lyricTop = H_CHORD + H_TAB + H_JIANPU;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted-foreground">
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

      <div className="overflow-x-auto pb-2">
        <div style={{ width: systemW }}>
          {rows.map((row, ri) => {
            const inRow = placed.filter((p) => row.includes(p.measure));
            const chords = score.chords.filter((c) => row.includes(c.measure));
            const rowStart = row[0] ?? 0;
            const offset = (m: number) => (m - rowStart) * MEASURE_W + LEFT_IN;

            return (
              <svg key={ri} viewBox={`0 0 ${systemW} ${systemH}`} width={systemW} height={systemH} className="mb-4 block">
                {/* 和弦图 */}
                {chords.map((c, k) => {
                  const shape = getChord(c.name);
                  const cx = LEFT_IN + (c.measure - rowStart) * MEASURE_W + 14 + (c.beat / num) * (MEASURE_W - 28);
                  const isActive = (() => {
                    const cur = placed[currentIndex];
                    if (!cur) return false;
                    const next = chords[k + 1];
                    return (
                      cur.measure === c.measure &&
                      cur.beatStart >= c.beat &&
                      (next ? !(cur.measure === next.measure && cur.beatStart >= next.beat) : true)
                    );
                  })();
                  if (!shape) {
                    return (
                      <text key={k} x={cx} y={16} textAnchor="middle" fontSize={11} fontWeight={700} className="fill-foreground">
                        {c.name}
                      </text>
                    );
                  }
                  return (
                    <g key={k} transform={`translate(${cx - 32}, 0)`}>
                      <ChordDiagram shape={shape} active={isActive} />
                    </g>
                  );
                })}

                {/* 六线谱 */}
                {Array.from({ length: 6 }).map((_, i) => (
                  <line
                    key={`s${i}`}
                    x1={LEFT_IN}
                    x2={systemW - 6}
                    y1={tabTop + TAB_TOP + i * TAB_GAP}
                    y2={tabTop + TAB_TOP + i * TAB_GAP}
                    className="stroke-foreground/40"
                    strokeWidth={0.9}
                  />
                ))}
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <text
                    key={`l${i}`}
                    x={2}
                    y={tabTop + TAB_TOP + i * TAB_GAP + 3}
                    fontSize={8}
                    className="fill-muted-foreground"
                  >
                    {["e", "B", "G", "D", "A", "E"][i]}
                  </text>
                ))}

                {/* 小节线 */}
                {row.map((m) => (
                  <line
                    key={`b${m}`}
                    x1={offset(m)}
                    x2={offset(m)}
                    y1={tabTop + TAB_TOP - 2}
                    y2={lyricTop - 6}
                    className="stroke-foreground/25"
                    strokeWidth={1}
                  />
                ))}
                <line
                  x1={systemW - 6}
                  x2={systemW - 6}
                  y1={tabTop + TAB_TOP - 2}
                  y2={lyricTop - 6}
                  className="stroke-foreground/25"
                  strokeWidth={1}
                />

                {inRow.map((p) => {
                  const x = xOf(p.measure, p.beatStart);
                  const active = p.index === currentIndex;
                  const tabY = tabTop + TAB_TOP;
                  const tabs = resolveTab(p.note, score.capo ?? 0);
                  const octave = p.note.octave ?? 0;
                  const degreeX = x + (p.note.accidental ? 4 : 0);
                  const underlines = p.note.beats <= 0.125 ? 3 : p.note.beats <= 0.25 ? 2 : p.note.beats <= 0.5 ? 1 : 0;
                  const isDotted = p.note.dotted || p.note.beats === 1.5 || p.note.beats === 0.75;
                  return (
                    <g key={p.index} onClick={() => onNoteClick?.(p.index)} className="cursor-pointer">
                      <rect x={x - 13} y={tabTop} width={26} height={systemH - tabTop - 4} fill="transparent" />

                      {active && (
                        <rect
                          x={x - 13}
                          y={tabTop - 2}
                          width={26}
                          height={systemH - tabTop - 2}
                          className="fill-highlight"
                          opacity={0.5}
                          rx={4}
                        />
                      )}

                      {/* 六线谱音符或扫弦符号 */}
                      {tabs.length > 0 && !p.note.stroke ? (
                        <g>
                          {tabs.map((t) => (
                            <g key={t.string}>
                              <rect
                                x={x - 7}
                                y={tabY + (t.string - 1) * TAB_GAP - 6}
                                width={14}
                                height={12}
                                rx={3}
                                className={active ? "fill-primary" : "fill-card"}
                              />
                              <text
                                x={x}
                                y={tabY + (t.string - 1) * TAB_GAP + 3.5}
                                textAnchor="middle"
                                fontSize={9}
                                fontWeight={700}
                                className={active ? "fill-primary-foreground" : "fill-foreground"}
                              >
                                {t.fret}
                              </text>
                            </g>
                          ))}
                        </g>
                      ) : p.note.stroke ? (
                        <text
                          x={x}
                          y={tabY + 30}
                          textAnchor="middle"
                          fontSize={13}
                          fontWeight={700}
                          className={active ? "fill-primary" : "fill-foreground/80"}
                        >
                          {p.note.stroke === "down" ? "↓" : "↑"}
                        </text>
                      ) : null}

                      {/* 简谱 */}
                      {p.note.rest ? (
                        <text x={x} y={jianpuTop + JIANPU_BASE} textAnchor="middle" fontSize={15} className="fill-foreground">
                          0
                        </text>
                      ) : (
                        <>
                          {p.note.accidental && (
                            <text
                              x={x - 6}
                              y={jianpuTop + JIANPU_BASE - 5}
                              textAnchor="middle"
                              fontSize={10}
                              fontWeight={700}
                              className={active ? "fill-primary" : "fill-foreground"}
                            >
                              {p.note.accidental === "#" ? "♯" : "♭"}
                            </text>
                          )}
                          <text
                            x={degreeX}
                            y={jianpuTop + JIANPU_BASE}
                            textAnchor="middle"
                            fontSize={15}
                            fontWeight={active ? 700 : 500}
                            className={active ? "fill-primary" : "fill-foreground"}
                          >
                            {p.note.degree}
                          </text>
                          {Array.from({ length: Math.min(4, Math.max(0, octave)) }).map((_, k) => (
                            <circle
                              key={`hi${k}`}
                              cx={degreeX}
                              cy={jianpuTop + JIANPU_BASE - 15 - k * 3.6}
                              r={1.6}
                              className="fill-foreground"
                            />
                          ))}
                          {Array.from({ length: Math.min(4, Math.max(0, -octave)) }).map((_, k) => (
                            <circle
                              key={`lo${k}`}
                              cx={degreeX}
                              cy={jianpuTop + JIANPU_BASE + 6 + k * 3.6}
                              r={1.6}
                              className="fill-foreground"
                            />
                          ))}
                          {Array.from({ length: underlines }).map((_, k) => (
                            <line
                              key={`ul${k}`}
                              x1={degreeX - 5}
                              x2={degreeX + 5}
                              y1={jianpuTop + JIANPU_BASE + 4 + k * 3}
                              y2={jianpuTop + JIANPU_BASE + 4 + k * 3}
                              className="stroke-foreground"
                              strokeWidth={1}
                            />
                          ))}
                          {isDotted && (
                            <circle cx={degreeX + 7} cy={jianpuTop + JIANPU_BASE - 2} r={1.6} className="fill-foreground" />
                          )}
                          {p.note.tie && (
                            <path
                              d={`M ${x + 4} ${jianpuTop + JIANPU_BASE - 10} q 8 -6 16 0`}
                              fill="none"
                              className="stroke-foreground"
                              strokeWidth={1}
                            />
                          )}
                        </>
                      )}

                      {/* 歌词 */}
                      {p.note.lyric && (
                        <text
                          x={x}
                          y={lyricTop + 17}
                          textAnchor="middle"
                          fontSize={13}
                          fontWeight={active ? 700 : 500}
                          className={active ? "fill-primary" : "fill-foreground"}
                        >
                          {p.note.lyric}
                        </text>
                      )}
                      {p.note.lyric2 && (
                        <text
                          x={x}
                          y={lyricTop + 17 + H_LYRIC}
                          textAnchor="middle"
                          fontSize={13}
                          className={active ? "fill-primary" : "fill-muted-foreground"}
                        >
                          {p.note.lyric2}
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
