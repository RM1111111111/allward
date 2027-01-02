package app.allward.focuslock

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Blocking the apps a person chose during focus and study sessions (Android).
 *
 * Needs two switches the person turns on in Settings: "Usage access" (to see which app is on
 * screen) and "Display over other apps" (to cover a blocked app). ALLWARD never reads usage
 * history or what's inside other apps. Calls, Settings, home screens and ALLWARD itself can't be
 * blocked. The blocking runs in [AppBlockService] so it keeps working while ALLWARD is closed.
 */
class FocusLockModule : Module() {
  private val context: Context?
    get() = appContext.reactContext?.applicationContext

  private fun openSettings(action: String, withPackage: Boolean): Boolean {
    val ctx = context ?: return false
    val intents = listOfNotNull(
      if (withPackage) Intent(action, Uri.parse("package:${ctx.packageName}")) else null,
      Intent(action),
    )
    for (intent in intents) {
      try {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(intent)
        return true
      } catch (e: Exception) {
        // Some phones don't accept the app-specific page; try the general one.
      }
    }
    return false
  }

  override fun definition() = ModuleDefinition {
    Name("FocusLock")

    /** False while the screen is off, so turning the screen off isn't counted as leaving ALLWARD. */
    Function("isScreenOn") {
      val ctx = context ?: return@Function true
      val pm = ctx.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return@Function true
      pm.isInteractive
    }

    /** The apps on the home screen that can be blocked: id (package), name and a small icon. */
    AsyncFunction("listApps") {
      val ctx = context ?: return@AsyncFunction emptyList<Map<String, Any?>>()
      InstalledApps.list(ctx).map { mapOf("id" to it.id, "name" to it.name, "icon" to it.icon) }
    }

    Function("hasUsageAccess") { context?.let { InstalledApps.hasUsageAccess(it) } ?: false }
    Function("canDrawOverlays") { context?.let { InstalledApps.canDrawOverlays(it) } ?: false }
    Function("openUsageAccess") { openSettings(Settings.ACTION_USAGE_ACCESS_SETTINGS, true) }
    Function("openOverlaySettings") { openSettings(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, true) }

    /** Blocks `apps` until `endsAt` (ms since 1970). `kind` is "focus" or "study", for the wording. */
    Function("startBlocking") { apps: List<String>, endsAt: Double, kind: String ->
      val ctx = context ?: return@Function false
      if (!InstalledApps.hasUsageAccess(ctx) || !InstalledApps.canDrawOverlays(ctx)) return@Function false
      AppBlockService.start(ctx, apps, endsAt.toLong(), kind)
    }

    Function("stopBlocking") {
      context?.let { AppBlockService.stop(it) }
      true
    }

    Function("isBlocking") { context?.let { AppBlockService.isRunning(it) } ?: false }
  }
}
