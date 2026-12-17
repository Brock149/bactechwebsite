import type {
  ArraySizeBreakdown,
  CardAccuracyItem,
  ClientReportSummary,
  MessyBreakdown,
  SessionSeriesItem,
} from '../stores/adminStore'

export interface AttemptRecovery {
  firstTryMisses: number
  secondCorrect: number
  thirdCorrect: number
  secondPct: number | null
  thirdPct: number | null
}

function esc(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function ms(value: number | null | undefined): string {
  if (!value) return '—'
  return `${(value / 1000).toFixed(2)}s`
}

export interface ReportPdfInput {
  clientName: string
  /** PDF header label for the learner — "Client" or "Kid" */
  learnerLabel: string
  programName: string
  days: number
  generatedAt: string
  report: ClientReportSummary
  series: SessionSeriesItem[]
  arrayBreakdown: ArraySizeBreakdown[]
  messyBreakdown: MessyBreakdown[]
  cards: CardAccuracyItem[]
  recovery?: AttemptRecovery | null
  /** Active View mode label (Normal / Messy / Shuffle). */
  viewModeLabel?: string | null
  overlayModeLabel?: string | null
}

/** Same HTML shape as Expo `utils/reportPdf.ts`, with print-ready polish for web. */
export function buildReportHtml(input: ReportPdfInput): string {
  const r = input.report
  const sizes = input.arrayBreakdown
    .map(
      (row) =>
        `<tr><td>${esc(row.num_pairs)} cards</td><td>${esc(row.sessions)}</td><td>${esc(row.avg_accuracy)}%</td><td>${esc(ms(row.avg_correct_ms))}</td><td>${esc(row.avg_streak)}</td></tr>`,
    )
    .join('')
  const messy = input.messyBreakdown
    .map((row) => {
      const label = row.conditionLabel ?? (row.messy ? 'Messy' : 'Normal')
      return `<tr><td>${esc(label)}</td><td>${esc(row.sessions)}</td><td>${esc(row.avg_accuracy)}%</td><td>${esc(ms(row.avg_correct_ms))}</td></tr>`
    })
    .join('')
  const cards = input.cards
    .slice(0, 15)
    .map(
      (row) =>
        `<tr><td>${esc(row.card_label)}</td><td>${esc(row.total_shown)}</td><td>${esc(row.correct)}</td><td>${esc(row.incorrect)}</td><td>${esc(row.accuracy)}%</td><td>${esc(ms(row.avg_response_ms))}</td></tr>`,
    )
    .join('')
  const sessions = [...input.series]
    .reverse()
    .map((row) => {
      const when = new Date(row.started_at).toLocaleString()
      return `<tr><td>${esc(when)}</td><td>${esc(row.preset_name ?? '')}</td><td>${esc(row.num_pairs)} cards</td><td>${esc(row.accuracy)}%</td><td>${esc(row.correct_first_try)}/${esc(row.total_correct)}</td></tr>`
    })
    .join('')

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${esc(input.clientName)} — Clinical data report</title>
  <style>
    @page { margin: 0.6in; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      color: #1E293B;
      padding: 28px;
      font-size: 12px;
      line-height: 1.45;
      max-width: 800px;
      margin: 0 auto;
    }
    h1 {
      font-size: 18px;
      letter-spacing: 1.2px;
      margin: 0 0 10px;
      text-transform: uppercase;
    }
    h2 {
      font-size: 13px;
      margin: 22px 0 8px;
      border-bottom: 1.5px solid #1E293B;
      padding-bottom: 4px;
      page-break-after: avoid;
    }
    .meta p { margin: 2px 0; }
    .note { color: #64748B; font-style: italic; margin-top: 10px; font-size: 11px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      page-break-inside: auto;
    }
    tr { page-break-inside: avoid; }
    th, td {
      border-bottom: 1px solid #E2E8F0;
      text-align: left;
      padding: 6px 7px;
      vertical-align: top;
    }
    th {
      color: #64748B;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      font-weight: 700;
    }
    td:nth-child(n+2) { font-variant-numeric: tabular-nums; }
    .footer {
      margin-top: 28px;
      padding-top: 10px;
      border-top: 1px solid #E2E8F0;
      color: #94A3B8;
      font-size: 10px;
    }
  </style>
</head>
<body>
  <h1>Clinical data report</h1>
  <div class="meta">
    <p><strong>${esc(input.learnerLabel)}:</strong> ${esc(input.clientName)}</p>
    <p><strong>Program:</strong> ${esc(input.programName)}</p>
    <p><strong>Period:</strong> Last ${esc(input.days)} days</p>
    <p><strong>Generated:</strong> ${esc(input.generatedAt)}</p>
  </div>
  <p class="note">Accuracy is first-try correct divided by finished cards. Summary follows View mode${input.viewModeLabel ? ` (${esc(input.viewModeLabel)})` : ''}${input.overlayModeLabel ? `; charts can overlay ${esc(input.overlayModeLabel)}` : ''}. Second/third attempt correct are % of first-try misses.</p>

  <h2>1. Summary</h2>
  <table>
    <tr><td>Sessions</td><td>${esc(r.sessions)}</td></tr>
    <tr><td>Cards played</td><td>${esc(r.totalCardsPlayed)}</td></tr>
    <tr><td>First-try correct</td><td>${esc(r.correctFirstTry)} (${esc(r.accuracy)}%)</td></tr>
    <tr><td>Incorrect trials</td><td>${esc(r.incorrectTrials)} (${esc(r.errorRate)}%)</td></tr>
    ${
      input.recovery && input.recovery.firstTryMisses > 0
        ? `<tr><td>Second attempt correct</td><td>${esc(input.recovery.secondCorrect)} (${esc(input.recovery.secondPct ?? 0)}% of first-try misses)</td></tr>
    <tr><td>Third attempt correct</td><td>${esc(input.recovery.thirdCorrect)} (${esc(input.recovery.thirdPct ?? 0)}% of first-try misses)</td></tr>`
        : ''
    }
    <tr><td>Best streak</td><td>${esc(r.bestStreak)}</td></tr>
    <tr><td>Average correct response</td><td>${esc(ms(r.avgCorrectResponseMs))}</td></tr>
    <tr><td>Average incorrect response</td><td>${esc(ms(r.avgIncorrectResponseMs))}</td></tr>
  </table>

  <h2>2. Array size</h2>
  <table>
    <tr><th>Size</th><th>Total sessions</th><th>Accuracy</th><th>Avg response</th><th>Avg streak</th></tr>
    ${sizes || '<tr><td colspan="5">No sessions</td></tr>'}
  </table>

  <h2>3. Display</h2>
  <table>
    <tr><th>Condition</th><th>Total sessions</th><th>Accuracy</th><th>Avg response</th></tr>
    ${messy || '<tr><td colspan="4">No sessions</td></tr>'}
  </table>

  <h2>4. Cards, hardest first</h2>
  <table>
    <tr><th>Card</th><th>Trials</th><th>First try</th><th>Retries</th><th>Accuracy</th><th>Avg response</th></tr>
    ${cards || '<tr><td colspan="6">No card data</td></tr>'}
  </table>

  <h2>5. Sessions</h2>
  <table>
    <tr><th>When</th><th>Preset</th><th>Array</th><th>Accuracy</th><th>First try / cards</th></tr>
    ${sessions || '<tr><td colspan="5">No sessions</td></tr>'}
  </table>

  <p class="footer">DTT Admin · bactech.online/dtt · Same clinical layout as the mobile Admin export.</p>
</body>
</html>`
}

/**
 * Opens a print window with the clinical HTML (user chooses “Save as PDF”).
 * Mirrors Expo print+share without a server-side PDF engine.
 */
export async function exportReportPdf(input: ReportPdfInput): Promise<{ error: string | null }> {
  try {
    const html = buildReportHtml(input)
    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.style.position = 'fixed'
    frame.style.right = '0'
    frame.style.bottom = '0'
    frame.style.width = '0'
    frame.style.height = '0'
    frame.style.border = '0'
    document.body.appendChild(frame)

    const doc = frame.contentDocument ?? frame.contentWindow?.document
    if (!doc) {
      document.body.removeChild(frame)
      return { error: 'Could not open print view.' }
    }

    doc.open()
    doc.write(html)
    doc.close()

    await new Promise<void>((resolve) => {
      const done = () => resolve()
      if (frame.contentWindow?.document.readyState === 'complete') {
        setTimeout(done, 50)
      } else {
        frame.onload = () => setTimeout(done, 50)
      }
    })

    frame.contentWindow?.focus()
    frame.contentWindow?.print()

    // Leave the iframe briefly so print preview can finish reading it.
    setTimeout(() => {
      if (frame.parentNode) frame.parentNode.removeChild(frame)
    }, 60_000)

    return { error: null }
  } catch (err) {
    return { error: (err as Error).message }
  }
}
