// Live bhav (metal rates) client: WebSocket stream first, REST polling as the
// fallback whenever the stream is not connected or goes quiet. Identical in
// both apps; the web app passes its own REST URL (the provider sends no CORS
// headers, so the browser goes through the dev server's /api/live-latest).
//
// Data shape (same from both sources):
//   rates: { products: [{ id, name, src, buy, sell, bid, ask, high, low, diff, time, ... }],
//            refProduct: [{ symbol, Name, Bid, Ask, High, Low, Open, Close, LTP, Difference, Time }], user }
//   coins: { products: [{ id, name, src, bid, ask, time }], user }

export const LIVE_WS_URL = 'wss://scapedws-production.up.railway.app/ws/stream'
export const LIVE_REST_URL = 'https://scapedws-production.up.railway.app/api/latest'

const REST_INTERVAL_MS = 5000 // polling while the stream is down
const WS_RETRY_MS = 15000 // reconnect attempts while on REST
const WS_STALE_MS = 20000 // no message for this long -> treat the stream as dead
const WS_FIRST_MS = 5000 // no data this soon after starting -> fetch REST meanwhile

// onChange(state) is called on every update with:
//   { status: 'connecting' | 'live' | 'fallback' | 'offline', source: 'ws' | 'rest' | null,
//     rates, coins, extra (anything else the snapshot carried), updatedAt (ISO),
//     receivedAt (ms), messages (count), lastMessage (raw parsed object), error }
// Returns a function that stops everything.
export function subscribeLiveRates(onChange, { wsUrl = LIVE_WS_URL, restUrl = LIVE_REST_URL } = {}) {
  const state = {
    status: 'connecting',
    source: null,
    rates: null,
    coins: null,
    extra: null,
    updatedAt: null,
    receivedAt: null,
    messages: 0,
    lastMessage: null,
    error: null,
  }
  let ws = null
  let stopped = false
  let pollTimer = null
  let retryTimer = null
  let staleTimer = null
  let firstTimer = null

  const emit = (patch) => {
    Object.assign(state, patch)
    if (!stopped) onChange({ ...state })
  }

  // ---- REST fallback ----
  const fetchRest = async () => {
    try {
      const res = await fetch(restUrl, { cache: 'no-store' })
      if (!res.ok) throw new Error(`REST ${res.status}`)
      const body = await res.json()
      const latest = body.latest || body
      if (stopped || state.status === 'live') return // the stream came back meanwhile
      emit({
        status: 'fallback',
        source: 'rest',
        rates: latest.rates ?? state.rates,
        coins: latest.coins ?? state.coins,
        updatedAt: latest.timestamp ?? state.updatedAt,
        receivedAt: Date.now(),
        messages: state.messages + 1,
        lastMessage: body,
        error: null,
      })
    } catch (e) {
      if (!stopped && state.status !== 'live') emit({ status: state.rates ? 'fallback' : 'offline', error: String(e?.message || e) })
    }
  }
  const startPolling = () => {
    if (pollTimer || stopped) return
    fetchRest()
    pollTimer = setInterval(fetchRest, REST_INTERVAL_MS)
  }
  const stopPolling = () => {
    clearInterval(pollTimer)
    pollTimer = null
  }

  // ---- WebSocket ----
  const armStale = () => {
    clearTimeout(staleTimer)
    staleTimer = setTimeout(() => {
      try {
        ws?.close()
      } catch {}
      onDown('No data from the stream for 20 s')
    }, WS_STALE_MS)
  }

  const onDown = (reason) => {
    if (stopped) return
    clearTimeout(staleTimer)
    ws = null
    emit({ status: state.rates ? 'fallback' : 'offline', error: reason })
    startPolling()
    clearTimeout(retryTimer)
    retryTimer = setTimeout(connect, WS_RETRY_MS)
  }

  const handleMessage = (raw) => {
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    const patch = { status: 'live', source: 'ws', receivedAt: Date.now(), messages: state.messages + 1, lastMessage: msg, error: null }
    const d = msg.data || {}
    if (msg.target === 'initialStore') {
      const { liveRates, workerPublishCoin, lastUpdate, ...extra } = d
      Object.assign(patch, { rates: liveRates ?? state.rates, coins: workerPublishCoin ?? state.coins, updatedAt: lastUpdate ?? state.updatedAt, extra })
    } else if (msg.target === 'workerPublish') {
      Object.assign(patch, { rates: d, updatedAt: msg.timestamp ?? state.updatedAt })
    } else if (msg.target === 'workerPublishCoin') {
      Object.assign(patch, { coins: d, updatedAt: msg.timestamp ?? state.updatedAt })
    }
    stopPolling()
    armStale()
    emit(patch)
  }

  const connect = () => {
    if (stopped) return
    clearTimeout(retryTimer)
    let socket
    try {
      socket = new WebSocket(wsUrl)
    } catch (e) {
      onDown(String(e?.message || e))
      return
    }
    ws = socket
    socket.onmessage = (e) => ws === socket && handleMessage(typeof e.data === 'string' ? e.data : String(e.data))
    socket.onerror = () => ws === socket && onDown('WebSocket error')
    socket.onclose = () => ws === socket && onDown('WebSocket closed')
  }

  connect()
  // If the stream has not delivered anything shortly after start, show REST data meanwhile.
  firstTimer = setTimeout(() => {
    if (state.source !== 'ws') startPolling()
  }, WS_FIRST_MS)

  return () => {
    stopped = true
    clearTimeout(firstTimer)
    clearTimeout(retryTimer)
    clearTimeout(staleTimer)
    stopPolling()
    const s = ws
    ws = null
    try {
      s?.close()
    } catch {}
  }
}

// ---- One shared connection for the whole app ------------------------------
// Popups and forms that need the live bhav call watchLiveRates(); the first
// listener opens the connection, and it is closed 30 s after the last one
// leaves (so reopening a popup does not reconnect every time).
let shared = null

export function watchLiveRates(listener, opts) {
  if (!shared) {
    shared = { state: null, listeners: new Set(), stopTimer: null }
    const s = shared
    s.stop = subscribeLiveRates((state) => {
      s.state = state
      s.listeners.forEach((l) => l(state))
    }, opts)
  }
  const s = shared
  clearTimeout(s.stopTimer)
  s.listeners.add(listener)
  if (s.state) listener(s.state)
  return () => {
    s.listeners.delete(listener)
    if (s.listeners.size === 0) {
      s.stopTimer = setTimeout(() => {
        if (s.listeners.size === 0) {
          s.stop()
          if (shared === s) shared = null
        }
      }, 30000)
    }
  }
}

// The bhav the app uses: the "Silver 99.99" ask (Rs per kg), or null when the
// feed has not delivered it.
export function silverAsk(state) {
  const p = state?.rates?.products?.find((x) => String(x.name).trim().toLowerCase() === 'silver 99.99')
  const v = Number(String(p?.ask ?? '').replace(/,/g, ''))
  return Number.isFinite(v) && v > 0 ? v : null
}
