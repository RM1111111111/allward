package app.allward.focuslock

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager

/**
 * Blocks the apps a person chose, for the length of the focus or study session they started.
 *
 * Every ~0.7 s while the screen is on it asks Android which app is in front (Usage access). When
 * it's a chosen app, [BlockOverlay] covers it with an ALLWARD screen ("Back to ALLWARD" / "Go to
 * home screen"). It stops by itself when the session's end time passes, even if ALLWARD was
 * closed, and ALLWARD stops it as soon as the session ends. What it needs to keep going (the
 * chosen apps and the end time) is kept in private preferences so Android can restart it.
 */
class AppBlockService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var overlay: BlockOverlay? = null
  private var blocked: Set<String> = emptySet()
  private var allowed: Set<String> = emptySet()
  private var endsAt = 0L
  private var kind = "focus"
  private var foreground: String? = null
  private var lastQuery = 0L

  private val tick = object : Runnable {
    override fun run() {
      check()
      handler.postDelayed(this, POLL_MS)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    blocked = prefs.getStringSet(KEY_APPS, emptySet())?.toSet() ?: emptySet()
    endsAt = prefs.getLong(KEY_ENDS, 0L)
    kind = prefs.getString(KEY_KIND, "focus") ?: "focus"
    if (blocked.isEmpty() || System.currentTimeMillis() >= endsAt) {
      finish()
      return START_NOT_STICKY
    }
    allowed = InstalledApps.alwaysAllowed(this)
    startAsForeground()
    overlay = overlay ?: BlockOverlay(this)
    lastQuery = System.currentTimeMillis() - 60_000
    handler.removeCallbacks(tick)
    handler.post(tick)
    return START_STICKY
  }

  private fun check() {
    val now = System.currentTimeMillis()
    if (now >= endsAt) return finish()
    val power = getSystemService(Context.POWER_SERVICE) as? PowerManager
    if (power != null && !power.isInteractive) return
    foreground = latestForeground(now) ?: foreground
    val pkg = foreground
    val o = overlay ?: return
    if (pkg != null && pkg in blocked && pkg !in allowed && InstalledApps.canDrawOverlays(this)) {
      o.show(appName(pkg), kind, endsAt)
    } else {
      o.hide()
    }
  }

  /** The app that most recently came to the front since the last look, if any did. */
  private fun latestForeground(now: Long): String? {
    val usage = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return null
    val events = try {
      usage.queryEvents(lastQuery - 2_000, now)
    } catch (e: SecurityException) {
      return null
    }
    lastQuery = now
    val event = UsageEvents.Event()
    var latest: String? = null
    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      @Suppress("DEPRECATION")
      if (event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND) latest = event.packageName
    }
    return latest
  }

  private fun appName(pkg: String): String = try {
    packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
  } catch (e: Exception) {
    "This app"
  }

  private fun startAsForeground() {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(CHANNEL, "Blocking apps during sessions", NotificationManager.IMPORTANCE_LOW)
      channel.description = "Shown while ALLWARD is blocking the apps you chose for a focus or study session."
      manager.createNotificationChannel(channel)
    }
    val open = packageManager.getLaunchIntentForPackage(packageName)
    val tap = open?.let { PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL) else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    val notification = builder
      .setSmallIcon(smallIcon())
      .setContentTitle(if (blocked.size == 1) "Blocking 1 app" else "Blocking ${blocked.size} apps")
      .setContentText("Until ${BlockOverlay.clock(this, endsAt)}, for your ${sessionWord(kind)}.")
      .setOngoing(true)
      .setContentIntent(tap)
      .build()
    if (Build.VERSION.SDK_INT >= 34) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  /**
   * The same white notification icon as ALLWARD's reminders (made by expo-notifications from
   * assets/notification-icon.png). Never the app icon: an adaptive icon can crash notifications
   * on Android 8.
   */
  private fun smallIcon(): Int {
    @Suppress("DiscouragedApi")
    val id = resources.getIdentifier("notification_icon", "drawable", packageName)
    return if (id != 0) id else android.R.drawable.ic_lock_idle_lock
  }

  private fun finish() {
    handler.removeCallbacks(tick)
    overlay?.hide()
    overlay = null
    clear(this)
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    handler.removeCallbacks(tick)
    overlay?.hide()
    overlay = null
    super.onDestroy()
  }

  companion object {
    const val POLL_MS = 700L
    private const val PREFS = "allward.focusblock"
    private const val KEY_APPS = "apps"
    private const val KEY_ENDS = "endsAt"
    private const val KEY_KIND = "kind"
    private const val CHANNEL = "allward-focus-block"
    private const val NOTIFICATION_ID = 7301

    fun sessionWord(kind: String) = if (kind == "study") "study session" else "focus session"

    /** Saves what to block and until when, then starts (or updates) the service. */
    fun start(context: Context, apps: Collection<String>, endsAt: Long, kind: String): Boolean {
      if (apps.isEmpty() || endsAt <= System.currentTimeMillis()) return false
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        .putStringSet(KEY_APPS, apps.toSet())
        .putLong(KEY_ENDS, endsAt)
        .putString(KEY_KIND, kind)
        .apply()
      val intent = Intent(context, AppBlockService::class.java)
      return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent) else context.startService(intent)
        true
      } catch (e: Exception) {
        clear(context)
        false
      }
    }

    fun stop(context: Context) {
      clear(context)
      context.stopService(Intent(context, AppBlockService::class.java))
    }

    fun isRunning(context: Context): Boolean {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      return prefs.getLong(KEY_ENDS, 0L) > System.currentTimeMillis() && !prefs.getStringSet(KEY_APPS, emptySet()).isNullOrEmpty()
    }

    private fun clear(context: Context) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
    }
  }
}
