package expo.modules.bhavlive

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import okhttp3.Call
import okhttp3.Callback
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

// Foreground service: keeps the live bhav WebSocket open (REST polling while the
// stream is down or silent - same rules as src/liveRates.js) and shows the
// Silver 99.99 ask in a permanent notification and in every home-screen widget.
class BhavService : Service() {
  companion object {
    private const val WS_URL = "wss://scapedws-production.up.railway.app/ws/stream"
    private const val REST_URL = "https://scapedws-production.up.railway.app/api/latest"
    // A visible-but-silent channel: Android hides low-importance ("silent")
    // notifications on the lock screen, and Live Updates need a non-minimal channel.
    private const val CHANNEL = "bhav_live_v2"
    private const val OLD_CHANNEL = "bhav_live"
    private const val NOTIF_ID = 4511
    private const val REST_INTERVAL_MS = 5_000L
    private const val WS_RETRY_MS = 15_000L
    private const val WS_STALE_MS = 20_000L
    const val ACTION_START = "expo.modules.bhavlive.START"
    const val ACTION_STOP = "expo.modules.bhavlive.STOP"

    fun start(ctx: Context) {
      BhavState.setEnabled(ctx, true)
      ContextCompat.startForegroundService(ctx, Intent(ctx, BhavService::class.java).setAction(ACTION_START))
    }

    fun stop(ctx: Context) {
      BhavState.setEnabled(ctx, false)
      ctx.stopService(Intent(ctx, BhavService::class.java))
      BhavWidgetProvider.refreshAll(ctx)
    }

    // Ask and buy of Silver 99.99 and Gold 99.50 from the feed's products, or null
    // when Silver 99.99 (the app's bhav) is missing.
    fun parseRates(products: JSONArray?): Rates? {
      if (products == null) return null
      fun find(name: String): JSONObject? {
        for (i in 0 until products.length()) {
          val p = products.optJSONObject(i) ?: continue
          if (p.optString("name").trim().equals(name, ignoreCase = true)) return p
        }
        return null
      }
      fun num(p: JSONObject?, key: String) = p?.optString(key)?.replace(",", "")?.toDoubleOrNull()?.takeIf { it > 0 }
      val silver = find("silver 99.99")
      val gold = find("gold 99.50")
      val r = Rates(num(silver, "ask"), num(silver, "buy"), num(gold, "ask"), num(gold, "buy"))
      return if (r.silverAsk != null) r else null
    }
  }

