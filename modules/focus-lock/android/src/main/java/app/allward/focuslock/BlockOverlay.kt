package app.allward.focuslock

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.text.format.DateFormat
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import java.util.Date

/**
 * The ALLWARD screen that covers a blocked app. Drawn over other apps ("Display over other
 * apps"), so it works while ALLWARD is in the background. Its colours are ALLWARD's brand
 * colours (src/theme/tokens.ts), repeated here because this is native code.
 */
class BlockOverlay(private val context: Context) {
  private val windows = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
  private var view: View? = null
  private var title: TextView? = null
  private var body: TextView? = null
  private var shownFor: String? = null

  fun show(appName: String, kind: String, endsAt: Long) {
    val key = "$appName|$kind|$endsAt"
    if (view != null && shownFor == key) return
    if (view == null) attach()
    title?.text = "$appName is blocked"
    body?.text = "Your ${AppBlockService.sessionWord(kind)} is on. $appName opens again at ${clock(context, endsAt)}."
    shownFor = key
  }

  fun hide() {
    val v = view ?: return
    try {
      windows.removeView(v)
    } catch (e: Exception) {
      // Already removed.
    }
    view = null
    shownFor = null
  }

  private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, context.resources.displayMetrics).toInt()

  private fun button(label: String, filled: Boolean, onTap: () -> Unit) = TextView(context).apply {
    text = label
    gravity = Gravity.CENTER
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
    typeface = Typeface.DEFAULT_BOLD
    setTextColor(if (filled) BG else ACCENT)
    setPadding(dp(16f), dp(14f), dp(16f), dp(14f))
    background = GradientDrawable().apply {
      cornerRadius = dp(28f).toFloat()
      if (filled) setColor(ACCENT) else setStroke(dp(1f), BORDER)
    }
    contentDescription = label
    isClickable = true
    setOnClickListener { onTap() }
  }

  private fun attach() {
    val root = object : LinearLayout(context) {
      // The back button leaves the blocked app instead of reaching it.
      override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
          if (event.action == KeyEvent.ACTION_UP) goHome()
          return true
        }
        return super.dispatchKeyEvent(event)
      }
    }.apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(BG)
      setPadding(dp(28f), dp(28f), dp(28f), dp(28f))
      isClickable = true
      isFocusable = true
      isFocusableInTouchMode = true
    }
    val mark = TextView(context).apply {
      text = "ALLWARD"
      setTextColor(ACCENT)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      typeface = Typeface.DEFAULT_BOLD
      letterSpacing = 0.2f
      gravity = Gravity.CENTER
    }
    val t = TextView(context).apply {
      setTextColor(TEXT)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
    }
    val b = TextView(context).apply {
      setTextColor(SECONDARY)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      gravity = Gravity.CENTER
      setLineSpacing(0f, 1.25f)
    }
    val wide = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
    fun gap(h: Float) = LinearLayout.LayoutParams(wide).apply { topMargin = dp(h) }
    root.addView(mark, wide)
    root.addView(t, gap(20f))
    root.addView(b, gap(12f))
    root.addView(button("Back to ALLWARD", true) { openAllward() }, gap(36f))
    root.addView(button("Go to home screen", false) { goHome() }, gap(12f))
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
    } else {
      @Suppress("DEPRECATION")
      WindowManager.LayoutParams.TYPE_PHONE
    }
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      type,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.OPAQUE,
    )
    try {
      windows.addView(root, params)
    } catch (e: Exception) {
      return // "Display over other apps" was turned off.
    }
    root.requestFocus()
    view = root
    title = t
    body = b
  }

  private fun openAllward() {
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return goHome()
    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
    hide()
    context.startActivity(open)
  }

  private fun goHome() {
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    hide()
    context.startActivity(home)
  }

  companion object {
    private val BG = Color.parseColor("#090B0A")
    private val TEXT = Color.parseColor("#F5F5F5")
    private val SECONDARY = Color.parseColor("#8E9591")
    private val ACCENT = Color.parseColor("#39F58B")
    private val BORDER = Color.parseColor("#292E2B")

    /** The time in the phone's own 12- or 24-hour style, e.g. "3:30 pm" or "15:30". */
    fun clock(context: Context, at: Long): String = DateFormat.getTimeFormat(context).format(Date(at))
  }
}
