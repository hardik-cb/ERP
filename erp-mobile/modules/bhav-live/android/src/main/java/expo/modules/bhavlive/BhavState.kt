package expo.modules.bhavlive

import android.content.Context
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// One reading of the feed: ask and buy (Rs per kg) of Silver 99.99 and Gold 99.50.
data class Rates(val silverAsk: Double?, val silverBuy: Double?, val goldAsk: Double?, val goldBuy: Double?)

// What the notification and the widget show, kept in SharedPreferences so the
// widget can draw the last known bhav even while the service is not running.
object BhavState {
  private const val PREFS = "bhav_live"

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  // On unless the user turned it off (from the app or the notification).
  fun isEnabled(ctx: Context) = prefs(ctx).getBoolean("enabled", true)

  fun setEnabled(ctx: Context, on: Boolean) = prefs(ctx).edit().putBoolean("enabled", on).apply()

  fun save(ctx: Context, r: Rates, source: String) {
    val e = prefs(ctx).edit()
    fun put(key: String, v: Double?) {
      if (v != null) e.putFloat(key, v.toFloat()) else e.remove(key)
    }
    put("value", r.silverAsk) // the widget's bhav
    put("silverBuy", r.silverBuy)
    put("goldAsk", r.goldAsk)
    put("goldBuy", r.goldBuy)
    e.putString("source", source).putLong("at", System.currentTimeMillis()).apply()
  }

  private fun get(ctx: Context, key: String): Double? = prefs(ctx).getFloat(key, -1f).takeIf { it > 0 }?.toDouble()

  // Silver 99.99 ask (the widget's bhav).
  fun value(ctx: Context): Double? = get(ctx, "value")

  fun rates(ctx: Context) = Rates(get(ctx, "value"), get(ctx, "silverBuy"), get(ctx, "goldAsk"), get(ctx, "goldBuy"))

  fun source(ctx: Context): String = prefs(ctx).getString("source", "") ?: ""

  fun at(ctx: Context): Long = prefs(ctx).getLong("at", 0L)

  // 155742.0 -> "1,55,742" (Indian grouping).
  fun format(v: Double): String =
    NumberFormat.getNumberInstance(Locale("en", "IN")).apply { maximumFractionDigits = 0 }.format(v)

  fun clock(ms: Long): String = SimpleDateFormat("h:mm:ss a", Locale.getDefault()).format(Date(ms))
}
