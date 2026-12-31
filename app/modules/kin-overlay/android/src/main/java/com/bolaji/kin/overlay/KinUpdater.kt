package com.bolaji.kin.overlay

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Downloads a newer Kin and hands it to Android to install over this one. Website builds only:
 * the Play Store build has no install permission and must update through Google Play.
 * Android itself refuses any file that isn't signed with Kin's own key.
 */
internal object KinUpdater {
  private const val PREFS = "kin_update"
  private const val STARTED = "started"

  @Volatile var progress = 0.0
    private set
  @Volatile private var busy = false

  fun canInstall(context: Context): Boolean =
    try {
      KinBus.isFullBuild(context) && context.packageManager.canRequestPackageInstalls()
    } catch (_: SecurityException) {
      false
    }

  fun openSettings(context: Context) {
    context.startActivity(
      Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
  }

  /** Call off the main thread. [done] gets null when Android took the update, else why it stopped. */
  fun update(context: Context, url: String, sha256: String, size: Long, done: (String?) -> Unit) {
    if (!canInstall(context)) return done("not_allowed")
    synchronized(this) {
      if (busy) return done("busy")
      busy = true
    }
    progress = 0.0
    val finish = { why: String? ->
      busy = false
      done(why)
    }
    try {
      val apk = download(context, url, sha256, size)
      if (hash(apk) != sha256.lowercase()) {
        apk.delete()
        return finish("bad_file")
      }
      progress = 1.0
      install(context, apk, finish)
    } catch (e: Exception) {
      finish(e.message ?: "failed")
    }
  }

  private fun folder(context: Context) = File(context.cacheDir, "kin-update")

  /** Carries on from where a dropped connection stopped, so a weak network never starts from zero. */
  private fun download(context: Context, url: String, sha256: String, size: Long): File {
    require(url.startsWith("https://")) { "bad_url" }
    val dir = folder(context).apply { mkdirs() }
    val file = File(dir, "${sha256.take(16)}.apk")
    dir.listFiles()?.filter { it != file }?.forEach { it.delete() }
    var tries = 0
    while (file.length() < size) {
      val before = file.length()
      try {
        fetch(url, file, before, size)
      } catch (e: java.io.IOException) {
        // Only give up after several goes in a row that brought nothing new.
        if (file.length() > before) tries = 0
        if (++tries >= 5) throw e
        Thread.sleep(2000L * tries)
      }
    }
    return file
  }

  private fun fetch(url: String, file: File, from: Long, size: Long) {
    val http = URL(url).openConnection() as HttpURLConnection
    try {
      http.connectTimeout = 20_000
      http.readTimeout = 30_000
      if (from > 0) http.setRequestProperty("Range", "bytes=$from-")
      val code = http.responseCode
      if (code != 200 && code != 206) throw java.io.IOException("http_$code")
      http.inputStream.use { input ->
        FileOutputStream(file, code == 206).use { out ->
          val buffer = ByteArray(64 * 1024)
          var total = if (code == 206) from else 0L
          while (true) {
            val n = input.read(buffer)
            if (n < 0) break
            total += n
            if (total > size) throw IllegalStateException("bad_file")
            out.write(buffer, 0, n)
            progress = total.toDouble() / size
          }
          if (total < size) throw java.io.IOException("cut_off")
        }
      }
    } finally {
      http.disconnect()
    }
  }

  private fun hash(file: File): String {
    val sha = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(64 * 1024)
      while (true) {
        val n = input.read(buffer)
        if (n < 0) break
        sha.update(buffer, 0, n)
      }
    }
    return sha.digest().joinToString("") { "%02x".format(it) }
  }

  private fun install(context: Context, apk: File, done: (String?) -> Unit) {
    val app = context.applicationContext
    val installer = app.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
      setAppPackageName(app.packageName)
      setSize(apk.length())
      // Android 12 and newer let an app update itself without a second question.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val id = installer.createSession(params)
    val action = "${app.packageName}.UPDATE_STATUS"
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(c: Context, intent: Intent) {
        if (intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, id) != id) return
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
          @Suppress("DEPRECATION")
          val ask = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
          app.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          return
        }
        app.unregisterReceiver(this)
        if (status != PackageInstaller.STATUS_SUCCESS) prefs(app).edit().remove(STARTED).apply()
        done(
          when (status) {
            PackageInstaller.STATUS_SUCCESS -> null
            PackageInstaller.STATUS_FAILURE_ABORTED -> "cancelled"
            PackageInstaller.STATUS_FAILURE_STORAGE -> "no_space"
            else -> intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "failed"
          },
        )
      }
    }
    ContextCompat.registerReceiver(app, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
    try {
      installer.openSession(id).use { session ->
        session.openWrite("kin.apk", 0, apk.length()).use { out ->
          apk.inputStream().use { it.copyTo(out, 64 * 1024) }
          session.fsync(out)
        }
        // commit() rather than apply(): Android may close Kin the moment the install starts.
        prefs(app).edit().putBoolean(STARTED, true).commit()
        val mutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
        val status = PendingIntent.getBroadcast(app, id, Intent(action).setPackage(app.packageName), PendingIntent.FLAG_UPDATE_CURRENT or mutable)
        session.commit(status.intentSender)
      }
    } catch (e: Exception) {
      prefs(app).edit().remove(STARTED).apply()
      app.unregisterReceiver(receiver)
      runCatching { installer.abandonSession(id) }
      throw e
    }
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** Runs in the new version: tidies up and says it's done, since Android closed Kin to swap it. */
  fun afterUpdate(context: Context) {
    folder(context).deleteRecursively()
    if (!prefs(context).getBoolean(STARTED, false)) return
    prefs(context).edit().remove(STARTED).apply()
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.createNotificationChannel(NotificationChannel("kin_updates", "Kin", NotificationManager.IMPORTANCE_DEFAULT))
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    val open = PendingIntent.getActivity(context, 9, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val n = NotificationCompat.Builder(context, "kin_updates")
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle("Kin")
      .setContentText(KinNotifications.text(context, KinNotifications.UPDATED))
      .setAutoCancel(true)
      .setContentIntent(open)
      .build()
    try {
      nm.notify(44, n)
    } catch (_: SecurityException) {}
  }
}

/** Android tells the new version that it has just replaced the old one. */
class KinUpdatedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) KinUpdater.afterUpdate(context)
  }
}
