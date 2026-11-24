package com.bolaji.kin.overlay

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.animation.AccelerateDecelerateInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.abs

/** Kin floating over other apps: drag it around, tap to talk, long press to listen. */
class OverlayService : Service() {
  companion object {
    const val NOTIFICATION_ID = 41
    @Volatile var running = false
    const val EXTRA_STAGE = "stage"
    const val EXTRA_SIZE = "size"
    const val EXTRA_EDGE = "edge"
    const val EXTRA_TEXT = "text"
    const val EXTRA_WANDER = "wander"
    const val ACTION_SAY = "com.bolaji.kin.SAY"
    const val ACTION_HIDE = "com.bolaji.kin.HIDE"
  }

  private lateinit var wm: WindowManager
  private var root: LinearLayout? = null
  private var fox: ImageView? = null
  private var bubble: TextView? = null
  private var params: WindowManager.LayoutParams? = null
  private var bob: ValueAnimator? = null
  private val main = Handler(Looper.getMainLooper())
  private val hideBubble = Runnable { bubble?.visibility = View.GONE }
  private var edge = "right"
  private var panel: View? = null
  private var screenText: String = ""
  private var screenApp: String = ""
  private var voice: PanelVoice? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val n = KinNotifications.presence(this, KinNotifications.text(this, KinNotifications.FLOATING))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, n)
    }
    if (!Settings.canDrawOverlays(this)) {
      stopSelf()
      return START_NOT_STICKY
    }
    when (intent?.action) {
      ACTION_HIDE -> {
        stopSelf()
        return START_NOT_STICKY
      }
      ACTION_SAY -> {
        intent.getStringExtra(EXTRA_TEXT)?.let { say(it) }
        return START_STICKY
      }
    }
    edge = intent?.getStringExtra(EXTRA_EDGE) ?: edge
    show(
      intent?.getStringExtra(EXTRA_STAGE) ?: "young",
      intent?.getStringExtra(EXTRA_SIZE) ?: "small",
      intent?.getBooleanExtra(EXTRA_WANDER, true) ?: true,
    )
    intent?.getStringExtra(EXTRA_TEXT)?.let { say(it) }
    running = true
    return START_STICKY
  }

  private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  @SuppressLint("ClickableViewAccessibility")
  private fun show(stage: String, size: String, wander: Boolean) {
    val px = dp(when (size) { "tiny" -> 56; "big" -> 112; else -> 80 })
    val res = when (stage) { "grown" -> R.drawable.kin_grown; "hatchling", "egg" -> R.drawable.kin_hatchling; else -> R.drawable.kin_young }

    if (root == null) {
      val b = TextView(this).apply {
        setTextColor(Color.parseColor("#F6F0E2"))
        textSize = 14f
        setPadding(dp(14), dp(10), dp(14), dp(10))
        maxWidth = dp(240)
        background = GradientDrawable().apply {
          cornerRadius = dp(18).toFloat()
          setColor(Color.parseColor("#E61A2140"))
          setStroke(dp(1), Color.parseColor("#80FFD98A"))
        }
        visibility = View.GONE
      }
      val f = ImageView(this).apply {
        scaleType = ImageView.ScaleType.FIT_CENTER
        contentDescription = "Kin"
      }
      val layout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER_HORIZONTAL
        addView(b, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(4) })
        addView(f, LinearLayout.LayoutParams(px, px))
      }
      val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
      val p = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        type,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
        PixelFormat.TRANSLUCENT,
      ).apply {
        gravity = Gravity.TOP or Gravity.START
        // Come back where the user last left Kin, or start on the right a third of the way down.
        val prefs = getSharedPreferences("kin_overlay", MODE_PRIVATE)
        val dm = resources.displayMetrics
        x = prefs.getInt("x", dm.widthPixels - px).coerceIn(0, (dm.widthPixels - px).coerceAtLeast(0))
        y = prefs.getInt("y", dm.heightPixels / 3).coerceIn(0, (dm.heightPixels - px).coerceAtLeast(0))
      }
      attachTouch(f, p)
      layout.setOnTouchListener { _, e ->
        if (e.action == MotionEvent.ACTION_OUTSIDE && panel != null) closePanel()
        false
      }
      wm.addView(layout, p)
      root = layout
      fox = f
      bubble = b
      params = p
    }
    fox?.setImageResource(res)
    fox?.layoutParams = (fox?.layoutParams as LinearLayout.LayoutParams).apply { width = px; height = px }
    root?.let { wm.updateViewLayout(it, params) }
    startBob(wander)
  }

  private fun startBob(on: Boolean) {
    bob?.cancel()
    if (!on) return
    bob = ValueAnimator.ofFloat(0f, -dp(6).toFloat()).apply {
      duration = 1600
      repeatMode = ValueAnimator.REVERSE
      repeatCount = ValueAnimator.INFINITE
      interpolator = AccelerateDecelerateInterpolator()
      addUpdateListener { fox?.translationY = it.animatedValue as Float }
      start()
    }
  }

  @SuppressLint("ClickableViewAccessibility")
  private fun attachTouch(view: View, p: WindowManager.LayoutParams) {
    var startX = 0
    var startY = 0
    var touchX = 0f
    var touchY = 0f
    var moved = false
    var downAt = 0L
    val longPress = Runnable {
      if (!moved) {
        KinBus.emit("longPress")
        KinBus.openApp(this, voice = true)
      }
    }
    view.setOnTouchListener { _, e ->
      when (e.action) {
        MotionEvent.ACTION_DOWN -> {
          startX = p.x; startY = p.y; touchX = e.rawX; touchY = e.rawY; moved = false; downAt = System.currentTimeMillis()
          main.postDelayed(longPress, 600)
          true
        }
        MotionEvent.ACTION_MOVE -> {
          val dx = (e.rawX - touchX).toInt()
          val dy = (e.rawY - touchY).toInt()
          if (abs(dx) > dp(6) || abs(dy) > dp(6)) {
            moved = true
            main.removeCallbacks(longPress)
          }
          if (moved) {
            p.x = startX + dx
            p.y = startY + dy
            root?.let { wm.updateViewLayout(it, p) }
          }
          true
        }
        MotionEvent.ACTION_UP -> {
          main.removeCallbacks(longPress)
          if (!moved && System.currentTimeMillis() - downAt < 600) {
            KinBus.emit("tap")
            togglePanel()
          } else if (moved) {
            if (edge == "free") remember(p) else snapToEdge(p)
          }
          true
        }
        else -> false
      }
    }
  }

  private fun remember(p: WindowManager.LayoutParams) {
    getSharedPreferences("kin_overlay", MODE_PRIVATE).edit().putInt("x", p.x).putInt("y", p.y).apply()
  }

  // Slide to whichever side is closer, so Kin never sits in the middle of what you're reading.
  private fun snapToEdge(p: WindowManager.LayoutParams) {
    val w = resources.displayMetrics.widthPixels
    val width = root?.width ?: 0
    val target = if (p.x + width / 2 < w / 2) 0 else w - width
    ValueAnimator.ofInt(p.x, target).apply {
      duration = 220
      addUpdateListener {
        p.x = it.animatedValue as Int
        root?.let { r -> wm.updateViewLayout(r, p) }
      }
      addListener(object : android.animation.AnimatorListenerAdapter() {
        override fun onAnimationEnd(animation: android.animation.Animator) = remember(p)
      })
      start()
    }
  }

  // ---- The helper panel

  private fun togglePanel() {
    if (panel != null) closePanel() else openPanel()
  }

  private fun openPanel() {
    val r = root ?: return
    // What's on the screen right now (only with Kin's accessibility helper on).
    val a11y = KinAccessibilityService.instance
    screenText = try { a11y?.readScreen(6000).orEmpty() } catch (_: Exception) { "" }
    screenApp = try { a11y?.currentPackage().orEmpty() } catch (_: Exception) { "" }
    val speak = HelperPanel.speaks(this)
    val v = HelperPanel.build(this, big = speak) { id -> pick(id) }
    r.addView(v, 0, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(6) })
    panel = v
    bubble?.visibility = View.GONE
    wm.updateViewLayout(r, params)
    KinBus.emit("panelOpen")
    if (speak) {
      if (voice == null) voice = PanelVoice(this)
      voice?.speak("${HelperPanel.intro(this)} ${HelperPanel.items(this).joinToString(", ") { it.second }}.")
    }
  }

  private fun closePanel() {
    val r = root ?: return
    panel?.let { r.removeView(it) }
    panel = null
    voice?.stop()
    wm.updateViewLayout(r, params)
  }

  private fun pick(id: String) {
    closePanel()
    when (id) {
      "hide" -> {
        stopSelf()
        return
      }
      "open" -> {
        KinBus.openApp(this, voice = false)
        return
      }
    }
    // The app works on it in the background when it's running and can see the screen;
    // otherwise it opens on the helper page and uses what you copied.
    if (KinBus.listener != null && screenText.isNotBlank() && id != "laptop_tell") {
      val body = org.json.JSONObject().put("do", id).put("screen", screenText).put("app", screenApp).toString()
      KinBus.emit("panel", body)
    } else {
      HelperPanel.openApp(this, id)
    }
  }

  fun say(text: String) {
    main.post {
      bubble?.text = text
      bubble?.visibility = View.VISIBLE
      main.removeCallbacks(hideBubble)
      main.postDelayed(hideBubble, (4000 + text.length * 60L).coerceAtMost(15000))
    }
  }

  override fun onDestroy() {
    running = false
    voice?.shutdown()
    bob?.cancel()
    main.removeCallbacksAndMessages(null)
    root?.let { try { wm.removeView(it) } catch (_: Exception) {} }
    root = null
    KinBus.emit("dismiss")
    super.onDestroy()
  }
}
