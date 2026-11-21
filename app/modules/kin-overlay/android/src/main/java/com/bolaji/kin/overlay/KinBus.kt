package com.bolaji.kin.overlay

import android.content.Context
import android.content.Intent
import android.net.Uri

/** Tiny event bus so the services can talk to JavaScript through the module. */
object KinBus {
  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  fun emit(type: String, text: String? = null) {
    listener?.invoke(mapOf("type" to type, "text" to text))
  }

  /** Bring Kin's app to the front, straight into chat (and listening, for voice). */
  fun openApp(context: Context, voice: Boolean) {
    val scheme = context.packageManager.getApplicationInfo(context.packageName, android.content.pm.PackageManager.GET_META_DATA)
      .metaData?.getString("kin.scheme") ?: "kin"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("$scheme://chat${if (voice) "?voice=1" else ""}")).apply {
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

  fun isFullBuild(context: Context): Boolean =
    try {
      context.packageManager.getApplicationInfo(context.packageName, android.content.pm.PackageManager.GET_META_DATA)
        .metaData?.getString("kin.flavor") == "full"
    } catch (_: Exception) {
      false
    }
}
