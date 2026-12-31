package com.bolaji.kin.overlay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat

/** The small "Kin is here" notification Android requires while Kin floats or listens. */
internal object KinNotifications {
  const val CHANNEL = "kin_presence"

  private const val PREFS = "kin_texts"
  const val FLOATING = "floating"
  const val LISTENING = "listening"
  const val HEARD = "heard"
  const val CHANNEL_NAME = "channel"
  const val WAKE_CHANNEL_NAME = "wakeChannel"
  const val UPDATED = "updated"

  private val english = mapOf(
    FLOATING to "Floating on your screen",
    LISTENING to "Listening for \"Hey Kin\"",
    HEARD to "I'm listening…",
    CHANNEL_NAME to "Kin is here",
    WAKE_CHANNEL_NAME to "Hey Kin",
    UPDATED to "Kin is updated. Tap to open.",
  )

  /** The words in the language the person picked in the app (sent over with setTexts), else English. */
  fun text(context: Context, key: String): String =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(key, null) ?: english.getValue(key)

  fun save(context: Context, texts: Map<String, String>) {
    val e = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
    texts.forEach { (k, v) -> if (k in english && v.isNotBlank()) e.putString(k, v) }
    e.apply()
    // Relabel what is already on screen so a language change shows straight away.
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (OverlayService.running) nm.notify(OverlayService.NOTIFICATION_ID, presence(context, text(context, FLOATING)))
    if (WakeWordService.status in setOf("loading", "downloading", "listening", "paused")) nm.notify(WakeWordService.NOTIFICATION_ID, presence(context, text(context, LISTENING)))
  }

  fun presence(context: Context, text: String): Notification {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      // Creating it again with the same id only renames it, so the name follows the app's language.
      val ch = NotificationChannel(CHANNEL, text(context, CHANNEL_NAME), NotificationManager.IMPORTANCE_MIN)
      ch.setShowBadge(false)
      nm.createNotificationChannel(ch)
    }
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
    val pi = launch?.let { PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }
    return NotificationCompat.Builder(context, CHANNEL)
      .setContentTitle("Kin")
      .setContentText(text)
      .setSmallIcon(context.applicationInfo.icon)
      .setOngoing(true)
      .setPriority(NotificationCompat.PRIORITY_MIN)
      .setContentIntent(pi)
      .build()
  }
}
