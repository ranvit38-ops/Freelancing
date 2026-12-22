/**
 * Two example runs, drawn the way a lab would plot them, with the one
 * condition that differed. Drawn here rather than shipped as an image so it
 * follows the light and dark themes.
 */
const W = 520;
const H = 250;
const BOX = { left: 44, right: 500, top: 16, bottom: 206 };
const x = (bedVolumes: number) => BOX.left + (bedVolumes / 100) * (BOX.right - BOX.left);
const y = (ratio: number) => BOX.bottom - ratio * (BOX.bottom - BOX.top);

/** Breakthrough at `mid` bed volumes: the usual S-curve. */
const curve = (mid: number) =>
  Array.from({ length: 51 }, (_, i) => i * 2)
    .map((bv, i) => `${i ? 'L' : 'M'}${x(bv).toFixed(1)} ${y(1 / (1 + Math.exp(-(bv - mid) / 6))).toFixed(1)}`)
    .join('');

const CONDITIONS: [name: string, run12: string, run13: string][] = [
  ['Protocol', 'Column loading v3', 'Column loading v3'],
  ['Flow rate', '5 mL/min', '5 mL/min'],
  ['Influent', '10 ppb', '10 ppb'],
  ['Temperature', '25 °C', '30 °C'],
];

export function RunFigure() {
  return (
    <figure>
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Example breakthrough curves. Run 13 breaks through at about 46 bed volumes, run 12 at about 64."
          className="w-full px-2 pt-3 text-[11px]"
        >
          {[0, 0.5, 1].map((v) => (
            <g key={v}>
              <line x1={BOX.left} x2={BOX.right} y1={y(v)} y2={y(v)} className="stroke-line" />
              <text x={BOX.left - 8} y={y(v) + 4} textAnchor="end" className="fill-subtle">{v.toFixed(1)}</text>
            </g>
          ))}
          {[0, 25, 50, 75, 100].map((v) => (
            <text key={v} x={x(v)} y={BOX.bottom + 18} textAnchor="middle" className="fill-subtle">{v}</text>
          ))}
          <text x={(BOX.left + BOX.right) / 2} y={H - 6} textAnchor="middle" className="fill-muted">Bed volumes treated</text>
          <text x={BOX.left + 8} y={BOX.top + 14} className="fill-muted">C/C₀</text>
          <path d={curve(64)} fill="none" strokeWidth="2" strokeDasharray="5 4" className="stroke-subtle" />
          <path d={curve(46)} fill="none" strokeWidth="2.5" className="stroke-accent" />
          <text x={x(40)} y={y(0.62)} textAnchor="end" className="fill-accent text-[12px] font-semibold">Run 13</text>
          <text x={x(71)} y={y(0.62)} className="fill-muted text-[12px] font-semibold">Run 12</text>
        </svg>
        <table className="mt-2 w-full border-t border-line text-sm">
          <thead className="sr-only">
            <tr><th scope="col">Condition</th><th scope="col">Run 12</th><th scope="col">Run 13</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {CONDITIONS.map(([name, a, b]) => (
              <tr key={name} className={a === b ? 'text-muted' : 'bg-accent-soft font-medium text-fg'}>
                <th scope="row" className="px-4 py-2 text-left font-[inherit]">{name}</th>
                <td className="px-2 py-2">{a}</td>
                <td className="px-4 py-2">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="mt-2 text-xs text-subtle">Example data.</figcaption>
    </figure>
  );
}
