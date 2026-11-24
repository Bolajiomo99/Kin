package com.bolaji.kin.overlay

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.speech.tts.TextToSpeech
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * The helper panel that opens when you tap the floating fox: Act on this, Draft a reply,
 * Save, Copy, Analyze, Solve, Translate, Read aloud, Remind me, Send to laptop, Tell my
 * laptop, Open Kin, Hide. In Kin Sight it reads the choices out loud.
 *
 * The labels come from the app (in the person's language) and are kept in preferences so the
 * panel still works when the app is closed.
 */
object HelperPanel {
  private const val PREFS = "kin_overlay"
  private const val KEY_ITEMS = "panel_items"
  private const val KEY_SPEAK = "panel_speak"
  private const val KEY_INTRO = "panel_intro"

  val DEFAULT = listOf(
    "act" to "Act on this",
    "draft" to "Draft a reply",
    "save" to "Save",
    "copy" to "Copy",
    "analyze" to "Analyze",
    "solve" to "Solve",
    "translate" to "Translate",
    "read" to "Read aloud",
    "remind" to "Remind me",
    "laptop_send" to "Send to laptop",
    "laptop_tell" to "Tell my laptop",
    "open" to "Open Kin",
    "hide" to "Hide",
  )

  /** Saved by the app: labels, and whether to speak them (Kin Sight). */
  fun save(context: Context, items: List<Map<String, String>>, speak: Boolean, intro: String?) {
    val arr = JSONArray()
    items.forEach { arr.put(JSONObject().put("id", it["id"]).put("label", it["label"])) }
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString(KEY_ITEMS, arr.toString())
      .putBoolean(KEY_SPEAK, speak)
      .putString(KEY_INTRO, intro)
      .apply()
  }

  fun items(context: Context): List<Pair<String, String>> {
    val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_ITEMS, null) ?: return DEFAULT
    return try {
      val arr = JSONArray(raw)
      (0 until arr.length()).map { arr.getJSONObject(it).let { o -> o.getString("id") to o.getString("label") } }.ifEmpty { DEFAULT }
    } catch (_: Exception) {
      DEFAULT
    }
  }

  fun speaks(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_SPEAK, false)
  fun intro(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_INTRO, null) ?: "What do you need? Your choices are:"

  private fun dp(context: Context, v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), context.resources.displayMetrics).toInt()

  /** Builds the panel view. Each button calls [onPick] with its id. */
  fun build(context: Context, big: Boolean, onPick: (String) -> Unit): View {
    val list = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(context, 8), dp(context, 8), dp(context, 8), dp(context, 8))
      background = GradientDrawable().apply {
        cornerRadius = dp(context, 20).toFloat()
        setColor(Color.parseColor("#F2141A2E"))
        setStroke(dp(context, 1), Color.parseColor("#80FFD98A"))
      }
    }
    items(context).forEach { (id, label) ->
      val b = TextView(context).apply {
        text = label
        contentDescription = label
        setTextColor(Color.parseColor(if (id == "hide") "#A9B0C8" else "#F6F0E2"))
        textSize = if (big) 20f else 15f
        gravity = Gravity.CENTER_VERTICAL
        minHeight = dp(context, if (big) 60 else 44)
        setPadding(dp(context, 14), 0, dp(context, 14), 0)
        isClickable = true
        isFocusable = true
        background = GradientDrawable().apply {
          cornerRadius = dp(context, 14).toFloat()
          setColor(Color.parseColor(if (id == "laptop_send" || id == "laptop_tell") "#2A7FD8E6" else "#1AF5B547"))
        }
        setOnClickListener { onPick(id) }
      }
      list.addView(b, LinearLayout.LayoutParams(dp(context, if (big) 260 else 200), LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(context, 6) })
    }
    val maxH = (context.resources.displayMetrics.heightPixels * 0.6).toInt()
    return object : ScrollView(context) {
      override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        super.onMeasure(widthMeasureSpec, View.MeasureSpec.makeMeasureSpec(maxH, View.MeasureSpec.AT_MOST))
      }
    }.apply {
      isVerticalScrollBarEnabled = false
      addView(list)
    }
  }

  /** When the app isn't running (or can't see the screen), open it on the helper page. */
  fun openApp(context: Context, id: String) {
    val scheme = context.packageManager.getApplicationInfo(context.packageName, android.content.pm.PackageManager.GET_META_DATA)
      .metaData?.getString("kin.scheme") ?: "kin"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("$scheme://helper?do=${Uri.encode(id)}")).apply {
      setPackage(context.packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
    }
    try {
      context.startActivity(intent)
    } catch (_: Exception) {
      KinBus.openApp(context, voice = false)
    }
  }
}

/** A small voice for the panel, so Kin Sight can speak even while the app is closed. */
class PanelVoice(context: Context) {
  private var ready = false
  private var pending: String? = null
  private val tts = TextToSpeech(context.applicationContext) { status ->
    ready = status == TextToSpeech.SUCCESS
    if (ready) pending?.let { speakNow(it) }
    pending = null
  }

  fun speak(text: String) {
    if (ready) speakNow(text) else pending = text
  }

  private fun speakNow(text: String) {
    tts.language = Locale.getDefault()
    tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "kin-panel")
  }

  fun stop() {
    if (ready) tts.stop()
  }

  fun shutdown() = tts.shutdown()
}