  private val main = Handler(Looper.getMainLooper())
  private val client = OkHttpClient.Builder()
    .readTimeout(0, TimeUnit.MILLISECONDS)
    .connectTimeout(10, TimeUnit.SECONDS)
    .pingInterval(20, TimeUnit.SECONDS)
    .build()
  private var ws: WebSocket? = null
  private var wsLive = false
  private var lastMessageAt = 0L
  private var polling = false
  private var running = false
  private var shownRates: Rates? = null
  private var shownSource = ""
  private var shownAt = 0L

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stop(this)
      stopSelf()
      return START_NOT_STICKY
    }
    // Started from the widget or after a reboot: it is on again (the widget shows "Live").
    BhavState.setEnabled(this, true)
    startInForeground()
    if (!running) {
      running = true
      connect()
      main.postDelayed(staleCheck, 5_000L)
      // Show REST data quickly if the stream is slow to deliver.
      main.postDelayed({ if (!wsLive) startPolling() }, 5_000L)
    }
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    main.removeCallbacksAndMessages(null)
    ws?.cancel()
    ws = null
    client.dispatcher.executorService.shutdown()
    BhavWidgetProvider.refreshAll(this)
    super.onDestroy()
  }

  // ---- notification ----
  private fun startInForeground() {
    val nm = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL) == null) {
      nm.deleteNotificationChannel(OLD_CHANNEL)
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "Live bhav", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "Live Silver 99.99 bhav (lock screen and status bar)"
          setShowBadge(false)
          setSound(null, null)
          enableVibration(false)
          lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
      )
    }
    val n = buildNotification()
    if (Build.VERSION.SDK_INT >= 34) {
      startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIF_ID, n)
    }
  }

  private fun buildNotification(): Notification {
    val r = BhavState.rates(this)
    val value = r.silverAsk
    val title = if (value != null) "Silver 99.99 · ₹ ${BhavState.format(value)}" else "Silver 99.99 · connecting…"
    val src = BhavState.source(this)
    val text = when {
      value == null -> "Waiting for the live bhav"
      src == "rest" -> "REST fallback · ${BhavState.clock(BhavState.at(this))}"
      else -> "Live · ${BhavState.clock(BhavState.at(this))}"
    }
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    val stopIntent = PendingIntent.getService(
      this, 1, Intent(this, BhavService::class.java).setAction(ACTION_STOP),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    if (canUseLiveUpdate()) return liveUpdate(r, text, open, stopIntent)
    // Small table: Silver 99.99 and Gold 99.50, Ask and Buy (expanded adds the status).
    val small = RemoteViews(packageName, R.layout.bhav_notification).also { fill(it, r, null) }
    val big = RemoteViews(packageName, R.layout.bhav_notification_big).also { fill(it, r, text) }
    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.ic_bhav)
      .setContentTitle(title) // used where custom views are not shown
      .setContentText(text)
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(small)
      .setCustomBigContentView(big)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
      // Show the bhav on the lock screen (not "Contents hidden").
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .setCategory(NotificationCompat.CATEGORY_STATUS)
      .setContentIntent(open)
      .addAction(0, "Stop", stopIntent)
      .build()
  }

  // Android 16+ (Samsung One UI 8 Now Bar / lock-screen pill, Pixel status-bar chip):
  // Live Updates are only given to standard notifications (no custom layout), and only
  // while the user allows them for this app. Otherwise the small table is used.
  private fun canUseLiveUpdate(): Boolean =
    Build.VERSION.SDK_INT >= 36 &&
      try {
        getSystemService(NotificationManager::class.java).canPostPromotedNotifications()
      } catch (e: Throwable) {
        false
      }

  private fun liveUpdate(r: Rates, status: String, open: PendingIntent?, stop: PendingIntent): Notification {
    fun f(x: Double?) = if (x != null) "₹ ${BhavState.format(x)}" else "—"
    val title = "Silver ${f(r.silverAsk)} · Gold ${f(r.goldAsk)}"
    // Short rows (no ₹, the title has it) so each metal stays on one line on a phone.
    fun n(x: Double?) = if (x != null) BhavState.format(x) else "—"
    val lines = "Silver  Ask ${n(r.silverAsk)} · Buy ${n(r.silverBuy)}\n" +
      "Gold     Ask ${n(r.goldAsk)} · Buy ${n(r.goldBuy)}\n" + status
    val b = Notification.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.ic_bhav)
      .setContentTitle(title)
      .setContentText("Buy  Silver ${n(r.silverBuy)} · Gold ${n(r.goldBuy)}")
      .setStyle(Notification.BigTextStyle().bigText(lines))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setCategory(Notification.CATEGORY_STATUS)
      // The pill / chip text: the Silver 99.99 bhav.
      .setShortCriticalText(if (r.silverAsk != null) BhavState.format(r.silverAsk) else "…")
      // Ask for promotion: Android 16.0 reads the flag, 16 QPR+ the extra; set both.
      .setFlag(Notification.FLAG_PROMOTED_ONGOING, true)
      .addExtras(android.os.Bundle().apply { putBoolean("android.requestPromotedOngoing", true) })
      .addAction(Notification.Action.Builder(null, "Stop", stop).build())
    if (open != null) b.setContentIntent(open)
    return b.build()
  }

  private fun fill(v: RemoteViews, r: Rates, status: String?) {
    fun f(x: Double?) = if (x != null) "₹ ${BhavState.format(x)}" else "—"
    v.setTextViewText(R.id.silver_ask, f(r.silverAsk))
    v.setTextViewText(R.id.silver_buy, f(r.silverBuy))
    v.setTextViewText(R.id.gold_ask, f(r.goldAsk))
    v.setTextViewText(R.id.gold_buy, f(r.goldBuy))
    if (status != null) v.setTextViewText(R.id.bhav_status, status)
  }

  // Called on the main thread with every new bhav.
  private fun publish(r: Rates, source: String) {
    if (!running) return
    BhavState.save(this, r, source)
    val now = System.currentTimeMillis()
    // Redraw when a rate or the source changes, else at most every 30 s (for the time shown).
    if (r != shownRates || source != shownSource || now - shownAt > 30_000L) {
      shownRates = r
      shownSource = source
      shownAt = now
      getSystemService(NotificationManager::class.java).notify(NOTIF_ID, buildNotification())
      BhavWidgetProvider.refreshAll(this)
    }
  }

  // ---- WebSocket ----
  private fun connect() {
    if (!running) return
    ws = client.newWebSocket(Request.Builder().url(WS_URL).build(), object : WebSocketListener() {
      override fun onMessage(webSocket: WebSocket, text: String) {
        val value = try {
          val msg = JSONObject(text)
          val data = msg.optJSONObject("data")
          when (msg.optString("target")) {
            "workerPublish" -> parseRates(data?.optJSONArray("products"))
            "initialStore" -> parseRates(data?.optJSONObject("liveRates")?.optJSONArray("products"))
            else -> null
          }
        } catch (e: Exception) {
          null
        }
        main.post {
          if (ws !== webSocket) return@post
          lastMessageAt = System.currentTimeMillis()
          wsLive = true
          stopPolling()
          if (value != null) publish(value, "ws")
        }
      }

      override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
        main.post { if (ws === webSocket) onStreamDown() }
      }

      override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
        main.post { if (ws === webSocket) onStreamDown() }
      }
    })
  }

  private fun onStreamDown() {
    ws = null
    wsLive = false
    if (!running) return
    startPolling()
    main.postDelayed({ if (running && ws == null) connect() }, WS_RETRY_MS)
  }

  private val staleCheck = object : Runnable {
    override fun run() {
      if (!running) return
      val w = ws
      if (w != null && wsLive && System.currentTimeMillis() - lastMessageAt > WS_STALE_MS) {
        w.cancel() // -> onFailure -> REST fallback + reconnect
      }
      main.postDelayed(this, 5_000L)
    }
  }

  // ---- REST fallback ----
  private val poll = object : Runnable {
    override fun run() {
      if (!running || !polling) return
      client.newCall(Request.Builder().url(REST_URL).build()).enqueue(object : Callback {
        override fun onFailure(call: Call, e: IOException) {}

        override fun onResponse(call: Call, response: Response) {
          val value = response.use {
            try {
              val body = JSONObject(it.body?.string() ?: "{}")
              val latest = body.optJSONObject("latest") ?: body
              parseRates(latest.optJSONObject("rates")?.optJSONArray("products"))
            } catch (e: Exception) {
              null
            }
          }
          main.post { if (polling && !wsLive && value != null) publish(value, "rest") }
        }
      })
      main.postDelayed(this, REST_INTERVAL_MS)
    }
  }

  private fun startPolling() {
    if (polling || !running) return
    polling = true
    main.post(poll)
  }

  private fun stopPolling() {
    polling = false
    main.removeCallbacks(poll)
  }
}
