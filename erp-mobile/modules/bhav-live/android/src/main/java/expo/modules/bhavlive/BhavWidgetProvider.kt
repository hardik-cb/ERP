package expo.modules.bhavlive

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

// Home-screen widget: the Silver 99.99 bhav, redrawn by BhavService on every change.
// Tapping it opens the app, or restarts the live bhav when it was stopped.
class BhavWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    refreshAll(context)
  }

  companion object {
    fun refreshAll(ctx: Context) {
      val manager = AppWidgetManager.getInstance(ctx)
      val ids = manager.getAppWidgetIds(ComponentName(ctx, BhavWidgetProvider::class.java))
      if (ids.isEmpty()) return
      val views = RemoteViews(ctx.packageName, R.layout.bhav_widget)
      val enabled = BhavState.isEnabled(ctx)
      val value = BhavState.value(ctx)
      val at = BhavState.at(ctx)
      val fresh = System.currentTimeMillis() - at < 60_000L

      views.setTextViewText(R.id.bhav_value, if (value != null) "₹ ${BhavState.format(value)}" else "—")
      views.setTextViewText(
        R.id.bhav_status,
        when {
          !enabled -> "Stopped · tap to start"
          value == null -> "Connecting…"
          !fresh -> "Last ${BhavState.clock(at)} · updating…"
          BhavState.source(ctx) == "rest" -> "REST · ${BhavState.clock(at)}"
          else -> "● Live · ${BhavState.clock(at)}"
        }
      )

      val tap = if (enabled) {
        ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let {
          PendingIntent.getActivity(ctx, 10, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        }
      } else {
        PendingIntent.getForegroundService(
          ctx, 11, Intent(ctx, BhavService::class.java).setAction(BhavService.ACTION_START),
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
      }
      if (tap != null) views.setOnClickPendingIntent(R.id.bhav_root, tap)
      manager.updateAppWidget(ids, views)
    }
  }
}
