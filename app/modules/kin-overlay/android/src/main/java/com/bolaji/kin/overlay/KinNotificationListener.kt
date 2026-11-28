package com.bolaji.kin.overlay

import android.app.Notification
import android.app.RemoteInput
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** Full version only. Keeps the last few message notifications so Kin can summarise and reply. */
class KinNotificationListener : NotificationListenerService() {
  data class Item(val key: String, val app: String, val title: String, val text: String, val time: Long, val canReply: Boolean)

  companion object {
    @Volatile var instance: KinNotificationListener? = null
    private val recent = ArrayDeque<Item>()
    private val replies = HashMap<String, Notification.Action>()
    private val watched = setOf(
      "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "com.google.android.apps.messaging",
      "com.facebook.orca", "com.instagram.android", "com.twitter.android", "com.linkedin.android",
      "com.google.android.gm", "com.snapchat.android", "com.zhiliaoapp.musically", "com.discord", "com.slack",
    )

    @Synchronized fun list(limit: Int): List<Item> = recent.toList().takeLast(limit).reversed()

    @Synchronized private fun add(i: Item, action: Notification.Action?) {
      recent.removeAll { it.key == i.key }
      recent.addLast(i)
      while (recent.size > 60) recent.removeFirst()
      if (action != null) replies[i.key] = action else replies.remove(i.key)
    }

    @Synchronized fun replyAction(key: String): Notification.Action? = replies[key]

    // ---- Bank alerts for money care (from bank apps, or bank SMS in the messages app)
    private val alerts = ArrayDeque<Pair<String, Long>>()
    private val banks = setOf(
      "com.gtbank.gtworldv1", "com.gtbank.gtworld", "com.accessbank.accessmore", "com.access.mobile", "com.zenithBank.eazymoney", "com.zenith.mobile",
      "com.firstbanknigeria.firstmobile", "com.fbn.firstmobile", "com.ubagroup.leo", "com.uba.mobile", "com.fidelity.mobile", "com.fcmb.mobile",
      "com.sterling.onebank", "com.wemabank.alat", "com.stanbic.ibtc", "com.unionbank.mobile", "com.polaris.vulte", "com.ecobank.xpress",
      "team.opay.pay", "com.opay.business", "com.kuda.android", "com.palmpay.mobile", "com.moniepoint.personal", "com.chippercash",
    )
    private val sms = setOf("com.google.android.apps.messaging", "com.samsung.android.messaging", "com.android.mms", "com.transsion.message")
    private val alertWords = Regex("(?i)(\\b(amt|amount|debit|credit|dr|cr|txn)\\b).*(ngn|₦|\\bn\\d|bal)|(ngn|₦)\\s?[0-9].*\\b(debit|credit|dr|cr|received|sent)\\b")

    fun isBankAlert(pkg: String, text: String) = (pkg in banks || pkg in sms) && alertWords.containsMatchIn(text)

    @Synchronized fun addAlert(text: String, time: Long) {
      if (alerts.any { it.first == text }) return
      alerts.addLast(text to time)
      while (alerts.size > 40) alerts.removeFirst()
    }

    @Synchronized fun takeAlerts(): List<Pair<String, Long>> = alerts.toList().also { alerts.clear() }
  }

  override fun onListenerConnected() {
    instance = this
  }

  override fun onListenerDisconnected() {
    instance = null
  }

  override fun onNotificationPosted(sbn: StatusBarNotification) {
    val n = sbn.notification ?: return
    val full = "${n.extras.getCharSequence(Notification.EXTRA_TITLE) ?: ""} ${n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: n.extras.getCharSequence(Notification.EXTRA_TEXT) ?: ""}".trim()
    if (isBankAlert(sbn.packageName, full)) {
      addAlert(full.take(600), sbn.postTime)
      KinBus.emit("bankAlert", full.take(600))
    }
    if (sbn.packageName !in watched) return
    if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    val extras = n.extras
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: return
    val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: ""
    val action = n.actions?.firstOrNull { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true }
    add(Item(sbn.key, appName(sbn.packageName), title, text.take(500), sbn.postTime, action != null), action)
    KinBus.emit("notification", "$title: ${text.take(120)}")
  }

  private fun appName(pkg: String) = try {
    packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
  } catch (_: Exception) {
    pkg
  }

  /** Reply through the notification's own reply box, like you would from the shade. */
  fun reply(key: String, message: String): Boolean {
    val action = replyAction(key) ?: return false
    val inputs = action.remoteInputs ?: return false
    val intent = Intent()
    val bundle = Bundle()
    for (ri in inputs) bundle.putCharSequence(ri.resultKey, message)
    RemoteInput.addResultsToIntent(inputs, intent, bundle)
    return try {
      action.actionIntent.send(this, 0, intent)
      true
    } catch (_: Exception) {
      false
    }
  }
}
