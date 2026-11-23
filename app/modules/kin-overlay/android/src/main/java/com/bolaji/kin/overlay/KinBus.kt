package com.bolaji.kin.overlay

import android.app.KeyguardManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat

/** Tiny event bus so the services can talk to JavaScript through the module. */
object KinBus {
  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  fun emit(type: String, text: String? = null) {
    listener?.invoke(mapOf("type" to type, "text" to text))
  }

  /** Bring Kin's app to the front, straight into chat (and listening, for voice). */
  fun openApp(context: Context, voice: Boolean) {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(chatUrl(context, voice))).apply {
      setPackage(context.packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
    }
    try {
      context.startActivity(intent)
    } catch (_: Exception) {
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(it)
      }
    }
  }

  private const val WAKE_CHANNEL = "kin_wake"
  const val WAKE_NOTIFICATION = 43

  fun isLocked(context: Context): Boolean =
    (context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isKeyguardLocked

  /**
   * "Hey Kin" heard: open chat even on the lock screen. Android only lets a background app open a screen
   * when it may draw over other apps, so when that is off, or the phone is locked, we also post a
   * full-screen notification, which Android shows straight over the lock screen.
   */
  fun wakeApp(context: Context) {
    val url = chatUrl(context, voice = true)
    if (Settings.canDrawOverlays(context)) openApp(context, voice = true)
    if (!Settings.canDrawOverlays(context) || isLocked(context)) {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val name = KinNotifications.text(context, KinNotifications.WAKE_CHANNEL_NAME)
        nm.createNotificationChannel(NotificationChannel(WAKE_CHANNEL, name, NotificationManager.IMPORTANCE_HIGH).apply { setSound(null, null) })
      }
      val open = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
        setPackage(context.packageName)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      }
      val pi = PendingIntent.getActivity(context, 7, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
      val n = NotificationCompat.Builder(context, WAKE_CHANNEL)
        .setSmallIcon(context.applicationInfo.icon)
        .setContentTitle("Kin")
        .setContentText(KinNotifications.text(context, KinNotifications.HEARD))
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_CALL)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setAutoCancel(true)
        .setTimeoutAfter(30_000)
        .setContentIntent(pi)
        .setFullScreenIntent(pi, true)
        .build()
      try {
        nm.notify(WAKE_NOTIFICATION, n)
      } catch (_: SecurityException) {}
    }
  }

  fun clearWake(context: Context) {
    (context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(WAKE_NOTIFICATION)
  }

  private fun chatUrl(context: Context, voice: Boolean): String {
    val scheme = context.packageManager.getApplicationInfo(context.packageName, android.content.pm.PackageManager.GET_META_DATA)
      .metaData?.getString("kin.scheme") ?: "kin"
    return "$scheme://chat${if (voice) "?voice=1" else ""}"
  }

  fun isFullBuild(context: Context): Boolean =
    try {
      context.packageManager.getApplicationInfo(context.packageName, android.content.pm.PackageManager.GET_META_DATA)
        .metaData?.getString("kin.flavor") == "full"
    } catch (_: Exception) {
      false
    }
}
