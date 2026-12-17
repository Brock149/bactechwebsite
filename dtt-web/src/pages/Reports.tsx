import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LineChart, type ChartPoint, type ChartSeries } from '../components/LineChart'
import { exportReportPdf } from '../lib/reportPdf'
import { learnerPlural, learnerSingular } from '../lib/roleLabels'
import { formatSessionLogDuration } from '../lib/sessionDuration'
import {
  useAdminStore,
  type CardAccuracyItem,
  type ClientProfile,
  type ClientReportSummary,
  type MissTries,
  type SessionSeriesItem,
} from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

/** Same palette as Expo dtt-admin — accent for the active array-size filter. */
const SIZE_COLORS = ['#1E293B', '#2563EB', '#D97706', '#059669', '#7C3AED', '#DB2777', '#0891B2']

type ListExpand = 'short' | 'more' | 'all'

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

/** Clean clinical sessions only — messy / shuffle stay out of summary numbers. */
function isSummarySession(s: SessionSeriesItem): boolean {
  return !s.messy && !s.shuffle_mode
}

function summarizeCleanSessions(
  series: SessionSeriesItem[],
  days: number,
): ClientReportSummary | null {
  const clean = series.filter(isSummarySession)
  if (clean.length === 0) return null

  const totalCardsPlayed = clean.reduce((sum, s) => sum + (s.total_correct || 0), 0)
  const correctFirstTry = clean.reduce((sum, s) => sum + (s.correct_first_try || 0), 0)
  const incorrectTrials = Math.max(0, totalCardsPlayed - correctFirstTry)
  const accuracy = totalCardsPlayed > 0 ? (correctFirstTry / totalCardsPlayed) * 100 : 0
  const errorRate = totalCardsPlayed > 0 ? (incorrectTrials / totalCardsPlayed) * 100 : 0
  const bestStreak = clean.reduce((max, s) => Math.max(max, s.longest_streak || 0), 0)
  const avgStreak =
    clean.length > 0
      ? Math.round(
          (clean.reduce((sum, s) => sum + (s.longest_streak || 0), 0) / clean.length) * 10,
        ) / 10
      : 0

  const correctMs = clean
    .map((s) => s.avg_response_correct_ms)
    .filter((v): v is number => v != null && v > 0)
  const incorrectMs = clean
    .map((s) => s.avg_response_incorrect_ms)
    .filter((v): v is number => v != null && v > 0)
  const durations = clean
    .map((s) => s.duration_seconds ?? s.fallback_duration_seconds)
    .filter((v): v is number => v != null && v > 0)

  const avg = (vals: number[]) =>
    vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0

  return {
    sessions: clean.length,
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
    messySessions: 0,
    shuffleSessions: 0,
    days,
  }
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
    clientReport,
    sessionSeries,
    cardAccuracy,
    arrayBreakdown,
    messyBreakdown,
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
  const [selectedArraySize, setSelectedArraySize] = useState<number | null>(null)
  const [worstExpand, setWorstExpand] = useState<ListExpand>('short')
  const [bestExpand, setBestExpand] = useState<ListExpand>('short')
  const [logExpand, setLogExpand] = useState<ListExpand>('short')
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
  }, [loadingReport, client?.id])

  const onPickClient = (next: ClientProfile) => {
    selectClient(next)
    setPresetId(null)
    setWorstExpand('short')
    setBestExpand('short')
    setLogExpand('short')
  }

  const cleanSeries = useMemo(
    () => sessionSeries.filter(isSummarySession),
    [sessionSeries],
  )

  const report =
    summarizeCleanSessions(sessionSeries, days) ??
    (clientReport && clientReport.sessions === 0 ? clientReport : null)

  const recovery = attemptRecovery(missTries)
  const programName = presetId
    ? (presets.find((p) => p.id === presetId)?.name ?? 'Preset')
    : 'Everything'

  const arraySizes = useMemo(
    () => [...new Set(cleanSeries.map((s) => s.num_pairs))].sort((a, b) => a - b),
    [cleanSeries],
  )

  useEffect(() => {
    if (arraySizes.length === 0) {
      setSelectedArraySize(null)
      return
    }
    if (selectedArraySize == null || !arraySizes.includes(selectedArraySize)) {
      setSelectedArraySize(arraySizes[0])
    }
  }, [arraySizes, selectedArraySize])

  const sizeSeries = useMemo(
    () =>
      selectedArraySize == null
        ? []
        : cleanSeries.filter((s) => s.num_pairs === selectedArraySize),
    [cleanSeries, selectedArraySize],
  )

  const xLabels = useMemo(
    () => sizeSeries.map((s, i) => ({ x: i, label: fmtDateShort(s.started_at) })),
    [sizeSeries],
  )

  const accuracySeries: ChartSeries[] = useMemo(() => {
    if (selectedArraySize == null || sizeSeries.length === 0) return []
    const colorIndex = Math.max(0, arraySizes.indexOf(selectedArraySize))
    return [
      {
        color: SIZE_COLORS[colorIndex % SIZE_COLORS.length],
        points: sizeSeries.map((s, i) => ({
          x: i,
          y: s.accuracy,
          label: fmtDateShort(s.started_at),
        })),
      },
    ]
  }, [arraySizes, selectedArraySize, sizeSeries])

  const correctRespPts: ChartPoint[] = useMemo(
    () =>
      sizeSeries
        .map((s, i) => ({
          x: i,
          y: (s.avg_response_correct_ms ?? 0) / 1000,
          label: `S${i + 1}`,
        }))
        .filter((p) => p.y > 0),
    [sizeSeries],
  )

  const incorrectRespPts: ChartPoint[] = useMemo(
    () =>
      sizeSeries
        .map((s, i) => ({
          x: i,
          y: (s.avg_response_incorrect_ms ?? 0) / 1000,
          label: `S${i + 1}`,
        }))
        .filter((p) => p.y > 0),
    [sizeSeries],
  )

  const maxResp = Math.max(
    ...correctRespPts.map((p) => p.y),
    ...incorrectRespPts.map((p) => p.y),
    1,
  )

  const worstAll = cardAccuracy
  const bestAll = useMemo(() => [...cardAccuracy].reverse(), [cardAccuracy])
  const worstLimit = listLimit(worstExpand, 7, 15)
  const bestLimit = listLimit(bestExpand, 7, 15)
  const worstCards = worstAll.slice(0, worstLimit)
  const bestCards = bestAll.slice(0, bestLimit)

  const sessionLog = useMemo(() => [...sessionSeries].reverse(), [sessionSeries])
  const logLimit = listLimit(logExpand, 8, 30)
  const visibleLog = sessionLog.slice(0, logLimit)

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
      series: cleanSeries,
      arrayBreakdown,
      messyBreakdown,
      cards: cardAccuracy,
      recovery,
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
              eventually made. Summary excludes messy and shuffle sessions.
            </p>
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

          {!report || report.sessions === 0 ? (
            <p className="muted">
              No clean sessions in the selected period (messy / shuffle sessions are hidden from
              summary).
            </p>
          ) : (
            <div ref={chartHostRef}>
              <Section title="1. Summary Statistics">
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
                        ? formatSessionLogDuration(Math.round(report.avgSessionDurationSec)).text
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
                        ? formatSessionLogDuration(Math.round(report.avgSessionDurationSec)).text
                        : '—'
                    }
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
                      Percents are of first-try misses (ABA): of trials missed on the first press,
                      how many were correct on the second try, and how many on the third.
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

              <Section title="2. Accuracy by array size">
                {arraySizes.length === 0 ? (
                  <p className="chart-empty">Need a finished clean session to plot.</p>
                ) : (
                  <>
                    <p className="table-note">
                      Each dot is one session&apos;s first-try accuracy (ABA). Pick one array size
                      so boards of the same difficulty stay comparable.
                    </p>
                    {sizeFilterButtons}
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

              <Section title="3. Response Time (s) — correct vs. incorrect">
                {arraySizes.length === 0 ? (
                  <p className="chart-empty">Insufficient response time data to plot.</p>
                ) : (
                  <>
                    <p className="table-note">Same array-size filter as the accuracy chart above.</p>
                    {sizeFilterButtons}
                    {correctRespPts.length < 2 && incorrectRespPts.length < 2 ? (
                      <p className="chart-empty">Insufficient response time data for this size.</p>
                    ) : (
                      <>
                        <div className="legend-row">
                          <span className="legend-item">
                            <span className="legend-swatch" style={{ background: '#1E293B' }} />
                            Correct response
                          </span>
                          <span className="legend-item">
                            <span className="legend-swatch" style={{ background: '#94A3B8' }} />
                            Incorrect response (dashed)
                          </span>
                        </div>
                        <LineChart
                          series={[
                            { points: correctRespPts, color: '#1E293B' },
                            { points: incorrectRespPts, color: '#94A3B8', dashed: true },
                          ]}
                          xLabels={xLabels}
                          chartWidth={chartWidth}
                          yMax={Math.ceil(maxResp * 1.1) || 5}
                          yMin={0}
                          formatY={(v) => `${v.toFixed(1)}s`}
                        />
                      </>
                    )}
                  </>
                )}
              </Section>

              <Section title="4. Array size inside this program">
                {arrayBreakdown.length === 0 ? (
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
                        {arrayBreakdown.map((row) => (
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

              <Section title="5. Breakdown by Display Condition">
                {messyBreakdown.length === 0 ? (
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
                        {messyBreakdown.map((r, i) => (
                          <tr key={i}>
                            <td>{r.messy ? 'Messy' : 'Normal'}</td>
                            <td>{r.sessions}</td>
                            <td style={{ fontWeight: 700 }}>{r.avg_accuracy ?? '—'}%</td>
                            <td>{msToSec(r.avg_correct_ms)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>

              <Section title="6. Struggling With — Worst to Best">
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
                title={`8. Session Log — ${sessionSeries.length} total (most recent first)`}
              >
                <p className="table-note">
                  Config: [pairs] cards · messy · shuffle | 1st/Total = first-try correct / cards
                  played. Messy / shuffle still appear here; they are excluded from summary stats
                  above.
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
                            No sessions in this period.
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
