import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LineChart, type ChartPoint, type ChartSeries } from '../components/LineChart'
import { exportReportPdf } from '../lib/reportPdf'
import { learnerPlural, learnerSingular } from '../lib/roleLabels'
import { formatSessionLogDuration } from '../lib/sessionDuration'
import {
  useAdminStore,
  type ArraySizeBreakdown,
  type CardAccuracyItem,
  type ClientProfile,
  type ClientReportSummary,
  type MissTries,
  type SessionSeriesItem,
} from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

/** Same palette as Expo dtt-admin — accent for the active array-size filter. */
const SIZE_COLORS = ['#1E293B', '#2563EB', '#D97706', '#059669', '#7C3AED', '#DB2777', '#0891B2']

type SessionMode = 'normal' | 'messy' | 'shuffle'
type ListExpand = 'short' | 'more' | 'all'

const MODE_COLORS: Record<SessionMode, string> = {
  normal: '#1E293B',
  messy: '#D97706',
  shuffle: '#7C3AED',
}

const MODE_LABELS: Record<SessionMode, string> = {
  normal: 'Normal',
  messy: 'Messy',
  shuffle: 'Shuffle',
}

const ALL_MODES: SessionMode[] = ['normal', 'messy', 'shuffle']

function msToSec(ms: number | null | undefined): string {
  if (ms == null || ms === 0) return '—'
  return `${(ms / 1000).toFixed(2)}s`
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function fmtDateShort(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

/** First-try / error %: green when strong, otherwise neutral — never red/yellow. */
function accuracyColor(pct: number): string {
  if (pct >= 80) return '#059669'
  return '#1E293B'
}

function matchesMode(s: SessionSeriesItem, mode: SessionMode): boolean {
  if (mode === 'normal') return !s.messy && !s.shuffle_mode
  if (mode === 'messy') return !!s.messy
  return !!s.shuffle_mode
}

function modeCounts(series: SessionSeriesItem[]): Record<SessionMode, number> {
  return {
    normal: series.filter((s) => matchesMode(s, 'normal')).length,
    messy: series.filter((s) => matchesMode(s, 'messy')).length,
    shuffle: series.filter((s) => matchesMode(s, 'shuffle')).length,
  }
}

function pickDefaultMode(series: SessionSeriesItem[]): SessionMode {
  const counts = modeCounts(series)
  if (counts.normal > 0) return 'normal'
  if (counts.messy > 0) return 'messy'
  if (counts.shuffle > 0) return 'shuffle'
  return 'normal'
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="report-section">
      <h2 className="report-section-title">{title}</h2>
      {children}
    </section>
  )
}

function KvRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="kv-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function ShowMoreControls({
  expand,
  onChange,
  total,
  shortCount,
  moreCount,
}: {
  expand: ListExpand
  onChange: (next: ListExpand) => void
  total: number
  shortCount: number
  moreCount: number
}) {
  if (total <= shortCount) return null
  return (
    <div className="show-more-row">
      {expand !== 'short' && (
        <button type="button" className="btn secondary" onClick={() => onChange('short')}>
          Show less
        </button>
      )}
      {expand === 'short' && (
        <button type="button" className="btn secondary" onClick={() => onChange('more')}>
          Show more ({Math.min(moreCount, total)})
        </button>
      )}
      {expand === 'more' && total > moreCount && (
        <button type="button" className="btn secondary" onClick={() => onChange('all')}>
          Show all ({total})
        </button>
      )}
      {expand === 'all' && total > moreCount && (
        <button type="button" className="btn secondary" onClick={() => onChange('more')}>
          Show {moreCount}
        </button>
      )}
    </div>
  )
}

function listLimit(expand: ListExpand, shortCount: number, moreCount: number): number {
  if (expand === 'short') return shortCount
  if (expand === 'more') return moreCount
  return Number.POSITIVE_INFINITY
}

