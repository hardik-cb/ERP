package expo.modules.bhavlive

import android.content.Context
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// What the notification and the widget show, kept in SharedPreferences so the
// widget can draw the last known bhav even while the service is not running.
object BhavState {
  private const val PREFS = "bhav_live"

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  // On unless the user turned it off (from the app or the notification).
  fun isEnabled(ctx: Context) = prefs(ctx).getBoolean("enabled", true)

  fun setEnabled(ctx: Context, on: Boolean) = prefs(ctx).edit().putBoolean("enabled", on).apply()

  fun save(ctx: Context, value: Double, source: String) =
    prefs(ctx).edit()
      .putFloat("value", value.toFloat())
      .putString("source", source)
      .putLong("at", System.currentTimeMillis())
      .apply()

  fun value(ctx: Context): Double? = prefs(ctx).getFloat("value", -1f).takeIf { it > 0 }?.toDouble()

  fun source(ctx: Context): String = prefs(ctx).getString("source", "") ?: ""

  fun at(ctx: Context): Long = prefs(ctx).getLong("at", 0L)

  // 155742.0 -> "1,55,742" (Indian grouping).
  fun format(v: Double): String =
    NumberFormat.getNumberInstance(Locale("en", "IN")).apply { maximumFractionDigits = 0 }.format(v)

  fun clock(ms: Long): String = SimpleDateFormat("h:mm:ss a", Locale.getDefault()).format(Date(ms))
}
