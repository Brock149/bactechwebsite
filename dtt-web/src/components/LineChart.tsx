/** SVG line chart — mirrors Expo dtt-admin reports LineChart. */

const CHART_H = 190
const M = { top: 20, right: 20, bottom: 38, left: 48 }

export interface ChartPoint {
  x: number
  y: number
  label?: string
}

export interface ChartSeries {
  points: ChartPoint[]
  color: string
  dashed?: boolean
  /** Optional legend label (used by Reports overlays). */
  label?: string
}

export function LineChart({
  series,
  chartWidth,
  yMax = 100,
  yMin = 0,
  formatY = (v: number) => `${v}`,
  gridCount = 5,
  xLabels,
}: {
  series: ChartSeries[]
  chartWidth: number
  yMax?: number
  yMin?: number
  formatY?: (v: number) => string
  gridCount?: number
  xLabels?: { x: number; label: string }[]
}) {
  const innerW = chartWidth - M.left - M.right
  const innerH = CHART_H - M.top - M.bottom
  const hasData = series.some((s) => s.points.length > 0)

  if (!hasData || chartWidth < 80) {
    return <p className="chart-empty">Insufficient data to plot.</p>
  }

  const allX = series.flatMap((s) => s.points.map((p) => p.x))
  const maxX = allX.length > 0 ? Math.max(...allX) : 0
  const xScale = (x: number) => (maxX === 0 ? innerW / 2 : (x / maxX) * innerW)

  const yRange = yMax - yMin || 1
  const yScale = (v: number) => innerH - ((v - yMin) / yRange) * innerH

  const gridVals = Array.from(
    { length: gridCount },
    (_, i) => yMin + (yRange / (gridCount - 1)) * i,
  )

  const firstSeries = series.find((s) => s.points.length > 0)
  const pts0 = firstSeries?.points ?? []
  const axisLabels =
    xLabels && xLabels.length > 0
      ? xLabels
      : pts0.map((p, i) => ({ x: p.x, label: p.label ?? `S${i + 1}` }))
  const n = axisLabels.length
  const labelIdxs =
    n <= 5
      ? axisLabels.map((_, i) => i)
      : [0, Math.floor(n / 4), Math.floor(n / 2), Math.floor((3 * n) / 4), n - 1]

  return (
    <svg
      className="line-chart"
      width={chartWidth}
      height={CHART_H}
      viewBox={`0 0 ${chartWidth} ${CHART_H}`}
      role="img"
      aria-label="Line chart"
    >
      <g transform={`translate(${M.left},${M.top})`}>
        {gridVals.map((v, gi) => {
          const y = yScale(v)
          return (
            <g key={gi}>
              <line
                x1={0}
                y1={y}
                x2={innerW}
                y2={y}
                stroke="#CBD5E1"
                strokeWidth={0.5}
                strokeDasharray={gi === 0 ? undefined : '4 3'}
              />
              <text x={-6} y={y + 4} textAnchor="end" fontSize={9} fill="#94A3B8">
                {formatY(v)}
              </text>
            </g>
          )
        })}

        <line x1={0} y1={0} x2={0} y2={innerH} stroke="#94A3B8" strokeWidth={1} />
        <line x1={0} y1={innerH} x2={innerW} y2={innerH} stroke="#94A3B8" strokeWidth={1} />

        {series.map((s, si) => {
          if (!s.points.length) return null
          const mapped = s.points.map((p) => ({ px: xScale(p.x), py: yScale(p.y) }))
          const pathD = mapped
            .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.px.toFixed(1)},${p.py.toFixed(1)}`)
            .join(' ')
          return (
            <g key={si}>
              <path
                d={pathD}
                fill="none"
                stroke={s.color}
                strokeWidth={1.5}
                strokeDasharray={s.dashed ? '5 3' : undefined}
              />
              {mapped.map((p, i) => (
                <circle key={i} cx={p.px} cy={p.py} r={2.5} fill={s.color} />
              ))}
            </g>
          )
        })}

        {labelIdxs.map((i) => (
          <text
            key={i}
            x={xScale(axisLabels[i]?.x ?? i)}
            y={innerH + 14}
            textAnchor="middle"
            fontSize={9}
            fill="#64748B"
          >
            {axisLabels[i]?.label ?? ''}
          </text>
        ))}
      </g>
    </svg>
  )
}