function summarizeSessions(
  series: SessionSeriesItem[],
  days: number,
  allSeries: SessionSeriesItem[],
): ClientReportSummary | null {
  if (series.length === 0) return null

  const totalCardsPlayed = series.reduce((sum, s) => sum + (s.total_correct || 0), 0)
  const correctFirstTry = series.reduce((sum, s) => sum + (s.correct_first_try || 0), 0)
  const incorrectTrials = Math.max(0, totalCardsPlayed - correctFirstTry)
  const accuracy = totalCardsPlayed > 0 ? (correctFirstTry / totalCardsPlayed) * 100 : 0
  const errorRate = totalCardsPlayed > 0 ? (incorrectTrials / totalCardsPlayed) * 100 : 0
  const bestStreak = series.reduce((max, s) => Math.max(max, s.longest_streak || 0), 0)
  const avgStreak =
    series.length > 0
      ? Math.round(
          (series.reduce((sum, s) => sum + (s.longest_streak || 0), 0) / series.length) * 10,
        ) / 10
      : 0

  const correctMs = series
    .map((s) => s.avg_response_correct_ms)
    .filter((v): v is number => v != null && v > 0)
  const incorrectMs = series
    .map((s) => s.avg_response_incorrect_ms)
    .filter((v): v is number => v != null && v > 0)
  const durations = series
    .map((s) => s.duration_seconds ?? s.fallback_duration_seconds)
    .filter((v): v is number => v != null && v > 0)

  const avg = (vals: number[]) =>
    vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0

  const counts = modeCounts(allSeries)

  return {
    sessions: series.length,
    totalCardsPlayed,
    correctFirstTry,
    incorrectTrials,
    totalIncorrectPresses: 0,
    accuracy: Math.round(accuracy * 10) / 10,
    errorRate: Math.round(errorRate * 10) / 10,
    bestStreak,
    avgStreak,
    avgCorrectResponseMs: avg(correctMs),
    avgIncorrectResponseMs: avg(incorrectMs),
    avgSessionDurationSec: avg(durations),
    messySessions: counts.messy,
    shuffleSessions: counts.shuffle,
    days,
  }
}

function arrayBreakdownFromSeries(series: SessionSeriesItem[]): ArraySizeBreakdown[] {
  const map = new Map<number, SessionSeriesItem[]>()
  for (const s of series) {
    const list = map.get(s.num_pairs) ?? []
    list.push(s)
    map.set(s.num_pairs, list)
  }
  const mean = (vals: number[]) =>
    vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0

  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([num_pairs, rows]) => {
      const msVals = rows
        .map((r) => r.avg_response_correct_ms)
        .filter((v): v is number => v != null && v > 0)
      return {
        num_pairs,
        sessions: rows.length,
        avg_accuracy: mean(rows.map((r) => r.accuracy)),
        avg_correct_ms: msVals.length
          ? Math.round(msVals.reduce((a, b) => a + b, 0) / msVals.length)
          : null,
        avg_streak: mean(rows.map((r) => r.longest_streak || 0)),
      }
    })
}

function displayConditionRows(series: SessionSeriesItem[]) {
  return ALL_MODES.map((mode) => {
    const rows = series.filter((s) => matchesMode(s, mode))
    if (rows.length === 0) {
      return { mode, sessions: 0, avg_accuracy: null as number | null, avg_correct_ms: null as number | null }
    }
    const msVals = rows
      .map((r) => r.avg_response_correct_ms)
      .filter((v): v is number => v != null && v > 0)
    const avgAcc =
      Math.round((rows.reduce((sum, r) => sum + r.accuracy, 0) / rows.length) * 10) / 10
    return {
      mode,
      sessions: rows.length,
      avg_accuracy: avgAcc,
      avg_correct_ms: msVals.length
        ? Math.round(msVals.reduce((a, b) => a + b, 0) / msVals.length)
        : null,
    }
  }).filter((r) => r.sessions > 0)
}

/** Of first-try misses: how many recovered on 2nd / 3rd press (ABA recovery). */
function attemptRecovery(missTries: MissTries | null): {
  firstTryMisses: number
  secondCorrect: number
  thirdCorrect: number
  secondPct: number | null
  thirdPct: number | null
} | null {
  if (!missTries) return null
  const firstTryMisses = missTries.try1
  const secondCorrect = Math.max(0, missTries.try1 - missTries.try2)
  const thirdCorrect = Math.max(0, missTries.try2 - missTries.try3)
  const pct = (n: number) =>
    firstTryMisses > 0 ? Math.round((n / firstTryMisses) * 1000) / 10 : null
  return {
    firstTryMisses,
    secondCorrect,
    thirdCorrect,
    secondPct: pct(secondCorrect),
    thirdPct: pct(thirdCorrect),
  }
}

