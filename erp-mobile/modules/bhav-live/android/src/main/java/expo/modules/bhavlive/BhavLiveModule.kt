package expo.modules.bhavlive

import android.app.NotificationManager
import android.content.Intent
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// JS bridge (modules/bhav-live/index.js): start / stop / isEnabled.
class BhavLiveModule : Module() {
  private val context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  override fun definition() = ModuleDefinition {
    Name("BhavLive")

    Function("start") {
      BhavService.start(context)
    }

    Function("stop") {
      BhavService.stop(context)
    }

    Function("isEnabled") {
      BhavState.isEnabled(context)
    }

    // Android 16+: whether the user allows Live Updates (Samsung Now Bar / lock-screen
    // pill, status-bar chip) for this app. null = not supported on this Android.
    Function("liveUpdateAllowed") {
      if (Build.VERSION.SDK_INT < 36) {
        null
      } else {
        try {
          context.getSystemService(NotificationManager::class.java).canPostPromotedNotifications()
        } catch (e: Throwable) {
          false
        }
      }
    }

    // Opens the system page where Live Updates are switched on for this app.
    Function("openLiveUpdateSettings") {
      val action = if (Build.VERSION.SDK_INT >= 36) "android.settings.APP_NOTIFICATION_PROMOTION_SETTINGS" else Settings.ACTION_APP_NOTIFICATION_SETTINGS
      val intent = Intent(action)
        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(intent)
      } catch (e: Throwable) {
        context.startActivity(
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      }
    }
  }
}
