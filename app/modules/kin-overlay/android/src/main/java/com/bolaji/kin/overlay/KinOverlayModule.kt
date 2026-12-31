package com.bolaji.kin.overlay

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.nfc.NfcAdapter
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KinOverlayModule : Module() {
  private val TAG_KINDS = NfcAdapter.FLAG_READER_NFC_A or NfcAdapter.FLAG_READER_NFC_B or NfcAdapter.FLAG_READER_NFC_F or NfcAdapter.FLAG_READER_NFC_V or NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK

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

    // Words for Android's own notifications, in the language picked in the app.
    Function("setTexts") { texts: Map<String, String> -> KinNotifications.save(context, texts) }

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
    Function("setPanel") { items: List<Map<String, String>>, speak: Boolean, intro: String? ->
      HelperPanel.save(context, items, speak, intro)
    }
    Function("setVolumeSos") { on: Boolean ->
      context.getSharedPreferences("kin_overlay", Context.MODE_PRIVATE).edit().putBoolean("volume_sos", on).apply()
    }
    Function("hideBubble") { context.stopService(Intent(context, OverlayService::class.java)) }
    Function("isShowing") { OverlayService.running }

    // ---- "Hey Kin"
    Function("startWakeWord") { opts: Map<String, Any?> ->
      val i = Intent(context, WakeWordService::class.java)
        .putExtra(WakeWordService.EXTRA_SENSITIVITY, opts["sensitivity"] as? String ?: "normal")
        .putExtra(WakeWordService.EXTRA_CHIME, opts["chime"] as? Boolean ?: true)
        .putExtra(WakeWordService.EXTRA_LOW_BATTERY, opts["pauseLowBattery"] as? Boolean ?: false)
        .putExtra(WakeWordService.EXTRA_SCREEN_OFF, opts["screenOff"] as? Boolean ?: true)
        .putExtra(WakeWordService.EXTRA_ONLY_MY_VOICE, opts["onlyMyVoice"] as? Boolean ?: false)
        .putExtra(WakeWordService.EXTRA_REOPEN, opts["reopen"] as? Boolean ?: false)
      try {
        ContextCompat.startForegroundService(context, i)
      } catch (_: IllegalStateException) {
        // Kin went to the background first. It starts the next time Kin is opened.
      }
    }
    Function("pauseWakeWord") { ms: Double -> WakeWordService.pauseFor(ms.toLong()) }
    Function("stopWakeWord") { WakeWordService.turnOff(context) }
    Function("wakeStatus") { WakeWordService.status }
    Function("clearWakeNotice") { KinBus.clearWake(context) }

    // ---- lock screen
    Function("isLocked") { KinBus.isLocked(context) }
    // Asks for the PIN, pattern or fingerprint. Resolves true once the phone is unlocked.
    AsyncFunction("requestUnlock") { promise: Promise ->
      val activity = appContext.currentActivity
      val km = context.getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager
      if (!km.isKeyguardLocked) return@AsyncFunction promise.resolve(true)
      if (activity == null || android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.O) return@AsyncFunction promise.resolve(false)
      activity.runOnUiThread {
        km.requestDismissKeyguard(activity, object : android.app.KeyguardManager.KeyguardDismissCallback() {
          override fun onDismissSucceeded() = promise.resolve(true)
          override fun onDismissCancelled() = promise.resolve(false)
          override fun onDismissError() = promise.resolve(false)
        })
      }
    }
    // Android 14 and newer let the person (or the store) stop an app from lighting up the locked screen.
    Function("canWakeScreen") {
      Build.VERSION.SDK_INT < 34 || (context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager).canUseFullScreenIntent()
    }
    Function("openWakeScreenSettings") {
      if (Build.VERSION.SDK_INT >= 34) {
        context.startActivity(
          Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
      }
    }
    // The talk is over: back to the lock screen, so nothing of Kin stays open on it.
    Function("leaveLockScreen") {
      val activity = appContext.currentActivity
      if (activity != null && KinBus.isLocked(context)) activity.runOnUiThread { activity.moveTaskToBack(true) }
    }

    // ---- stickers (NFC) on doors, tins and shelves: only the sticker's own number is read
    Function("canReadTags") { NfcAdapter.getDefaultAdapter(context)?.isEnabled == true }
    Function("watchTags") { on: Boolean ->
      val nfc = NfcAdapter.getDefaultAdapter(context)
      val activity = appContext.currentActivity
      if (nfc != null && activity != null) {
        activity.runOnUiThread {
          try {
            if (on) nfc.enableReaderMode(activity, { tag -> KinBus.emit("tag", tag.id.joinToString("") { "%02x".format(it) }) }, TAG_KINDS, null)
            else nfc.disableReaderMode(activity)
          } catch (_: Exception) {}
        }
      }
    }
    // Some phones stop background listening to save battery unless Kin is left alone.
    Function("isBatteryFree") {
      (context.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(context.packageName)
    }
    Function("openBatterySettings") {
      context.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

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
    // ---- Kin Sight: a short clip for the voiceprint check
    AsyncFunction("recordPcm") { seconds: Double, promise: Promise ->
      Thread {
        try {
          promise.resolve(VoiceClip.record(seconds))
        } catch (e: Exception) {
          promise.reject("ERR_RECORD", e.message ?: "record failed", e)
        }
      }.start()
    }
    // ---- "Hey Kin" only for your voice: fingerprints made and kept on the phone
    AsyncFunction("voiceSample") { seconds: Double, promise: Promise ->
      Thread {
        try {
          val vec = SpeakerId.sample(context, seconds)
          promise.resolve(vec?.map { it.toDouble() })
        } catch (e: Exception) {
          promise.reject("ERR_VOICE", e.message ?: "voice sample failed", e)
        }
      }.start()
    }
    Function("setVoices") { json: String -> SpeakerId.save(context, json) }
    Function("clearVoices") { SpeakerId.clear(context) }
    Function("lastWake") { SpeakerId.lastWake(context) }
    // ---- money care: bank alerts the phone saw while Kin was closed
    Function("takeBankAlerts") { KinNotificationListener.takeAlerts().map { mapOf("text" to it.first, "at" to it.second.toDouble()) } }
    // ---- laptop: wake it from sleep on the same Wi-Fi (Wake-on-LAN "magic packet")
    AsyncFunction("wakeOnLan") { macs: List<String>, broadcast: String?, promise: Promise ->
      Thread {
        promise.resolve(WakeOnLan.send(context, macs, broadcast))
      }.start()
    }

    // ---- installing a newer Kin (website builds only)
    Function("canInstall") { KinUpdater.canInstall(context) }
    Function("openInstallSettings") { KinUpdater.openSettings(context) }
    Function("updateProgress") { KinUpdater.progress }
    AsyncFunction("installUpdate") { url: String, sha256: String, size: Double, promise: Promise ->
      val ctx = context
      Thread {
        KinUpdater.update(ctx, url, sha256, size.toLong()) { why -> promise.resolve(mapOf("ok" to (why == null), "detail" to why)) }
      }.start()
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
