import { useEffect, useState } from 'react'
import PageHeader from './PageHeader'
import { LIVE_WS_URL, subscribeLiveRates } from '../liveRates'

// Temporary test page for the live bhav feed: shows everything the feed returns,
// which transport delivered it (WebSocket, or REST fallback), and lets you force
// the fallback to check it works.
const STATUS = {
  connecting: { label: 'Connecting…', cls: 'live-connecting' },
  live: { label: 'Live · WebSocket', cls: 'live-ok' },
  fallback: { label: 'REST fallback (polling every 5 s)', cls: 'live-fallback' },
  offline: { label: 'Offline', cls: 'live-offline' },
}

const clock = (ms) => (ms ? new Date(ms).toLocaleTimeString() : '—')
const diffCls = (v) => (Number(v) > 0 ? 'live-up' : Number(v) < 0 ? 'live-down' : '')

function Table({ title, cols, rows }) {
  if (!rows?.length) return null
  return (
    <div className="live-section">
      <div className="live-section-title">
        {title} <small>({rows.length})</small>
      </div>
      <div className="live-table-wrap">
        <table className="live-table">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id ?? r.symbol ?? i}>
                {cols.map((c) => (
                  <td key={c.key} className={c.diff ? diffCls(r[c.key]) : c.key === cols[0].key ? 'live-name' : ''}>
                    {r[c.key] == null || r[c.key] === '' ? '—' : String(r[c.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function LiveBhav({ onBack }) {
  const [data, setData] = useState(null)
  const [forceRest, setForceRest] = useState(false)
  const [showRaw, setShowRaw] = useState(false)

  useEffect(() => {
    setData(null)
    // Forcing REST points the stream at an address that refuses, so the client falls back.
    return subscribeLiveRates(setData, {
      restUrl: '/api/live-latest',
      wsUrl: forceRest ? 'wss://127.0.0.1:9/ws' : LIVE_WS_URL,
    })
  }, [forceRest])

  const st = STATUS[data?.status || 'connecting']

  return (
    <div className="salelist">
      <PageHeader title="Live Bhav (test)" onBack={onBack} />
      <div className="live-page">
        <div className="live-status">
          <span className={`live-dot ${st.cls}`} />
          <b>{st.label}</b>
          <span className="live-meta">
            Feed time {data?.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : '—'} · received {clock(data?.receivedAt)} ·{' '}
            {data?.messages || 0} updates
          </span>
          {data?.error && <span className="live-error">{data.error}</span>}
          <label className="live-toggle">
            <input type="checkbox" checked={forceRest} onChange={(e) => setForceRest(e.target.checked)} /> Test REST fallback
          </label>
        </div>

        {!data?.rates && !data?.coins && <p className="salelist-empty">Waiting for data…</p>}

        <Table
          title="Rates"
          rows={data?.rates?.products}
          cols={[
            { key: 'name', label: 'Name' },
            { key: 'buy', label: 'Buy' },
            { key: 'sell', label: 'Sell' },
            { key: 'bid', label: 'Bid' },
            { key: 'ask', label: 'Ask' },
            { key: 'high', label: 'High' },
            { key: 'low', label: 'Low' },
            { key: 'diff', label: 'Diff', diff: true },
            { key: 'time', label: 'Time' },
          ]}
        />
        <Table
          title="Reference (market)"
          rows={data?.rates?.refProduct}
          cols={[
            { key: 'symbol', label: 'Symbol' },
            { key: 'Bid', label: 'Bid' },
            { key: 'Ask', label: 'Ask' },
            { key: 'LTP', label: 'LTP' },
            { key: 'High', label: 'High' },
            { key: 'Low', label: 'Low' },
            { key: 'Open', label: 'Open' },
            { key: 'Close', label: 'Close' },
            { key: 'Difference', label: 'Diff', diff: true },
            { key: 'Time', label: 'Time' },
          ]}
        />
        <Table
          title="Coins"
          rows={data?.coins?.products}
          cols={[
            { key: 'name', label: 'Name' },
            { key: 'bid', label: 'Bid' },
            { key: 'ask', label: 'Ask' },
            { key: 'time', label: 'Time' },
          ]}
        />

        <div className="live-section">
          <button type="button" className="btn-ghost live-raw-btn" onClick={() => setShowRaw((v) => !v)}>
            {showRaw ? 'Hide' : 'Show'} raw data (everything returned)
          </button>
          {showRaw && (
            <pre className="live-raw">
              {JSON.stringify({ rates: data?.rates, coins: data?.coins, other: data?.extra, lastMessage: data?.lastMessage }, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </div>
  )
}
