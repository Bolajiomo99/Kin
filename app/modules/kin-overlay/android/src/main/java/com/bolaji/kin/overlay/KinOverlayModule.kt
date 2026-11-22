package com.bolaji.kin.overlay

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KinOverlayModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is gone" }

  override fun definition() = ModuleDefinition {
    Name("KinOverlay")
    Events("onEvent")

    OnCreate {
      KinBus.listener = { body -> sendEvent("onEvent", body) }
    }
    OnDestroy {
      KinBus.listener = null
    }

    Function("isFullBuild") { KinBus.isFullBuild(context) }

    // ---- floating fox
    Function("canDrawOverlays") { Settings.canDrawOverlays(context) }
    Function("openOverlaySettings") {
      context.startActivity(
        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    }
    Function("showBubble") { opts: Map<String, Any?> ->
      if (!Settings.canDrawOverlays(context)) return@Function false
      val i = Intent(context, OverlayService::class.java)
        .putExtra(OverlayService.EXTRA_STAGE, opts["stage"] as? String ?: "young")
        .putExtra(OverlayService.EXTRA_SIZE, opts["size"] as? String ?: "small")
        .putExtra(OverlayService.EXTRA_EDGE, opts["edge"] as? String ?: "right")
        .putExtra(OverlayService.EXTRA_WANDER, opts["wander"] as? Boolean ?: true)
      (opts["text"] as? String)?.let { i.putExtra(OverlayService.EXTRA_TEXT, it) }
      ContextCompat.startForegroundService(context, i)
      true
    }
    Function("say") { text: String ->
      if (OverlayService.running) {
        ContextCompat.startForegroundService(context, Intent(context, OverlayService::class.java).setAction(OverlayService.ACTION_SAY).putExtra(OverlayService.EXTRA_TEXT, text))
      }
    }
    Function("hideBubble") { context.stopService(Intent(context, OverlayService::class.java)) }
    Function("isShowing") { OverlayService.running }

    // ---- "Hey Kin"
    Function("startWakeWord") { opts: Map<String, Any?> ->
      val i = Intent(context, WakeWordService::class.java)
        .putExtra(WakeWordService.EXTRA_SENSITIVITY, opts["sensitivity"] as? String ?: "normal")
        .putExtra(WakeWordService.EXTRA_CHIME, opts["chime"] as? Boolean ?: true)
        .putExtra(WakeWordService.EXTRA_LOW_BATTERY, opts["pauseLowBattery"] as? Boolean ?: false)
      ContextCompat.startForegroundService(context, i)
    }
    Function("pauseWakeWord") { ms: Double ->
      if (WakeWordService.running) {
        ContextCompat.startForegroundService(context, Intent(context, WakeWordService::class.java).setAction(WakeWordService.ACTION_PAUSE).putExtra("ms", ms.toLong()))
      }
    }
    Function("stopWakeWord") { context.stopService(Intent(context, WakeWordService::class.java)) }
    Function("wakeStatus") { WakeWordService.status }

    // ---- phone helper (full version)
    Function("isAccessibilityOn") {
      isListed(Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES), ComponentName(context, KinAccessibilityService::class.java))
    }
    Function("openAccessibilitySettings") {
      context.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    Function("isNotificationAccessOn") {
      isListed(Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners"), ComponentName(context, KinNotificationListener::class.java))
    }
    Function("openNotificationAccessSettings") {
      context.startActivity(Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
    AsyncFunction("phone") { action: String, args: Map<String, String>, promise: Promise ->
      val ctx = context
      android.os.Handler(android.os.Looper.getMainLooper()).post {
        PhoneActions(ctx).run(action, args) { r -> promise.resolve(mapOf("ok" to r.ok, "detail" to r.detail)) }
      }
    }
  }

  // Android keeps these as a ':'-separated list, sometimes in the short ".Class" form, so compare parsed names.
  private fun isListed(list: String?, me: ComponentName): Boolean =
    (list ?: "").split(':').any { entry ->
      ComponentName.unflattenFromString(entry.trim())?.let { it.packageName == me.packageName && it.className == me.className } ?: false
    }
}
