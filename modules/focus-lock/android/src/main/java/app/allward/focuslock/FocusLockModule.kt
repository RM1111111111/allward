package app.allward.focuslock

import android.app.ActivityManager
import android.content.Context
import android.os.PowerManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Screen pinning ("lock task" mode) for focus and study sessions.
 *
 * ALLWARD isn't a device owner, so Android shows its own "Pin this app?" prompt, and the person
 * can always unpin (that's Android's rule, and it keeps the phone usable in an emergency).
 * Nothing here needs a special permission.
 */
class FocusLockModule : Module() {
  private fun lockState(): Int {
    val context = appContext.reactContext ?: return ActivityManager.LOCK_TASK_MODE_NONE
    val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
      ?: return ActivityManager.LOCK_TASK_MODE_NONE
    return am.lockTaskModeState
  }

  override fun definition() = ModuleDefinition {
    Name("FocusLock")

    /** 0 = not pinned, 1 = locked by a device policy, 2 = pinned by the person. */
    Function("state") { lockState() }

    /** False while the screen is off, so turning the screen off isn't counted as leaving ALLWARD. */
    Function("isScreenOn") {
      val context = appContext.reactContext ?: return@Function true
      val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return@Function true
      pm.isInteractive
    }

    /** Asks Android to pin ALLWARD. Returns false if there's no screen to pin. */
    AsyncFunction("start") {
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      if (lockState() == ActivityManager.LOCK_TASK_MODE_NONE) activity.startLockTask()
      true
    }.runOnQueue(Queues.MAIN)

    /** Unpins ALLWARD if it is pinned. */
    AsyncFunction("stop") {
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      if (lockState() != ActivityManager.LOCK_TASK_MODE_NONE) {
        try {
          activity.stopLockTask()
        } catch (e: SecurityException) {
          return@AsyncFunction false
        }
      }
      true
    }.runOnQueue(Queues.MAIN)
  }
}
