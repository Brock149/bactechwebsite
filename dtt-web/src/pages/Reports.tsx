import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LineChart, type ChartPoint, type ChartSeries } from '../components/LineChart'
import { exportReportPdf } from '../lib/reportPdf'
import { learnerPlural, learnerSingular } from '../lib/roleLabels'
import { formatSessionLogDuration } from '../lib/sessionDuration'
import { useAdminStore, type CardAccuracyItem, type ClientProfile } from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

/** Same palette as Expo dtt-admin — one color per array size line. */
const SIZE_COLORS = ['#1E293B', '#2563EB', '#D97706', '#059669', '#7C3AED', '#DB2777', '#0891B2']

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

/** ABA first-try accuracy coloring — matches mobile. */
function accuracyColor(pct: number): string {
  if (pct < 50) return '#EF4444'
  if (pct < 80) return '#F59E0B'
  return '#10B981'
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

function CardAccuracyTable({
  rows,
  emptyNote,
}: {
  rows: CardAccuracyItem[]
  emptyNote: string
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
            <th>Errors</th>
            <th>Acc%</th>
            <th>Avg Resp</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.card_id ?? i}>
              <td className="muted">{i + 1}</td>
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
  }

  const report = clientReport
  const programName = presetId
    ? (presets.find((p) => p.id === presetId)?.name ?? 'Preset')
    : 'Everything'

  // sessionSeries chronological (oldest → newest). Each point = session first-try accuracy.
  // Mobile splits into one series per array size (board difficulty), not 2nd/3rd-try overlays.
  const arraySizes = useMemo(
    () => [...new Set(sessionSeries.map((s) => s.num_pairs))].sort((a, b) => a - b),
    [sessionSeries],
  )

  const xLabels = useMemo(
    () => sessionSeries.map((s, i) => ({ x: i, label: fmtDateShort(s.started_at) })),
    [sessionSeries],
  )

  const accuracySeries: ChartSeries[] = useMemo(
    () =>
      arraySizes.map((size, colorIndex) => ({
        color: SIZE_COLORS[colorIndex % SIZE_COLORS.length],
        points: sessionSeries.flatMap((s, i) =>
          s.num_pairs === size
            ? [{ x: i, y: s.accuracy, label: fmtDateShort(s.started_at) }]
            : [],
        ),
      })),
    [arraySizes, sessionSeries],
  )

  const correctRespPts: ChartPoint[] = useMemo(
    () =>
      sessionSeries
        .map((s, i) => ({
          x: i,
          y: (s.avg_response_correct_ms ?? 0) / 1000,
          label: `S${i + 1}`,
        }))
        .filter((p) => p.y > 0),
    [sessionSeries],
  )

  const incorrectRespPts: ChartPoint[] = useMemo(
    () =>
      sessionSeries
        .map((s, i) => ({
          x: i,
          y: (s.avg_response_incorrect_ms ?? 0) / 1000,
          label: `S${i + 1}`,
        }))
        .filter((p) => p.y > 0),
    [sessionSeries],
  )

  const maxResp = Math.max(
    ...correctRespPts.map((p) => p.y),
    ...incorrectRespPts.map((p) => p.y),
    1,
  )

  const worstCards = cardAccuracy.slice(0, 15)
  const bestCards = [...cardAccuracy].reverse().slice(0, 15)
  const sessionLog = [...sessionSeries].reverse()

  const onExportPdf = async () => {
    if (!client || !clientReport || clientReport.sessions === 0) return
    setExporting(true)
    setExportError(null)
    const { error } = await exportReportPdf({
      clientName: client.name,
      learnerLabel: learnerWord,
      programName: presetFilterReady ? programName : 'Everything',
      days,
      generatedAt: new Date().toLocaleString(),
      report: clientReport,
      series: sessionSeries,
      arrayBreakdown,
      messyBreakdown,
      cards: cardAccuracy,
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
          Everything mixes every program. Pick one preset to keep home and clinic apart. Inside a
          preset, each array size is its own chart line (first-try accuracy per session).
        </p>
      )}

      {!presetFilterReady && (
        <div className="warn-banner">
          Preset filtering is not available on this backend yet. Showing all sessions. Array size
          is still drawn as separate lines.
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
              eventually made.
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
            <p className="muted">No sessions recorded in the selected period.</p>
          ) : (
            <div ref={chartHostRef}>
              {/* 1. Big summary stats first */}
              <Section title="1. Summary Statistics">
                <div className="stat-grid summary-stats">
                  <div className="stat-card highlight">
                    <span>First-try accuracy</span>
                    <strong>{Math.round(report.accuracy)}%</strong>
                    <em>
                      {report.correctFirstTry} / {report.totalCardsPlayed} cards
                    </em>
                  </div>
                  <div className="stat-card">
                    <span>Error trials (retry)</span>
                    <strong>
                      {report.incorrectTrials}{' '}
                      <small>({Math.round(report.errorRate)}%)</small>
                    </strong>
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
                  <div className="stat-card">
                    <span>Messy / shuffle</span>
                    <strong>
                      {report.messySessions} messy · {report.shuffleSessions} shuffle
                    </strong>
                  </div>
                  <div className="stat-card">
                    <span>Raw incorrect presses</span>
                    <strong>{report.totalIncorrectPresses}</strong>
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
                    label="Error Trials (retry required)"
                    value={`${report.incorrectTrials}  (${report.errorRate}%)`}
                  />
                  <KvRow
                    label="Raw Incorrect Presses"
                    value={String(report.totalIncorrectPresses)}
                  />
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
                  <KvRow
                    label="Sessions w/ Messy Mode"
                    value={`${report.messySessions} / ${report.sessions}`}
                  />
                  <KvRow
                    label="Sessions w/ Shuffle"
                    value={`${report.shuffleSessions} / ${report.sessions}`}
                  />
                </div>
              </Section>

              {/* Wrong presses by try (mobile section between summary and charts) */}
              <Section title="Wrong presses by try">
                {!missTries ? (
                  <p className="chart-empty">
                    Later misses will show here after the miss-tries database update is available.
                  </p>
                ) : (
                  <>
                    <p className="table-note">
                      A 1st miss is the first wrong drop or tap on that card. A 2nd miss is wrong
                      again after choices were removed. A 3rd miss is wrong once more.
                    </p>
                    <div className="stat-grid">
                      <div className="stat-card">
                        <span>1st miss</span>
                        <strong>{missTries.try1}</strong>
                      </div>
                      <div className="stat-card">
                        <span>2nd miss</span>
                        <strong>{missTries.try2}</strong>
                      </div>
                      <div className="stat-card">
                        <span>3rd miss</span>
                        <strong>{missTries.try3}</strong>
                      </div>
                      <div className="stat-card">
                        <span>4th+</span>
                        <strong>{missTries.try4plus}</strong>
                      </div>
                    </div>
                    {missTries.byCard
                      .filter((c) => c.try2 + c.try3 + c.try4plus > 0)
                      .map((c, i) => (
                        <p key={`${c.card_label}-${i}`} className="table-note">
                          {c.card_label}: 1st {c.try1}, 2nd {c.try2}, 3rd {c.try3}
                          {c.try4plus ? `, later ${c.try4plus}` : ''}
                        </p>
                      ))}
                  </>
                )}
              </Section>

              {/* 2. Accuracy trend — first-try % per session, one line per array size */}
              <Section title="2. Accuracy by array size — each color is one board size">
                {accuracySeries.every((s) => s.points.length === 0) ? (
                  <p className="chart-empty">Need a finished session to plot.</p>
                ) : (
                  <>
                    <p className="table-note">
                      Each dot is one session&apos;s first-try accuracy (ABA). Lines split by array
                      size so harder boards (more cards) stay comparable. Second/third-try rates are
                      not overlaid here — see Wrong presses by try above (same as mobile Admin).
                    </p>
                    <div className="legend-row">
                      {arraySizes.map((size, i) => (
                        <span key={size} className="legend-item">
                          <span
                            className="legend-swatch"
                            style={{
                              background: SIZE_COLORS[i % SIZE_COLORS.length],
                            }}
                          />
                          {size} cards
                        </span>
                      ))}
                    </div>
                    <LineChart
                      series={accuracySeries}
                      xLabels={xLabels}
                      chartWidth={chartWidth}
                      yMax={100}
                      yMin={0}
                      formatY={(v) => `${v}%`}
                    />
                  </>
                )}
              </Section>

              {/* 3. Response time */}
              <Section title="3. Response Time (s) — correct vs. incorrect per session">
                {correctRespPts.length < 2 && incorrectRespPts.length < 2 ? (
                  <p className="chart-empty">Insufficient response time data to plot.</p>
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
              </Section>

              {/* 4. Array size table */}
              <Section title="4. Array size inside this program">
                {arrayBreakdown.length === 0 ? (
                  <p className="chart-empty">No breakdown data available.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="data">
                      <thead>
                        <tr>
                          <th>Cards</th>
                          <th>N sessions</th>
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

              {/* 5. Messy vs normal */}
              <Section title="5. Breakdown by Display Condition">
                {messyBreakdown.length === 0 ? (
                  <p className="chart-empty">No breakdown data available.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="data">
                      <thead>
                        <tr>
                          <th>Condition</th>
                          <th>N sessions</th>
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

              {/* 6–7. Best / worst cards — green / orange / red */}
              <Section title="6. Struggling With — Worst to Best">
                <div className="card-tier-hint">
                  <span className="tier red">&lt;50% red</span>
                  <span className="tier orange">50–79% orange</span>
                  <span className="tier green">≥80% green</span>
                </div>
                <CardAccuracyTable
                  rows={worstCards}
                  emptyNote="No card data. Sessions must use a custom dataset."
                />
              </Section>

              <Section title="7. Strongest Cards — Best to Worst">
                <div className="card-tier-hint">
                  <span className="tier green">≥80% green</span>
                  <span className="tier orange">50–79% orange</span>
                  <span className="tier red">&lt;50% red</span>
                </div>
                <CardAccuracyTable
                  rows={bestCards}
                  emptyNote="No card data. Sessions must use a custom dataset."
                />
              </Section>

              {/* 8. Session log LAST — kept, not deleted */}
              <Section title={`8. Session Log — ${sessionSeries.length} total (most recent first)`}>
                <p className="table-note">
                  Config: [pairs] cards · messy · shuffle | 1st/Total = first-try correct / cards
                  played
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
                      {sessionLog.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="muted">
                            No sessions in this period.
                          </td>
                        </tr>
                      ) : (
                        sessionLog.map((s) => {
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
                              <td style={{ fontWeight: 700 }}>{Math.round(s.accuracy)}%</td>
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
              </Section>
            </div>
          )}
        </>
      )}
    </div>
  )
}
