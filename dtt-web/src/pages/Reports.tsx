import { useCallback, useEffect, useState } from 'react'
import { formatSessionLogDuration } from '../lib/sessionDuration'
import { useAdminStore, type ClientProfile } from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

function msToSec(ms: number | null | undefined): string {
  if (ms == null || ms === 0) return '—'
  return `${(ms / 1000).toFixed(2)}s`
}

function fmtDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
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
    missTries,
    loadingReport,
    fetchClientReport,
    presets,
    fetchPresets,
    presetFilterReady,
  } = useAdminStore()

  const [days, setDays] = useState(30)
  const [presetId, setPresetId] = useState<string | null>(null)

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

  const onPickClient = (next: ClientProfile) => {
    selectClient(next)
    setPresetId(null)
  }

  if (clients.length === 0) {
    return (
      <div className="empty card">
        <h3>No clients yet</h3>
        <p>Add a client first, then session reports will show here.</p>
      </div>
    )
  }

  return (
    <div>
      <h1 className="page-title">Reports</h1>
      <p className="page-hint">Session history and accuracy for the selected client.</p>

      <div className="toolbar">
        <div className="field" style={{ marginBottom: 0, minWidth: 220 }}>
          <label htmlFor="client">Client</label>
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

        {presets.length > 0 && (
          <div className="field" style={{ marginBottom: 0, minWidth: 200 }}>
            <label htmlFor="preset">Preset filter</label>
            <select
              id="preset"
              value={presetId ?? ''}
              onChange={(e) => setPresetId(e.target.value || null)}
              disabled={!presetFilterReady}
            >
              <option value="">All presets</option>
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

      {!presetFilterReady && (
        <div className="warn-banner">
          Preset filtering is not available on this backend yet. Showing all sessions.
        </div>
      )}

      {loadingReport ? (
        <p className="muted">Loading report…</p>
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat-card">
              <span>Sessions</span>
              <strong>{clientReport?.sessions ?? 0}</strong>
            </div>
            <div className="stat-card">
              <span>Accuracy</span>
              <strong>
                {clientReport ? `${Math.round(clientReport.accuracy)}%` : '—'}
              </strong>
            </div>
            <div className="stat-card">
              <span>Best streak</span>
              <strong>{clientReport?.bestStreak ?? '—'}</strong>
            </div>
            <div className="stat-card">
              <span>Cards played</span>
              <strong>{clientReport?.totalCardsPlayed ?? 0}</strong>
            </div>
            <div className="stat-card">
              <span>Avg correct</span>
              <strong>{msToSec(clientReport?.avgCorrectResponseMs)}</strong>
            </div>
            <div className="stat-card">
              <span>Avg session</span>
              <strong>
                {clientReport?.avgSessionDurationSec != null
                  ? formatSessionLogDuration(Math.round(clientReport.avgSessionDurationSec)).text
                  : '—'}
              </strong>
            </div>
          </div>

          <h2 style={{ fontSize: '1.05rem' }}>Session log</h2>
          <div className="table-wrap" style={{ marginBottom: '1.25rem' }}>
            <table className="data">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Preset</th>
                  <th>Mode</th>
                  <th>Accuracy</th>
                  <th>Streak</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {sessionSeries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted">
                      No sessions in this range.
                    </td>
                  </tr>
                ) : (
                  sessionSeries.map((s) => {
                    const duration = formatSessionLogDuration(s.duration_seconds, {
                      endedAt: s.ended_at,
                      fallbackSeconds: s.fallback_duration_seconds,
                    })
                    return (
                      <tr key={s.id}>
                        <td>{fmtDate(s.started_at)}</td>
                        <td>{s.preset_name ?? '—'}</td>
                        <td>
                          {s.num_pairs} cards{s.messy ? ' · messy' : ''}
                          {s.shuffle_mode ? ' · shuffle' : ''}
                        </td>
                        <td>{Math.round(s.accuracy)}%</td>
                        <td>{s.longest_streak}</td>
                        <td className={duration.incomplete ? 'muted' : undefined}>{duration.text}</td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {arrayBreakdown.length > 0 && (
            <>
              <h2 style={{ fontSize: '1.05rem' }}>By array size</h2>
              <div className="table-wrap" style={{ marginBottom: '1.25rem' }}>
                <table className="data">
                  <thead>
                    <tr>
                      <th>Pairs</th>
                      <th>Sessions</th>
                      <th>Avg accuracy</th>
                      <th>Avg correct</th>
                      <th>Avg streak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {arrayBreakdown.map((row) => (
                      <tr key={row.num_pairs}>
                        <td>{row.num_pairs}</td>
                        <td>{row.sessions}</td>
                        <td>{Math.round(row.avg_accuracy)}%</td>
                        <td>{msToSec(row.avg_correct_ms)}</td>
                        <td>{row.avg_streak}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {cardAccuracy.length > 0 && (
            <>
              <h2 style={{ fontSize: '1.05rem' }}>Card accuracy</h2>
              <div className="table-wrap" style={{ marginBottom: '1.25rem' }}>
                <table className="data">
                  <thead>
                    <tr>
                      <th>Card</th>
                      <th>Shown</th>
                      <th>Accuracy</th>
                      <th>Avg ms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cardAccuracy.slice(0, 40).map((row) => (
                      <tr key={row.card_id}>
                        <td>{row.card_label ?? row.card_id.slice(0, 8)}</td>
                        <td>{row.total_shown}</td>
                        <td>{Math.round(row.accuracy)}%</td>
                        <td>{msToSec(row.avg_response_ms)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {missTries && (
            <>
              <h2 style={{ fontSize: '1.05rem' }}>Miss tries</h2>
              <div className="stat-grid">
                <div className="stat-card">
                  <span>1st try</span>
                  <strong>{missTries.try1}</strong>
                </div>
                <div className="stat-card">
                  <span>2nd try</span>
                  <strong>{missTries.try2}</strong>
                </div>
                <div className="stat-card">
                  <span>3rd try</span>
                  <strong>{missTries.try3}</strong>
                </div>
                <div className="stat-card">
                  <span>4+ tries</span>
                  <strong>{missTries.try4plus}</strong>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
