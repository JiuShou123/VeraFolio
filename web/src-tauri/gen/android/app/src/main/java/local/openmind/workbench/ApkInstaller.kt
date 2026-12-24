package local.openmind.workbench

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.result.ActivityResult
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin
import java.io.File
import java.io.IOException
import kotlin.concurrent.thread

@TauriPlugin
class ApkInstaller(activity: Activity) : Plugin(activity) {
  @Command
  fun install(invoke: Invoke) = install(invoke, requestPermission = true)

  @ActivityCallback
  fun permissionResult(invoke: Invoke, @Suppress("UNUSED_PARAMETER") result: ActivityResult) {
    // Settings does not return a grant result. Recheck once without reopening it.
    install(invoke, requestPermission = false)
  }

  @Suppress("DEPRECATION")
  private fun install(invoke: Invoke, requestPermission: Boolean) {
    val activity = invoke.activity ?: return invoke.reject("install")
    val manager = activity.packageManager
    val settings = when {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O -> {
        if (manager.canRequestPackageInstalls()) null
        else Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}"))
      }
      Settings.Secure.getString(activity.contentResolver, Settings.Secure.INSTALL_NON_MARKET_APPS) != "1" ->
        Intent(Settings.ACTION_SECURITY_SETTINGS)
      else -> null
    }
    if (settings != null) {
      if (!requestPermission) return invoke.reject("install")
      startActivityForResult(invoke, settings, "permissionResult")
      return
    }

    val path = invoke.parseArgs(String::class.java)
    thread(name = "apk-installer") {
      val intent = try {
        installerIntent(activity, path) ?: return@thread invoke.reject("install")
      } catch (e: IOException) {
        return@thread invoke.reject("install", e)
      } catch (e: IllegalArgumentException) {
        return@thread invoke.reject("install", e)
      } catch (e: SecurityException) {
        return@thread invoke.reject("install", e)
      }
      activity.runOnUiThread {
        if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread invoke.reject("install")
        try {
          activity.startActivity(intent)
        } catch (e: ActivityNotFoundException) {
          return@runOnUiThread invoke.reject("install", e)
        } catch (e: SecurityException) {
          return@runOnUiThread invoke.reject("install", e)
        }
        invoke.resolve()
      }
    }
  }

  @Suppress("DEPRECATION")
  private fun installerIntent(activity: Activity, path: String): Intent? {
    val apk = File(path).canonicalFile
    val updates = File(activity.cacheDir, "updates").canonicalFile
    if (!apk.startsWith(updates) || apk.extension != "apk") return null

    val manager = activity.packageManager
    val info = manager.getPackageArchiveInfo(apk.path, 0) ?: return null
    if (info.packageName != activity.packageName ||
      PackageInfoCompat.getLongVersionCode(info) <= BuildConfig.VERSION_CODE) return null

    val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", apk)
    val intent = Intent(Intent.ACTION_VIEW)
      .setDataAndType(uri, "application/vnd.android.package-archive")
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    val flags = PackageManager.MATCH_DEFAULT_ONLY or PackageManager.MATCH_SYSTEM_ONLY
    val installer = manager.queryIntentActivities(intent, flags).firstOrNull()?.activityInfo ?: return null
    return intent.setClassName(installer.packageName, installer.name)
  }
}
