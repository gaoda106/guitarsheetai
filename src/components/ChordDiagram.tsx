import type { ChordShape } from "@/lib/chords";
export function ChordDiagram({ shape, active = false }: { shape: ChordShape; active?: boolean }) {
  const ink = active ? "fill-highlight-strong stroke-highlight-strong" : "fill-staff stroke-staff";
  const x = (i: number) => 12 + i * 10;
  const y = (f: number) => 30 + (f - shape.base + 0.5) * 12;
  return (
    <g data-chord={shape.name} data-active={active}>
      {active && (
        <rect x={0} y={0} width={74} height={88} rx={7} className="fill-highlight" opacity={0.65} />
      )}
      <text
        x={37}
        y={13}
        textAnchor="middle"
        fontSize={13}
        fontWeight={700}
        className={active ? "fill-highlight-foreground" : "fill-foreground"}
      >
        {shape.name}
      </text>
      {shape.base > 1 && (
        <text x={1} y={39} fontSize={8} className="fill-muted-foreground">
          {shape.base}
        </text>
      )}
      {Array.from({ length: 6 }, (_, i) => (
        <line
          key={i}
          x1={x(i)}
          x2={x(i)}
          y1={30}
          y2={78}
          className="stroke-staff"
          strokeWidth={0.85}
        />
      ))}
      {Array.from({ length: 5 }, (_, i) => (
        <line
          key={i}
          x1={12}
          x2={62}
          y1={30 + i * 12}
          y2={30 + i * 12}
          className="stroke-staff"
          strokeWidth={i === 0 && shape.base === 1 ? 2.8 : 0.85}
        />
      ))}
      {shape.barre && (
        <rect
          x={x(shape.barre.from) - 3.5}
          y={y(shape.barre.fret) - 3.5}
          width={(shape.barre.to - shape.barre.from) * 10 + 7}
          height={7}
          rx={3.5}
          className={ink}
        />
      )}
      {shape.frets.map((f, i) =>
        f === -1 ? (
          <text
            key={i}
            x={x(i)}
            y={25}
            textAnchor="middle"
            fontSize={11}
            className="fill-muted-foreground"
          >
            ×
          </text>
        ) : f === 0 ? (
          <circle
            key={i}
            cx={x(i)}
            cy={22}
            r={2.7}
            fill="none"
            className="stroke-staff"
            strokeWidth={1.2}
          />
        ) : (
          <circle key={i} cx={x(i)} cy={y(f)} r={3.8} className={ink} />
        ),
      )}
    </g>
  );
}
