import { useEffect, useMemo, useRef, useState } from "react";

import { flattenSong, noteLabel, staffStep, type FlatNote, type LabelMode, type Song } from "@/lib/music";
import { cn } from "@/lib/utils";

const STAFF_TOP = 30;
const SPACE = 10;
const BOTTOM_LINE = STAFF_TOP + SPACE * 4;
const LYRIC_Y = 114;
const LABEL_Y = 135;

interface Props {
  song: Song;
  currentIndex: number;
  labelMode: LabelMode;
  onNoteClick: (index: number) => void;
}

function useMeasuresPerLine() {
  const ref = useRef<HTMLDivElement>(null);
  const [perLine, setPerLine] = useState(4);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      setPerLine(w < 560 ? 2 : w < 860 ? 3 : 4);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, perLine };
}

export function SheetMusic({ song, currentIndex, labelMode, onNoteClick }: Props) {
  const { ref, perLine } = useMeasuresPerLine();
  const notes = useMemo(() => flattenSong(song), [song]);

  const systems = useMemo(() => {
    const rows: number[][] = [];
    song.measures.forEach((_, m) => {
      const row = Math.floor(m / perLine);
      (rows[row] ??= []).push(m);
    });
    return rows;
  }, [song, perLine]);

  const measureWidth = perLine === 2 ? 190 : 220;
  const showLabels = labelMode !== "off";
  const height = showLabels ? 146 : 126;

  return (
    <div ref={ref} className="flex flex-col gap-2" data-testid="sheet">
      {systems.map((row, s) => {
        const first = s === 0;
        const left = first ? 78 : 52;
        const fullWidth = left + perLine * measureWidth + 2;
        const staffEnd = left + row.length * measureWidth;
        const isLast = s === systems.length - 1;
        return (
          <svg
            key={s}
            viewBox={`0 0 ${fullWidth} ${height}`}
            className="w-full"
            role="group"
            aria-label={`Staff line ${s + 1} with lyrics`}
          >
            {[0, 1, 2, 3, 4].map((l) => (
              <line
                key={l}
                x1={1}
                x2={staffEnd}
                y1={STAFF_TOP + l * SPACE}
                y2={STAFF_TOP + l * SPACE}
                className="stroke-staff"
                strokeWidth={1}
              />
            ))}
            <line x1={1} x2={1} y1={STAFF_TOP} y2={BOTTOM_LINE} className="stroke-staff" strokeWidth={1} />
            <text
              x={6}
              y={BOTTOM_LINE - SPACE}
              fontSize={SPACE * 4}
              className="fill-staff"
              style={{ fontFamily: "var(--font-music)" }}
              aria-hidden
            >
              {"\u{1D11E}"}
            </text>
            {first && (
              <g className="fill-staff" style={{ fontFamily: "var(--font-serif)" }} fontWeight={700} fontSize={23} textAnchor="middle" aria-hidden>
                <text x={58} y={STAFF_TOP + 19}>{song.beatsPerMeasure}</text>
                <text x={58} y={STAFF_TOP + 39}>4</text>
              </g>
            )}

            {row.map((m, col) => {
              const start = left + col * measureWidth;
              const end = start + measureWidth;
              const finalBar = isLast && col === row.length - 1;
              return (
                <g key={m}>
                  {finalBar ? (
                    <>
                      <line x1={end - 6} x2={end - 6} y1={STAFF_TOP} y2={BOTTOM_LINE} className="stroke-staff" strokeWidth={1} />
                      <line x1={end - 1} x2={end - 1} y1={STAFF_TOP} y2={BOTTOM_LINE} className="stroke-staff" strokeWidth={4} />
                    </>
                  ) : (
                    <line x1={end} x2={end} y1={STAFF_TOP} y2={BOTTOM_LINE} className="stroke-staff" strokeWidth={1} />
                  )}
                  {notes
                    .filter((n) => n.measure === m)
                    .map((n) => (
                      <NoteGlyph
                        key={n.index}
                        note={n}
                        x={start + 26 + (n.beatStart / song.beatsPerMeasure) * (measureWidth - 22)}
                        active={n.index === currentIndex}
                        label={noteLabel(n.pitch, labelMode)}
                        onClick={() => onNoteClick(n.index)}
                      />
                    ))}
                </g>
              );
            })}
          </svg>
        );
      })}
    </div>
  );
}

function NoteGlyph({
  note,
  x,
  active,
  label,
  onClick,
}: {
  note: FlatNote;
  x: number;
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  const step = staffStep(note.pitch);
  const y = BOTTOM_LINE - step * (SPACE / 2);
  const hollow = note.beats >= 2;
  const hasStem = note.beats < 4;
  const stemUp = step < 4;
  const ink = active ? "fill-highlight-strong stroke-highlight-strong" : "fill-staff stroke-staff";

  const ledgers: number[] = [];
  for (let s = -2; s >= step; s -= 2) ledgers.push(BOTTOM_LINE - s * (SPACE / 2));
  for (let s = 10; s <= step; s += 2) ledgers.push(BOTTOM_LINE - s * (SPACE / 2));

  const lyricWidth = Math.max(26, note.lyric.length * 8.4 + 10);

  return (
    <g
      onClick={onClick}
      className="cursor-pointer"
      data-testid={`note-${note.index}`}
      data-active={active ? "true" : "false"}
      aria-label={`${note.pitch} ${note.lyric}`}
    >
      <rect x={x - 16} y={STAFF_TOP - 22} width={32} height={LABEL_Y - STAFF_TOP + 30} fill="transparent" />
      {active && <circle cx={x} cy={y} r={15} className="fill-highlight" opacity={0.55} />}
      {ledgers.map((ly) => (
        <line key={ly} x1={x - 11} x2={x + 11} y1={ly} y2={ly} className="stroke-staff" strokeWidth={1} />
      ))}
      <ellipse
        cx={x}
        cy={y}
        rx={hollow ? 6 : 6.6}
        ry={hollow ? 4.1 : 4.8}
        transform={`rotate(-22 ${x} ${y})`}
        className={cn(ink, hollow && "fill-card")}
        strokeWidth={hollow ? 1.9 : 0.5}
      />
      {hasStem && (
        <line
          x1={stemUp ? x + 6.3 : x - 6.3}
          x2={stemUp ? x + 6.3 : x - 6.3}
          y1={stemUp ? y - 2 : y + 2}
          y2={stemUp ? y - 35 : y + 35}
          className={ink}
          strokeWidth={1.4}
        />
      )}
      {active && (
        <rect
          x={x - lyricWidth / 2}
          y={LYRIC_Y - 17}
          width={lyricWidth}
          height={24}
          rx={6}
          className="fill-highlight"
        />
      )}
      <text
        x={x}
        y={LYRIC_Y}
        textAnchor="middle"
        fontSize={16}
        fontWeight={active ? 700 : 500}
        className={active ? "fill-highlight-foreground" : "fill-foreground"}
        style={{ fontFamily: "var(--font-serif)" }}
      >
        {note.lyric}
      </text>
      {label && (
        <text
          x={x}
          y={LABEL_Y}
          textAnchor="middle"
          fontSize={12}
          fontWeight={700}
          letterSpacing={0.3}
          className={active ? "fill-highlight-strong" : "fill-primary/70"}
        >
          {label}
        </text>
      )}
    </g>
  );
}
