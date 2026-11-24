package com.bolaji.kin.overlay

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Full version only. Lets Kin read the screen and tap or type when the user asks.
 * Every action goes through Kin's ask-first rules in the app before it reaches here.
 */
class KinAccessibilityService : AccessibilityService() {
  companion object {
    @Volatile var instance: KinAccessibilityService? = null
    // Never read or type into these, whatever is asked.
    private val blockedPackages = setOf("com.android.settings")
  }

  override fun onServiceConnected() {
    instance = this
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {}

  // Kin Sight: press volume down five times quickly for SOS (works with the screen locked
  // while Kin's helper is on). The key still changes the volume as usual.
  private val volumePresses = ArrayDeque<Long>()

  override fun onKeyEvent(event: KeyEvent): Boolean {
    if (event.keyCode != KeyEvent.KEYCODE_VOLUME_DOWN || event.action != KeyEvent.ACTION_DOWN || event.repeatCount > 0) return false
    if (!getSharedPreferences("kin_overlay", MODE_PRIVATE).getBoolean("volume_sos", false)) return false
    val now = System.currentTimeMillis()
    volumePresses.addLast(now)
    while (volumePresses.isNotEmpty() && now - volumePresses.first() > 3000) volumePresses.removeFirst()
    if (volumePresses.size >= 5) {
      volumePresses.clear()
      KinBus.emit("sos")
      val scheme = packageManager.getApplicationInfo(packageName, android.content.pm.PackageManager.GET_META_DATA).metaData?.getString("kin.scheme") ?: "kin"
      try {
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("$scheme://sight/sos?kind=sos&auto=1")).setPackage(packageName).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
      } catch (_: Exception) {}
    }
    return false
  }
  override fun onInterrupt() {}

  override fun onDestroy() {
    instance = null
    super.onDestroy()
  }

  private fun root(): AccessibilityNodeInfo? = rootInActiveWindow

  fun currentPackage(): String = root()?.packageName?.toString() ?: ""

  /** Visible text on screen, skipping password fields. */
  fun readScreen(limit: Int = 4000): String {
    val r = root() ?: return ""
    if (currentPackage() in blockedPackages) return "(Kin doesn't read this screen)"
    val out = StringBuilder()
    fun walk(n: AccessibilityNodeInfo?, depth: Int) {
      if (n == null || depth > 40 || out.length > limit) return
      if (!n.isPassword) {
        val t = n.text?.toString()?.trim().orEmpty().ifEmpty { n.contentDescription?.toString()?.trim().orEmpty() }
        if (t.isNotEmpty()) out.append(t).append('\n')
      }
      for (i in 0 until n.childCount) walk(n.getChild(i), depth + 1)
    }
    walk(r, 0)
    return out.toString().take(limit)
  }

  private fun find(pred: (AccessibilityNodeInfo) -> Boolean): AccessibilityNodeInfo? {
    val r = root() ?: return null
    val queue = ArrayDeque<AccessibilityNodeInfo>()
    queue.add(r)
    var seen = 0
    while (queue.isNotEmpty() && seen < 3000) {
      val n = queue.removeFirst()
      seen++
      if (pred(n)) return n
      for (i in 0 until n.childCount) n.getChild(i)?.let { queue.add(it) }
    }
    return null
  }

  private fun clickable(n: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
    var x = n
    while (x != null && !x.isClickable) x = x.parent
    return x
  }

  fun tapText(text: String): Boolean {
    val want = text.lowercase()
    val n = find { (it.text?.toString()?.lowercase()?.contains(want) == true) || (it.contentDescription?.toString()?.lowercase()?.contains(want) == true) }
    return clickable(n)?.performAction(AccessibilityNodeInfo.ACTION_CLICK) ?: false
  }

  fun tapId(viewId: String): Boolean {
    val r = root() ?: return false
    val n = r.findAccessibilityNodeInfosByViewId(viewId).firstOrNull()
    return clickable(n)?.performAction(AccessibilityNodeInfo.ACTION_CLICK) ?: false
  }

  fun typeText(text: String): Boolean {
    val n = find { it.isEditable && it.isFocused } ?: find { it.isEditable } ?: return false
    if (n.isPassword) return false
    val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) }
    return n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
  }

  fun global(action: String): Boolean {
    val a = when (action) {
      "back" -> GLOBAL_ACTION_BACK
      "home" -> GLOBAL_ACTION_HOME
      "recents" -> GLOBAL_ACTION_RECENTS
      "notifications" -> GLOBAL_ACTION_NOTIFICATIONS
      else -> return false
    }
    return performGlobalAction(a)
  }
}
