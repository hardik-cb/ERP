package expo.modules.appupdater

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

// In-app update: hands a downloaded APK (in the app's cache folder) to the
// Android package installer. The user confirms the install on the system screen;
// it installs over the current app (keeping its data) only when signed with the same key.
class AppUpdaterModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  override fun definition() = ModuleDefinition {
    Name("AppUpdater")

    // Installed version and when this build was installed/updated (epoch ms).
    Function("getInfo") {
      val info = context.packageManager.getPackageInfo(context.packageName, 0)
      @Suppress("DEPRECATION")
      val code = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()
      mapOf(
        "versionName" to (info.versionName ?: ""),
        "versionCode" to code,
        "lastUpdateTime" to info.lastUpdateTime,
      )
    }

    // True when the user allowed this app to install apps ("Install unknown apps").
    Function("canInstall") {
      Build.VERSION.SDK_INT < 26 || context.packageManager.canRequestPackageInstalls()
    }

    // Opens the "Install unknown apps" setting for this app.
    Function("openInstallPermission") {
      val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    // path: file:// URI or absolute path of an APK inside the cache folder.
    Function("install") { path: String ->
      val file = File(Uri.parse(path).path ?: path)
      if (!file.exists()) throw CodedException("ERR_NO_FILE", "Downloaded file not found", null)
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.appupdater", file)
      val intent = Intent(Intent.ACTION_VIEW)
        .setDataAndType(uri, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }
  }
}