function CardAccuracyTable({
  rows,
  emptyNote,
  startIndex = 0,
}: {
  rows: CardAccuracyItem[]
  emptyNote: string
  startIndex?: number
}) {
  if (rows.length === 0) {
    return <p className="chart-empty">{emptyNote}</p>
  }
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            <th>#</th>
            <th>Card</th>
            <th>Trials</th>
            <th>✓ 1st</th>
            <th>Incorrect</th>
            <th>Acc%</th>
            <th>Avg Resp</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.card_id ?? i}>
              <td className="muted">{startIndex + i + 1}</td>
              <td>{r.card_label ?? '—'}</td>
              <td>{r.total_shown}</td>
              <td>{r.correct}</td>
              <td>{r.incorrect}</td>
              <td style={{ color: accuracyColor(r.accuracy), fontWeight: 700 }}>
                {r.accuracy}%
              </td>
              <td>{msToSec(r.avg_response_ms)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ReportsPage() {
  const profile = useAuthStore((s) => s.profile)
  const {
    clients,
    fetchClients,
    selectedClient,
    selectClient,
    sessionSeries,
    cardAccuracy,
    missTries,
    loadingReport,
    fetchClientReport,
    presets,
    fetchPresets,
    presetFilterReady,
  } = useAdminStore()

  const [days, setDays] = useState(30)
  const [presetId, setPresetId] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<SessionMode>('normal')
  const [overlayMode, setOverlayMode] = useState<SessionMode | null>(null)
  const [selectedArraySize, setSelectedArraySize] = useState<number | null>(null)
  const [worstExpand, setWorstExpand] = useState<ListExpand>('short')
  const [bestExpand, setBestExpand] = useState<ListExpand>('short')
  const [logExpand, setLogExpand] = useState<ListExpand>('short')
  const [modeInitialized, setModeInitialized] = useState(false)
  const chartHostRef = useRef<HTMLDivElement>(null)
  const [chartWidth, setChartWidth] = useState(640)
  const learnerWord = learnerSingular(profile?.role, true)
  const learnersWord = learnerPlural(profile?.role)

  useEffect(() => {
    if (profile?.id) void fetchClients(profile.id)
  }, [profile?.id, fetchClients])

  const client = selectedClient ?? clients[0] ?? null

  useEffect(() => {
    if (!selectedClient && clients[0]) selectClient(clients[0])
  }, [clients, selectedClient, selectClient])

  const load = useCallback(() => {
    if (!client?.id) return
    void fetchClientReport(client.id, days, presetId)
    void fetchPresets(client.id)
  }, [client?.id, days, presetId, fetchClientReport, fetchPresets])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const el = chartHostRef.current
    if (!el) return
    const measure = () => setChartWidth(Math.max(280, el.clientWidth))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [loadingReport, client?.id, viewMode])

  const onPickClient = (next: ClientProfile) => {
    selectClient(next)
    setPresetId(null)
    setWorstExpand('short')
    setBestExpand('short')
    setLogExpand('short')
    setModeInitialized(false)
    setOverlayMode(null)
  }

  const counts = useMemo(() => modeCounts(sessionSeries), [sessionSeries])

  useEffect(() => {
    if (loadingReport || modeInitialized) return
    if (sessionSeries.length === 0) return
    setViewMode(pickDefaultMode(sessionSeries))
    setModeInitialized(true)
  }, [loadingReport, modeInitialized, sessionSeries])

  useEffect(() => {
    if (overlayMode === viewMode) setOverlayMode(null)
  }, [viewMode, overlayMode])

  const viewSeries = useMemo(
    () => sessionSeries.filter((s) => matchesMode(s, viewMode)),
    [sessionSeries, viewMode],
  )

  const overlaySeries = useMemo(
    () => (overlayMode ? sessionSeries.filter((s) => matchesMode(s, overlayMode)) : []),
    [sessionSeries, overlayMode],
  )

  const report = summarizeSessions(viewSeries, days, sessionSeries)

  const recovery = attemptRecovery(missTries)
  const programName = presetId
    ? (presets.find((p) => p.id === presetId)?.name ?? 'Preset')
    : 'Everything'

  const arraySizes = useMemo(() => {
    const sizes = new Set<number>()
    for (const s of viewSeries) sizes.add(s.num_pairs)
    for (const s of overlaySeries) sizes.add(s.num_pairs)
    return [...sizes].sort((a, b) => a - b)
  }, [viewSeries, overlaySeries])

  useEffect(() => {
    if (arraySizes.length === 0) {
      setSelectedArraySize(null)
      return
    }
    if (selectedArraySize == null || !arraySizes.includes(selectedArraySize)) {
      setSelectedArraySize(arraySizes[0])
    }
  }, [arraySizes, selectedArraySize])

  const viewSizeSeries = useMemo(
    () =>
      selectedArraySize == null
        ? []
        : viewSeries.filter((s) => s.num_pairs === selectedArraySize),
    [viewSeries, selectedArraySize],
  )

  const overlaySizeSeries = useMemo(
    () =>
      selectedArraySize == null || !overlayMode
        ? []
        : overlaySeries.filter((s) => s.num_pairs === selectedArraySize),
    [overlaySeries, overlayMode, selectedArraySize],
  )

  const xLabels = useMemo(() => {
    const longest =
      viewSizeSeries.length >= overlaySizeSeries.length ? viewSizeSeries : overlaySizeSeries
    return longest.map((s, i) => ({ x: i, label: fmtDateShort(s.started_at) }))
  }, [viewSizeSeries, overlaySizeSeries])

  const accuracySeries: ChartSeries[] = useMemo(() => {
    if (selectedArraySize == null) return []
    const colorIndex = Math.max(0, arraySizes.indexOf(selectedArraySize))
    const out: ChartSeries[] = []
    if (viewSizeSeries.length > 0) {
      out.push({
        color: overlayMode
          ? MODE_COLORS[viewMode]
          : SIZE_COLORS[colorIndex % SIZE_COLORS.length],
        label: MODE_LABELS[viewMode],
        points: viewSizeSeries.map((s, i) => ({
          x: i,
          y: s.accuracy,
          label: fmtDateShort(s.started_at),
        })),
      })
    }
    if (overlayMode && overlaySizeSeries.length > 0) {
      out.push({
        color: MODE_COLORS[overlayMode],
        dashed: true,
        label: MODE_LABELS[overlayMode],
        points: overlaySizeSeries.map((s, i) => ({
          x: i,
          y: s.accuracy,
          label: fmtDateShort(s.started_at),
        })),
      })
    }
    return out
  }, [
    arraySizes,
    selectedArraySize,
    viewSizeSeries,
    overlaySizeSeries,
    viewMode,
    overlayMode,
  ])

  const correctRespPts: ChartPoint[] = useMemo(
    () =>
      viewSizeSeries
        .map((s, i) => ({
          x: i,
          y: (s.avg_response_correct_ms ?? 0) / 1000,
          label: `S${i + 1}`,
        }))
        .filter((p) => p.y > 0),
    [viewSizeSeries],
  )

  const incorrectRespPts: ChartPoint[] = useMemo(
    () =>
      viewSizeSeries
        .map((s, i) => ({
          x: i,
          y: (s.avg_response_incorrect_ms ?? 0) / 1000,
          label: `S${i + 1}`,
        }))
        .filter((p) => p.y > 0),
    [viewSizeSeries],
  )

  const overlayCorrectRespPts: ChartPoint[] = useMemo(
    () =>
      overlaySizeSeries
        .map((s, i) => ({
          x: i,
          y: (s.avg_response_correct_ms ?? 0) / 1000,
          label: `S${i + 1}`,
        }))
        .filter((p) => p.y > 0),
    [overlaySizeSeries],
  )

  const responseSeries: ChartSeries[] = useMemo(() => {
    const out: ChartSeries[] = [
      {
        points: correctRespPts,
        color: overlayMode ? MODE_COLORS[viewMode] : '#1E293B',
        label: overlayMode ? `${MODE_LABELS[viewMode]} correct` : 'Correct response',
      },
      {
        points: incorrectRespPts,
        color: overlayMode ? MODE_COLORS[viewMode] : '#94A3B8',
        dashed: true,
        label: overlayMode ? `${MODE_LABELS[viewMode]} incorrect` : 'Incorrect response',
      },
    ]
    if (overlayMode && overlayCorrectRespPts.length > 0) {
      out.push({
        points: overlayCorrectRespPts,
        color: MODE_COLORS[overlayMode],
        dashed: true,
        label: `${MODE_LABELS[overlayMode]} correct`,
      })
    }
    return out
  }, [correctRespPts, incorrectRespPts, overlayCorrectRespPts, overlayMode, viewMode])

  const maxResp = Math.max(
    ...correctRespPts.map((p) => p.y),
    ...incorrectRespPts.map((p) => p.y),
    ...overlayCorrectRespPts.map((p) => p.y),
    1,
  )

  const filteredArrayBreakdown = useMemo(
    () => arrayBreakdownFromSeries(viewSeries),
    [viewSeries],
  )

  const displayRows = useMemo(() => displayConditionRows(sessionSeries), [sessionSeries])

  const worstAll = cardAccuracy
  const bestAll = useMemo(() => [...cardAccuracy].reverse(), [cardAccuracy])
  const worstLimit = listLimit(worstExpand, 7, 15)
  const bestLimit = listLimit(bestExpand, 7, 15)
  const worstCards = worstAll.slice(0, worstLimit)
  const bestCards = bestAll.slice(0, bestLimit)

  const sessionLog = useMemo(() => [...viewSeries].reverse(), [viewSeries])
  const logLimit = listLimit(logExpand, 8, 30)
  const visibleLog = sessionLog.slice(0, logLimit)

  const modeLabel = MODE_LABELS[viewMode]
  const hasAnySessions = sessionSeries.length > 0

  const onExportPdf = async () => {
    if (!client || !report || report.sessions === 0) return
    setExporting(true)
    setExportError(null)
    const { error } = await exportReportPdf({
      clientName: client.name,
      learnerLabel: learnerWord,
      programName: presetFilterReady ? programName : 'Everything',
      days,
      generatedAt: new Date().toLocaleString(),
      report,
      series: viewSeries,
      arrayBreakdown: filteredArrayBreakdown,
      messyBreakdown: displayRows.map((r) => ({
        messy: r.mode === 'messy',
        sessions: r.sessions,
        avg_accuracy: r.avg_accuracy ?? 0,
        avg_correct_ms: r.avg_correct_ms,
        avg_streak: 0,
        conditionLabel: MODE_LABELS[r.mode],
      })),
      cards: cardAccuracy,
      recovery,
      viewModeLabel: modeLabel,
      overlayModeLabel: overlayMode ? MODE_LABELS[overlayMode] : null,
    })
    setExporting(false)
    if (error) setExportError(error)
  }

  const generatedAtLabel = new Date().toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  if (clients.length === 0) {
    return (
      <div className="empty card">
        <h3>No {learnersWord.toLowerCase()} yet</h3>
        <p>Add a {learnerWord.toLowerCase()} first, then session reports will show here.</p>
      </div>
    )
  }

  const sizeFilterButtons =
    arraySizes.length === 0 ? null : (
      <div className="segmented array-size-filter" role="group" aria-label="Array size">
        {arraySizes.map((size, i) => (
          <button
            key={size}
            type="button"
            className={selectedArraySize === size ? 'on' : ''}
            style={
              selectedArraySize === size
                ? {
                    background: SIZE_COLORS[i % SIZE_COLORS.length],
                    borderColor: SIZE_COLORS[i % SIZE_COLORS.length],
                  }
                : undefined
            }
            onClick={() => setSelectedArraySize(size)}
          >
            {size}
          </button>
        ))}
      </div>
    )

  const modeToolbar = (
    <div className="mode-toolbar">
      <div className="mode-toolbar-group">
        <span className="mode-toolbar-label">View</span>
        <div className="segmented mode-filter" role="group" aria-label="Session mode">
          {ALL_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              className={viewMode === mode ? 'on' : ''}
              disabled={counts[mode] === 0 && mode !== viewMode}
              title={
                counts[mode] === 0
                  ? `No ${MODE_LABELS[mode].toLowerCase()} sessions in this period`
                  : undefined
              }
              onClick={() => {
                setViewMode(mode)
                setLogExpand('short')
              }}
            >
              {MODE_LABELS[mode]}
              <span className="mode-count">{counts[mode]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mode-toolbar-group">
        <span className="mode-toolbar-label">Overlay</span>
        <div className="segmented mode-filter" role="group" aria-label="Chart overlay mode">
          <button
            type="button"
            className={overlayMode == null ? 'on' : ''}
            onClick={() => setOverlayMode(null)}
          >
            Off
          </button>
          {ALL_MODES.filter((m) => m !== viewMode).map((mode) => (
            <button
              key={mode}
              type="button"
              className={overlayMode === mode ? 'on' : ''}
              disabled={counts[mode] === 0}
              title={
                counts[mode] === 0
                  ? `No ${MODE_LABELS[mode].toLowerCase()} sessions to overlay`
                  : `Compare ${MODE_LABELS[viewMode]} vs ${MODE_LABELS[mode]} on charts`
              }
              onClick={() => setOverlayMode(mode)}
            >
              {MODE_LABELS[mode]}
              <span className="mode-count">{counts[mode]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )

  return (
    <div>
      <h1 className="page-title">Reports</h1>
      <p className="page-hint">
        Clinical report layout matches the Expo DTT Admin: summary → charts → card strength →
        session log last.
      </p>

      <div className="toolbar">
        <div className="field" style={{ marginBottom: 0, minWidth: 220 }}>
          <label htmlFor="client">{learnerWord}</label>
          <select
            id="client"
            value={client?.id ?? ''}
            onChange={(e) => {
              const found = clients.find((c) => c.id === e.target.value)
              if (found) onPickClient(found)
            }}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="segmented">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              className={days === d ? 'on' : ''}
              onClick={() => setDays(d)}
            >
              {d}d
            </button>
          ))}
        </div>

        {presetFilterReady && presets.length > 0 && (
          <div className="field" style={{ marginBottom: 0, minWidth: 200 }}>
            <label htmlFor="preset">Program</label>
            <select
              id="preset"
              value={presetId ?? ''}
              onChange={(e) => setPresetId(e.target.value || null)}
            >
              <option value="">Everything</option>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <button className="btn secondary" type="button" onClick={load}>
          Refresh
        </button>
      </div>

      {presetFilterReady && (
        <p className="table-note">
          Everything mixes every program. Pick one preset to keep home and clinic apart. Charts show
          one array size at a time (first-try accuracy per session).
        </p>
      )}

      {!presetFilterReady && (
        <div className="warn-banner">
          Preset filtering is not available on this backend yet. Showing all sessions. Use the array
          size buttons on each chart to focus one board size.
        </div>
      )}

      {loadingReport ? (
        <p className="muted">Loading report…</p>
      ) : (
        <>
          <div className="report-header">
            <h2 className="report-title">Clinical data report</h2>
            <p className="report-meta">
              {learnerWord}: {client?.name ?? '—'}
            </p>
            <p className="report-meta">
              Program: {presetFilterReady ? programName : 'Everything'}
            </p>
            <p className="report-meta">
              Period: Last {days} days · Generated: {generatedAtLabel}
            </p>
            <p className="report-note">
              Accuracy definition (ABA DTT standard): correct on the first press only. A card is
              scored as incorrect if any retry was required, even if the correct match was
              eventually made. Summary and charts follow the View mode below
              {overlayMode ? ` (charts also overlay ${MODE_LABELS[overlayMode]})` : ''}.
            </p>
            {modeToolbar}
            {report && report.sessions > 0 && (
              <div className="export-row">
                <button
                  className="btn"
                  type="button"
                  disabled={exporting}
                  onClick={() => void onExportPdf()}
                >
                  {exporting ? 'Preparing…' : 'Export this view'}
                </button>
                <span className="muted export-hint">
                  Opens print preview — choose Save as PDF (same sections as mobile Admin).
                </span>
              </div>
            )}
            {exportError && <p className="error-text">{exportError}</p>}
          </div>

          {!hasAnySessions ? (
            <p className="muted">No sessions in the selected period.</p>
          ) : (
            <div ref={chartHostRef}>
              {!report || report.sessions === 0 ? (
                <p className="muted mode-empty">
                  No {modeLabel.toLowerCase()} sessions in this period. Switch View to Messy or
                  Shuffle (counts above), or widen the date range.
                </p>
              ) : (
                <>
                  <Section title={`1. Summary Statistics — ${modeLabel}`}>
                    <div className="stat-grid summary-stats">
                      <div className="stat-card highlight">
                        <span>First-try accuracy</span>
                        <strong style={{ color: accuracyColor(report.accuracy) }}>
                          {Math.round(report.accuracy)}%
                        </strong>
                        <em>
                          {report.correctFirstTry} / {report.totalCardsPlayed} cards
                        </em>
                      </div>
                      <div className="stat-card">
                        <span>Incorrect trials</span>
                        <strong style={{ color: accuracyColor(100 - report.errorRate) }}>
                          {report.incorrectTrials}{' '}
                          <small>({Math.round(report.errorRate)}%)</small>
                        </strong>
                        {recovery && recovery.firstTryMisses > 0 ? (
                          <em>
                            2nd attempt correct {recovery.secondPct ?? 0}% · 3rd{' '}
                            {recovery.thirdPct ?? 0}% of first-try misses
                          </em>
                        ) : (
                          <em>Of cards that needed a retry</em>
                        )}
                      </div>
                      <div className="stat-card">
                        <span>Best streak</span>
                        <strong>{report.bestStreak}</strong>
                      </div>
                      <div className="stat-card">
                        <span>Avg streak</span>
                        <strong>{report.avgStreak}</strong>
                      </div>
                      <div className="stat-card">
                        <span>Sessions</span>
                        <strong>{report.sessions}</strong>
                      </div>
                      <div className="stat-card">
                        <span>Cards played</span>
                        <strong>{report.totalCardsPlayed}</strong>
                      </div>
                      <div className="stat-card">
                        <span>Avg correct response</span>
                        <strong>{msToSec(report.avgCorrectResponseMs)}</strong>
                      </div>
                      <div className="stat-card">
                        <span>Avg incorrect response</span>
                        <strong>{msToSec(report.avgIncorrectResponseMs)}</strong>
                      </div>
                      <div className="stat-card">
                        <span>Avg session</span>
                        <strong>
                          {report.avgSessionDurationSec != null
                            ? formatSessionLogDuration(Math.round(report.avgSessionDurationSec))
                                .text
                            : '—'}
                        </strong>
                      </div>
                    </div>
                    <div className="kv-block">
                      <KvRow label="Total Sessions" value={String(report.sessions)} />
                      <KvRow label="Total Cards Played" value={String(report.totalCardsPlayed)} />
                      <KvRow
                        label="First-Try Correct"
                        value={`${report.correctFirstTry}  (${report.accuracy}%)`}
                      />
                      <KvRow
                        label="Incorrect Trials"
                        value={`${report.incorrectTrials}  (${report.errorRate}%)`}
                      />
                      {recovery && recovery.firstTryMisses > 0 && (
                        <>
                          <KvRow
                            label="Second Attempt Correct"
                            value={`${recovery.secondCorrect}  (${recovery.secondPct ?? 0}% of first-try misses)`}
                          />
                          <KvRow
                            label="Third Attempt Correct"
                            value={`${recovery.thirdCorrect}  (${recovery.thirdPct ?? 0}% of first-try misses)`}
                          />
                        </>
                      )}
                      <KvRow label="Best Streak" value={String(report.bestStreak)} />
                      <KvRow label="Avg Streak" value={String(report.avgStreak)} />
                      <KvRow
                        label="Avg Correct Response Time"
                        value={msToSec(report.avgCorrectResponseMs)}
                      />
                      <KvRow
                        label="Avg Incorrect Response Time"
                        value={msToSec(report.avgIncorrectResponseMs)}
                      />
                      <KvRow
                        label="Avg Session Duration"
                        value={
                          report.avgSessionDurationSec != null
                            ? formatSessionLogDuration(Math.round(report.avgSessionDurationSec))
                                .text
                            : '—'
                        }
                      />
                      <KvRow
                        label="All modes in period"
                        value={`Normal ${counts.normal} · Messy ${counts.messy} · Shuffle ${counts.shuffle}`}
                      />
                    </div>
                  </Section>

                  <Section title="After a miss — recovery on later tries">
                    {!recovery ? (
                      <p className="chart-empty">
                        Later-try recovery will show here after the miss-tries database update is
                        available.
                      </p>
                    ) : recovery.firstTryMisses === 0 ? (
                      <p className="chart-empty">No first-try misses in this period.</p>
                    ) : (
                      <>
                        <p className="table-note">
                          Percents are of first-try misses (ABA): of trials missed on the first
                          press, how many were correct on the second try, and how many on the third.
                          Recovery totals include every display mode in this period (not split by
                          View).
                        </p>
                        <div className="stat-grid">
                          <div className="stat-card">
                            <span>Second attempt correct</span>
                            <strong style={{ color: accuracyColor(recovery.secondPct ?? 0) }}>
                              {recovery.secondPct ?? 0}%
                            </strong>
                            <em>
                              {recovery.secondCorrect} / {recovery.firstTryMisses} first-try misses
                            </em>
                          </div>
                          <div className="stat-card">
                            <span>Third attempt correct</span>
                            <strong style={{ color: accuracyColor(recovery.thirdPct ?? 0) }}>
                              {recovery.thirdPct ?? 0}%
                            </strong>
                            <em>
                              {recovery.thirdCorrect} / {recovery.firstTryMisses} first-try misses
                            </em>
                          </div>
                        </div>
                      </>
                    )}
                  </Section>

                  <Section title={`2. Accuracy by array size — ${modeLabel}`}>
                    {arraySizes.length === 0 ? (
                      <p className="chart-empty">Need a finished session to plot.</p>
                    ) : (
                      <>
                        <p className="table-note">
                          Each dot is one session&apos;s first-try accuracy (ABA). Pick one array
                          size so boards of the same difficulty stay comparable
                          {overlayMode
                            ? `. Solid = ${MODE_LABELS[viewMode]}; dashed = ${MODE_LABELS[overlayMode]}.`
                            : '.'}
                        </p>
                        {sizeFilterButtons}
                        {overlayMode && (
                          <div className="legend-row">
                            <span className="legend-item">
                              <span
                                className="legend-swatch"
                                style={{ background: MODE_COLORS[viewMode] }}
                              />
                              {MODE_LABELS[viewMode]}
                            </span>
                            <span className="legend-item">
                              <span
                                className="legend-swatch"
                                style={{ background: MODE_COLORS[overlayMode] }}
                              />
                              {MODE_LABELS[overlayMode]} (overlay)
                            </span>
                          </div>
                        )}
                        {accuracySeries.every((s) => s.points.length === 0) ? (
                          <p className="chart-empty">No sessions for this array size.</p>
                        ) : (
                          <LineChart
                            series={accuracySeries}
                            xLabels={xLabels}
                            chartWidth={chartWidth}
                            yMax={100}
                            yMin={0}
                            formatY={(v) => `${v}%`}
                          />
                        )}
                      </>
                    )}
                  </Section>

                  <Section title={`3. Response Time (s) — correct vs. incorrect — ${modeLabel}`}>
                    {arraySizes.length === 0 ? (
                      <p className="chart-empty">Insufficient response time data to plot.</p>
                    ) : (
                      <>
                        <p className="table-note">Same array-size filter as the accuracy chart above.</p>
                        {sizeFilterButtons}
                        <div className="legend-row">
                          {overlayMode ? (
                            <>
                              <span className="legend-item">
                                <span
                                  className="legend-swatch"
                                  style={{ background: MODE_COLORS[viewMode] }}
                                />
                                {MODE_LABELS[viewMode]} correct / incorrect
                              </span>
                              <span className="legend-item">
                                <span
                                  className="legend-swatch"
                                  style={{ background: MODE_COLORS[overlayMode] }}
                                />
                                {MODE_LABELS[overlayMode]} correct (overlay)
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="legend-item">
                                <span className="legend-swatch" style={{ background: '#1E293B' }} />
                                Correct response
                              </span>
                              <span className="legend-item">
                                <span className="legend-swatch" style={{ background: '#94A3B8' }} />
                                Incorrect response (dashed)
                              </span>
                            </>
                          )}
                        </div>
                        {correctRespPts.length < 2 &&
                        incorrectRespPts.length < 2 &&
                        overlayCorrectRespPts.length < 2 ? (
                          <p className="chart-empty">Insufficient response time data for this size.</p>
                        ) : (
                          <LineChart
                            series={responseSeries}
                            xLabels={xLabels}
                            chartWidth={chartWidth}
                            yMax={Math.ceil(maxResp * 1.1) || 5}
                            yMin={0}
                            formatY={(v) => `${v.toFixed(1)}s`}
                          />
                        )}
                      </>
                    )}
                  </Section>

                  <Section title={`4. Array size inside this program — ${modeLabel}`}>
                    {filteredArrayBreakdown.length === 0 ? (
                      <p className="chart-empty">No breakdown data available.</p>
                    ) : (
                      <div className="table-wrap">
                        <table className="data">
                          <thead>
                            <tr>
                              <th>Cards</th>
                              <th>Total sessions</th>
                              <th>Accuracy%</th>
                              <th>Avg Resp</th>
                              <th>Avg Streak</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredArrayBreakdown.map((row) => (
                              <tr key={row.num_pairs}>
                                <td>{row.num_pairs}</td>
                                <td>{row.sessions}</td>
                                <td style={{ fontWeight: 700 }}>{row.avg_accuracy ?? '—'}%</td>
                                <td>{msToSec(row.avg_correct_ms)}</td>
                                <td>{row.avg_streak}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Section>
                </>
              )}

              <Section title="5. Breakdown by Display Condition">
                <p className="table-note">
                  All modes in this period (not limited to the View control). Use View / Overlay
                  above to compare how much worse Messy or Shuffle is on the charts.
                </p>
                {displayRows.length === 0 ? (
                  <p className="chart-empty">No breakdown data available.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="data">
                      <thead>
                        <tr>
                          <th>Condition</th>
                          <th>Total sessions</th>
                          <th>Accuracy%</th>
                          <th>Avg Resp</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayRows.map((r) => (
                          <tr key={r.mode}>
                            <td>{MODE_LABELS[r.mode]}</td>
                            <td>{r.sessions}</td>
                            <td style={{ fontWeight: 700 }}>
                              {r.avg_accuracy != null ? `${r.avg_accuracy}%` : '—'}
                            </td>
                            <td>{msToSec(r.avg_correct_ms)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>

              <Section title="6. Struggling With — Worst to Best">
                <p className="table-note">
                  Card lists include every display mode (backend does not tag cards by mode).
                </p>
                <CardAccuracyTable
                  rows={worstCards}
                  emptyNote="No card data. Sessions must use a custom dataset."
                />
                <ShowMoreControls
                  expand={worstExpand}
                  onChange={setWorstExpand}
                  total={worstAll.length}
                  shortCount={7}
                  moreCount={15}
                />
              </Section>

              <Section title="7. Strongest Cards — Best to Worst">
                <CardAccuracyTable
                  rows={bestCards}
                  emptyNote="No card data. Sessions must use a custom dataset."
                />
                <ShowMoreControls
                  expand={bestExpand}
                  onChange={setBestExpand}
                  total={bestAll.length}
                  shortCount={7}
                  moreCount={15}
                />
              </Section>

              <Section
                title={`8. Session Log — ${viewSeries.length} ${modeLabel.toLowerCase()} of ${sessionSeries.length} total (most recent first)`}
              >
                <p className="table-note">
                  Config: [pairs] cards · messy · shuffle | 1st/Total = first-try correct / cards
                  played. Log follows the View mode ({modeLabel}).
                </p>
                <div className="table-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th>Date/Time</th>
                        <th>Preset</th>
                        <th>Config</th>
                        <th>Acc%</th>
                        <th>1st/Total</th>
                        <th>Streak</th>
                        <th>Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleLog.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="muted">
                            No {modeLabel.toLowerCase()} sessions in this period.
                          </td>
                        </tr>
                      ) : (
                        visibleLog.map((s) => {
                          const duration = formatSessionLogDuration(s.duration_seconds, {
                            endedAt: s.ended_at,
                            fallbackSeconds: s.fallback_duration_seconds,
                          })
                          return (
                            <tr key={s.id}>
                              <td>{fmtDate(s.started_at)}</td>
                              <td>{s.preset_name ?? '—'}</td>
                              <td>
                                {s.num_pairs} cards
                                {s.messy ? ' · messy' : ''}
                                {s.shuffle_mode ? ' · shuffle' : ''}
                              </td>
                              <td
                                style={{
                                  fontWeight: 700,
                                  color: accuracyColor(Math.round(s.accuracy)),
                                }}
                              >
                                {Math.round(s.accuracy)}%
                              </td>
                              <td>
                                {s.correct_first_try}/{s.total_correct}
                              </td>
                              <td>{s.longest_streak}</td>
                              <td className={duration.incomplete ? 'muted' : undefined}>
                                {duration.text}
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <ShowMoreControls
                  expand={logExpand}
                  onChange={setLogExpand}
                  total={sessionLog.length}
                  shortCount={8}
                  moreCount={30}
                />
              </Section>
            </div>
          )}
        </>
      )}
    </div>
  )
}
