import { cn } from "@/lib/utils";
import type { ChordShape } from "@/lib/chords";

const W = 64;
const LEFT = 11;
const TOP = 30;
const STRING_GAP = 8.4;
const FRET_GAP = 11;
const FRET_COUNT = 5;

const xOfIndex = (i: number) => LEFT + i * STRING_GAP;
const RIGHT = xOfIndex(5);

export function ChordDiagram({
  shape,
  active = false,
  label,
}: {
  shape: ChordShape;
  active?: boolean;
  /** 谱面上写的和弦名（例如转位 G/F#），不填则用指法自带的名字 */
  label?: string;
}) {
  const title = label ?? shape.name;
  const base = shape.baseFret ?? 1;

  const barres: { fret: number; from: number; to: number }[] = [];
  const used = new Set<number>();
  const byFret = new Map<string, number[]>();
  shape.frets.forEach((fret, i) => {
    const finger = shape.fingers[i] ?? 0;
    if (fret <= 0 || finger < 1) return;
    const key = `${fret}-${finger}`;
    const list = byFret.get(key) ?? [];
    list.push(i);
    byFret.set(key, list);
  });
  byFret.forEach((idxs, key) => {
    if (idxs.length < 2) return;
    const fret = Number(key.split("-")[0]);
    barres.push({ fret, from: Math.min(...idxs), to: Math.max(...idxs) });
    idxs.forEach((i) => used.add(i));
  });

  return (
    <svg
      viewBox={`0 0 ${W} 92`}
      width={W}
      height={92}
      role="img"
      aria-label={`${title} 和弦指法`}
      className={cn("shrink-0", active ? "text-primary" : "text-muted-foreground")}
    >
      <text
        x={W / 2}
        y={12}
        textAnchor="middle"
        fontSize={title.length > 6 ? 9 : 11}
        fontWeight={700}
        className={active ? "fill-primary" : "fill-foreground"}
      >
        {title}
      </text>

      {base > 1 && (
        <text x={2} y={TOP + FRET_GAP - 2} fontSize={8} className="fill-muted-foreground">
          {base}fr
        </text>
      )}

      {[0, 1, 2, 3, 4, 5].map((i) => (
        <line
          key={`s${i}`}
          x1={xOfIndex(i)}
          x2={xOfIndex(i)}
          y1={TOP}
          y2={TOP + FRET_COUNT * FRET_GAP}
          className={active ? "stroke-primary" : "stroke-foreground/45"}
          strokeWidth={i === 0 || i === 5 ? 1.3 : 0.9}
        />
      ))}

      {Array.from({ length: FRET_COUNT + 1 }).map((_, f) => (
        <line
          key={`f${f}`}
          x1={LEFT}
          x2={RIGHT}
          y1={TOP + f * FRET_GAP}
          y2={TOP + f * FRET_GAP}
          className={active ? "stroke-primary" : "stroke-foreground/45"}
          strokeWidth={f === 0 && base === 1 ? 2.6 : 0.9}
        />
      ))}

      {shape.frets.map((fret, i) => {
        if (fret === 0)
          return (
            <circle
              key={`m${i}`}
              cx={xOfIndex(i)}
              cy={TOP - 8}
              r={2.6}
              fill="none"
              className={active ? "stroke-primary" : "stroke-foreground/60"}
              strokeWidth={1.1}
            />
          );
        if (fret === -1)
          return (
            <text
              key={`x${i}`}
              x={xOfIndex(i)}
              y={TOP - 5}
              textAnchor="middle"
              fontSize={9}
              className={active ? "fill-primary" : "fill-muted-foreground"}
            >
              ×
            </text>
          );
        return null;
      })}

      {barres.map((b, k) => (
        <rect
          key={`b${k}`}
          x={xOfIndex(b.from) - 3.2}
          y={TOP + (b.fret - base) * FRET_GAP + FRET_GAP / 2 - 4}
          width={xOfIndex(b.to) - xOfIndex(b.from) + 6.4}
          height={8}
          rx={4}
          className={active ? "fill-primary" : "fill-foreground/80"}
        />
      ))}

      {shape.frets.map((fret, i) => {
        if (fret <= 0 || used.has(i)) return null;
        const cy = TOP + (fret - base) * FRET_GAP + FRET_GAP / 2;
        const finger = shape.fingers[i] ?? 0;
        return (
          <g key={`d${i}`}>
            <circle cx={xOfIndex(i)} cy={cy} r={4} className={active ? "fill-primary" : "fill-foreground/85"} />
            {finger > 0 && (
              <text
                x={xOfIndex(i)}
                y={cy + 2.6}
                textAnchor="middle"
                fontSize={7}
                fontWeight={700}
                className="fill-background"
              >
                {finger}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
