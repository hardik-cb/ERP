package expo.modules.bhavlive

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

// Starts the live bhav again after a reboot or an app update, unless it was turned off.
class BhavBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (!BhavState.isEnabled(context)) return
    try {
      BhavService.start(context)
    } catch (e: Exception) {
      // Android may refuse a background start; the app restarts it when opened.
      BhavWidgetProvider.refreshAll(context)
    }
  }
}
