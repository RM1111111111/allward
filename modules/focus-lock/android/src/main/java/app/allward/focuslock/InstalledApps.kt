package app.allward.focuslock

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Process
import android.provider.Settings
import android.telecom.TelecomManager
import android.util.Base64
import java.io.ByteArrayOutputStream

/** One app a person can choose to block. `icon` is a small PNG, base64-encoded. */
data class PickableApp(val id: String, val name: String, val icon: String?)

object InstalledApps {
  /** Always usable, even if chosen: calls, emergency, Settings and the phone itself. */
  private val ALWAYS_ALLOWED = setOf(
    "com.android.settings", "com.android.phone", "com.android.emergency", "com.android.systemui",
    "com.google.android.dialer", "com.samsung.android.dialer", "com.android.dialer",
  )

  /** Packages that can never be blocked on this phone: ALLWARD, home screens, the phone app. */
  fun alwaysAllowed(context: Context): Set<String> {
    val pm = context.packageManager
    val out = ALWAYS_ALLOWED.toMutableSet()
    out.add(context.packageName)
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    @Suppress("DEPRECATION")
    pm.queryIntentActivities(home, 0).forEach { out.add(it.activityInfo.packageName) }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val telecom = context.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
      telecom?.defaultDialerPackage?.let { out.add(it) }
    }
    return out
  }

  /** The apps on the home screen, one entry per app, without the ones that are always allowed. */
  fun list(context: Context, iconSize: Int = 96): List<PickableApp> {
    val pm = context.packageManager
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val skip = alwaysAllowed(context)
    val seen = HashSet<String>()
    @Suppress("DEPRECATION")
    val found = pm.queryIntentActivities(launcher, 0)
    val out = ArrayList<PickableApp>()
    for (info in found) {
      val pkg = info.activityInfo.packageName
      if (pkg in skip || !seen.add(pkg)) continue
      val name = info.loadLabel(pm)?.toString()?.trim().orEmpty().ifEmpty { pkg }
      out.add(PickableApp(pkg, name, iconOf(pm, info, iconSize)))
    }
    return out
  }

  private fun iconOf(pm: PackageManager, info: android.content.pm.ResolveInfo, size: Int): String? = try {
    val d = info.loadIcon(pm)
    val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    d.setBounds(0, 0, size, size)
    d.draw(canvas)
    val bytes = ByteArrayOutputStream()
    bmp.compress(Bitmap.CompressFormat.PNG, 100, bytes)
    bmp.recycle()
    Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
  } catch (e: Exception) {
    null
  }

  /** True once the person has turned on Usage access for ALLWARD. */
  fun hasUsageAccess(context: Context): Boolean {
    val ops = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      @Suppress("DEPRECATION")
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return if (mode == AppOpsManager.MODE_DEFAULT) {
      context.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED
    } else {
      mode == AppOpsManager.MODE_ALLOWED
    }
  }

  /** True once the person has allowed ALLWARD to display over other apps. */
  fun canDrawOverlays(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)
}
