package com.bolaji.kin.overlay

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Settings

/**
 * The phone restarted, or Kin was updated, so nothing is listening for "Hey Kin". Android does not let
 * an app start using the microphone from here; Kin has to be open. In Kin Sight, Kin opens itself once
 * (Android allows that when Kin may display over other apps). Otherwise a notification asks for it.
 */
class AfterRestart : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    if (!WakeWordService.wanted(context)) return
    // Cleared again as soon as Kin is listening.
    KinNotifications.askToReopen(context)
    if (WakeWordService.prefs(context).getBoolean(WakeWordService.EXTRA_REOPEN, false) && Settings.canDrawOverlays(context)) {
      try {
        context.packageManager.getLaunchIntentForPackage(context.packageName)?.let { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
      } catch (_: Exception) {}
    }
  }
}
