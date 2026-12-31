package com.bolaji.kin.overlay

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.ContactsContract
import android.telephony.SmsManager
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

/** The things Kin can do on the phone. JavaScript has already asked the user where the rules say so. */
internal class PhoneActions(private val context: Context) {
  data class Result(val ok: Boolean, val detail: String? = null)

  private fun has(p: String) = ContextCompat.checkSelfPermission(context, p) == PackageManager.PERMISSION_GRANTED
  private val full get() = KinBus.isFullBuild(context)
  private val a11y get() = KinAccessibilityService.instance

  fun run(action: String, args: Map<String, String>, done: (Result) -> Unit) {
    try {
      when (action) {
        "open_app" -> done(openApp(args["name"].orEmpty()))
        "find_contact" -> done(findContact(args["name"].orEmpty()))
        "call" -> done(call(args["number"].orEmpty()))
        "dial" -> done(dial(args["number"].orEmpty()))
        "sms" -> done(sms(args["number"].orEmpty(), args["text"].orEmpty()))
        "whatsapp" -> whatsapp(args["number"].orEmpty(), args["text"].orEmpty(), done)
        "read_screen" -> done(needA11y { Result(true, it.readScreen()) })
        "tap" -> done(needA11y { Result(it.tapText(args["text"].orEmpty())) })
        "type" -> done(needA11y { Result(it.typeText(args["text"].orEmpty())) })
        "global" -> done(needA11y { Result(it.global(args["action"].orEmpty())) })
        "notifications" -> done(notifications(args["limit"]?.toIntOrNull() ?: 15))
        "reply" -> done(reply(args["key"].orEmpty(), args["text"].orEmpty()))
        else -> done(Result(false, "unknown action"))
      }
    } catch (e: Exception) {
      done(Result(false, e.message))
    }
  }

  private fun needA11y(f: (KinAccessibilityService) -> Result): Result {
    if (!full) return Result(false, "only in the full version")
    val s = a11y ?: return Result(false, "phone helper is off; turn on Kin in Accessibility settings")
    return f(s)
  }

  private fun openApp(name: String): Result {
    val pm = context.packageManager
    val want = name.lowercase().trim()
    val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val match = pm.queryIntentActivities(intent, 0)
      .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
      .sortedBy { (_, label) -> if (label.lowercase() == want) 0 else 1 }
      .firstOrNull { (pkg, label) -> label.lowercase().contains(want) || pkg == want }
      ?: return Result(false, "no app called $name")
    val launch = pm.getLaunchIntentForPackage(match.first) ?: return Result(false, "can't open ${match.second}")
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(launch)
    return Result(true, "opened ${match.second}")
  }

  private fun findContact(name: String): Result {
    if (!has(Manifest.permission.READ_CONTACTS)) return Result(false, "contacts permission needed")
    val out = JSONArray()
    context.contentResolver.query(
      ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
      arrayOf(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER),
      "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} LIKE ?",
      arrayOf("%$name%"),
      null,
    )?.use { c ->
      while (c.moveToNext() && out.length() < 8) out.put(JSONObject().put("name", c.getString(0)).put("number", c.getString(1)))
    }
    return Result(true, out.toString())
  }

  private fun dial(number: String): Result {
    context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${Uri.encode(number)}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    return Result(true, "dialler opened")
  }

  private fun call(number: String): Result {
    if (!full || !has(Manifest.permission.CALL_PHONE)) return dial(number)
    context.startActivity(Intent(Intent.ACTION_CALL, Uri.parse("tel:${Uri.encode(number)}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    return Result(true, "calling")
  }

  private fun sms(number: String, text: String): Result {
    if (!full || !has(Manifest.permission.SEND_SMS)) {
      context.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:${Uri.encode(number)}")).putExtra("sms_body", text).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      return Result(true, "messages app opened, press send")
    }
    val sm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) context.getSystemService(SmsManager::class.java) else @Suppress("DEPRECATION") SmsManager.getDefault()
    if (sm == null) return Result(false, "this phone cannot send texts")
    sm.sendMultipartTextMessage(number, null, sm.divideMessage(text), null, null)
    return Result(true, "sent")
  }

  private fun whatsapp(number: String, text: String, done: (Result) -> Unit) {
    val digits = number.filter { it.isDigit() }
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://api.whatsapp.com/send?phone=$digits&text=${Uri.encode(text)}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val pkg = listOf("com.whatsapp", "com.whatsapp.w4b").firstOrNull { p ->
      try { context.packageManager.getPackageInfo(p, 0); true } catch (_: Exception) { false }
    } ?: return done(Result(false, "WhatsApp isn't installed"))
    intent.setPackage(pkg)
    context.startActivity(intent)
    val s = a11y
    if (!full || s == null) return done(Result(true, "WhatsApp opened with the message, press send"))
    // Wait for the chat to open, then press send.
    val h = Handler(Looper.getMainLooper())
    var tries = 0
    val attempt = object : Runnable {
      override fun run() {
        tries++
        if (s.currentPackage() == pkg && s.tapId("$pkg:id/send")) return done(Result(true, "sent on WhatsApp"))
        if (tries < 20) h.postDelayed(this, 300) else done(Result(true, "WhatsApp opened with the message, press send"))
      }
    }
    h.postDelayed(attempt, 800)
  }

  private fun notifications(limit: Int): Result {
    if (!full) return Result(false, "only in the full version")
    if (KinNotificationListener.instance == null) return Result(false, "notification access is off")
    val arr = JSONArray()
    for (i in KinNotificationListener.list(limit)) arr.put(JSONObject().put("key", i.key).put("app", i.app).put("from", i.title).put("text", i.text).put("time", i.time).put("canReply", i.canReply))
    return Result(true, arr.toString())
  }

  private fun reply(key: String, text: String): Result {
    val l = KinNotificationListener.instance ?: return Result(false, "notification access is off")
    return if (l.reply(key, text)) Result(true, "replied") else Result(false, "that message can't be replied to from here")
  }
}
