package com.bolaji.kin.overlay

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.MediaPlayer
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.android.RecognitionListener
import org.vosk.android.SpeechService
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream

/**
 * Listens for "Hey Kin" fully offline with a small Vosk model, even with the screen off.
 * Audio never leaves the phone here; only after the wake word does the app start listening for real.
 */
class WakeWordService : Service(), RecognitionListener {
  companion object {
    const val NOTIFICATION_ID = 42
    @Volatile var running = false
    @Volatile var status = "off"
    const val EXTRA_SENSITIVITY = "sensitivity"
    const val EXTRA_CHIME = "chime"
    const val EXTRA_LOW_BATTERY = "pauseLowBattery"
    const val EXTRA_SCREEN_OFF = "screenOff"
    const val EXTRA_ONLY_MY_VOICE = "onlyMyVoice"
    const val ACTION_PAUSE = "com.bolaji.kin.WAKE_PAUSE"
    private const val MODEL_URL = "https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip"
    private const val MODEL_DIR = "vosk-model-small-en-us-0.15"
  }

  private val main = Handler(Looper.getMainLooper())
  private var model: Model? = null
  private var speech: SpeechService? = null
  private var sensitivity = "normal"
  private var chime = true
  private var pauseLowBattery = false
  private var lastWake = 0L
  private var screenOff = true
  /** Only wake for voices taught in "Your voice and Hey Kin" (checked on the phone). */
  private var onlyMyVoice = false
  private var speakerReady = false
  private var screenReceiver: android.content.BroadcastReceiver? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val n = KinNotifications.presence(this, KinNotifications.text(this, KinNotifications.LISTENING))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
    } else {
      startForeground(NOTIFICATION_ID, n)
    }
    if (intent?.action == ACTION_PAUSE) {
      pause(intent.getLongExtra("ms", 20_000))
      return START_STICKY
    }
    sensitivity = intent?.getStringExtra(EXTRA_SENSITIVITY) ?: sensitivity
    chime = intent?.getBooleanExtra(EXTRA_CHIME, true) ?: chime
    pauseLowBattery = intent?.getBooleanExtra(EXTRA_LOW_BATTERY, false) ?: pauseLowBattery
    screenOff = intent?.getBooleanExtra(EXTRA_SCREEN_OFF, true) ?: screenOff
    onlyMyVoice = intent?.getBooleanExtra(EXTRA_ONLY_MY_VOICE, false) ?: onlyMyVoice
    running = true
    watchScreen()
    if (model == null) loadModel()
    else if (onlyMyVoice && !speakerReady && SpeakerId.load(this).second.isNotEmpty()) {
      Thread {
        try {
          SpeakerId.speakerModel(this)
          speakerReady = true
        } catch (e: Exception) {
          KinBus.emit("wakeError", "speaker model: ${e.message}")
        }
        main.post { listen() }
      }.start()
    } else listen()
    return START_STICKY
  }

  private fun loadModel() {
    status = "loading"
    Thread {
      try {
        val dir = File(filesDir, MODEL_DIR)
        if (!File(dir, "am").exists()) download(dir.parentFile!!)
        val m = Model(dir.absolutePath)
        if (onlyMyVoice && SpeakerId.load(this).second.isNotEmpty()) {
          try {
            SpeakerId.speakerModel(this)
            speakerReady = true
          } catch (e: Exception) {
            KinBus.emit("wakeError", "speaker model: ${e.message}")
          }
        }
        main.post {
          model = m
          listen()
        }
      } catch (e: Exception) {
        status = "error"
        KinBus.emit("wakeError", e.message)
        main.post { stopSelf() }
      }
    }.start()
  }

  private fun download(into: File) {
    status = "downloading"
    val conn = URL(MODEL_URL).openConnection() as HttpURLConnection
    conn.connectTimeout = 15_000
    conn.readTimeout = 30_000
    conn.inputStream.use { input ->
      ZipInputStream(input.buffered()).use { zip ->
        var entry = zip.nextEntry
        val root = into.canonicalPath
        while (entry != null) {
          val out = File(into, entry.name)
          if (!out.canonicalPath.startsWith(root)) throw SecurityException("bad zip entry")
          if (entry.isDirectory) out.mkdirs() else {
            out.parentFile?.mkdirs()
            out.outputStream().use { zip.copyTo(it) }
          }
          entry = zip.nextEntry
        }
      }
    }
  }

  // With "works when locked" off, rest while the screen is off and start again when it comes on.
  private fun watchScreen() {
    if (screenReceiver != null) return
    screenReceiver = object : android.content.BroadcastReceiver() {
      override fun onReceive(c: Context?, i: Intent?) {
        when (i?.action) {
          Intent.ACTION_SCREEN_OFF -> if (!screenOff) {
            speech?.stop()
            speech?.shutdown()
            speech = null
            status = "paused"
          }
          Intent.ACTION_SCREEN_ON -> if (!screenOff && running && speech == null) listen()
        }
      }
    }
    val f = android.content.IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_OFF)
      addAction(Intent.ACTION_SCREEN_ON)
    }
    registerReceiver(screenReceiver, f)
  }

  private fun lowBattery(): Boolean {
    if (!pauseLowBattery) return false
    val bm = getSystemService(Context.BATTERY_SERVICE) as BatteryManager
    return bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) in 0..15 && !bm.isCharging
  }

  private fun listen() {
    val m = model ?: return
    speech?.stop()
    speech?.shutdown()
    if (lowBattery()) {
      status = "paused"
      main.postDelayed({ listen() }, 10 * 60_000L)
      return
    }
    try {
      val grammar = "[\"hey kin\", \"hey ken\", \"hey kim\", \"hi kin\", \"okay kin\", \"[unk]\"]"
      val rec = Recognizer(m, 16000.0f, grammar)
      if (checkVoice()) rec.setSpeakerModel(SpeakerId.speakerModel(this))
      speech = SpeechService(rec, 16000.0f).also { it.startListening(this) }
      status = "listening"
    } catch (e: Exception) {
      status = "error"
      KinBus.emit("wakeError", e.message)
    }
  }

  private fun pause(ms: Long) {
    speech?.stop()
    speech?.shutdown()
    speech = null
    status = "paused"
    main.removeCallbacksAndMessages(null)
    main.postDelayed({ if (running) listen() }, ms)
  }

  private fun heard(json: String?, final: Boolean) {
    val text = try {
      JSONObject(json ?: "{}").let { it.optString("text").ifEmpty { it.optString("partial") } }
    } catch (_: Exception) {
      ""
    }
    if (text.isBlank()) return
    val ok = when (sensitivity) {
      "calm" -> final && text.contains("hey kin")
      "eager" -> Regex("\\b(hey|hi|okay) (kin|ken|kim)\\b").containsMatchIn(text)
      else -> Regex("\\b(hey|hi|okay) (kin|ken)\\b").containsMatchIn(text)
    }
    if (!ok || System.currentTimeMillis() - lastWake < 4000) return
    if (checkVoice()) {
      // The voice fingerprint only comes with the final result.
      if (!final) return
      val vec = SpeakerId.vectorOf(json)
      lastWake = System.currentTimeMillis()
      val match = vec?.let { SpeakerId.who(this, it) }
      if (match == null) {
        KinBus.emit("wakeStranger", if (vec == null) "short" else "unknown")
        return
      }
      wake(match.name)
      return
    }
    lastWake = System.currentTimeMillis()
    wake(null)
  }

  private fun checkVoice() = onlyMyVoice && speakerReady && SpeakerId.load(this).second.isNotEmpty()

  private fun wake(who: String?) {
    // Free the microphone so the app can hear what comes next.
    pause(25_000)
    if (chime) {
      try {
        MediaPlayer.create(this, R.raw.kin_chime)?.apply {
          setOnCompletionListener { it.release() }
          start()
        }
      } catch (_: Exception) {}
    }
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    if (!pm.isInteractive) {
      @Suppress("DEPRECATION")
      val wl = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP, "kin:wake")
      wl.acquire(5_000)
    }
    SpeakerId.noteWake(this, who)
    KinBus.emit("wake", who)
    KinBus.wakeApp(this)
  }

  override fun onPartialResult(hypothesis: String?) = heard(hypothesis, false)
  override fun onResult(hypothesis: String?) = heard(hypothesis, true)
  override fun onFinalResult(hypothesis: String?) = heard(hypothesis, true)
  override fun onError(exception: Exception?) {
    KinBus.emit("wakeError", exception?.message)
    main.postDelayed({ if (running) listen() }, 3000)
  }
  override fun onTimeout() {
    if (running) listen()
  }

  override fun onDestroy() {
    running = false
    status = "off"
    screenReceiver?.let { try { unregisterReceiver(it) } catch (_: Exception) {} }
    screenReceiver = null
    main.removeCallbacksAndMessages(null)
    speech?.stop()
    speech?.shutdown()
    model?.close()
    super.onDestroy()
  }
}
