package com.bolaji.kin.overlay

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import org.vosk.SpeakerModel
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream
import kotlin.math.sqrt

/**
 * "Hey Kin" answers only voices you taught it, fully on the phone. Vosk's small speaker model
 * turns a few seconds of talking into a voice fingerprint (a list of numbers); two clips of the
 * same person point the same way, so we compare them by angle (cosine). Nothing leaves the phone.
 */
object SpeakerId {
  private const val SPK_URL = "https://alphacephei.com/vosk/models/vosk-model-spk-0.4.zip"
  private const val SPK_DIR = "vosk-model-spk-0.4"
  const val ASR_DIR = "vosk-model-small-en-us-0.15"
  private const val ASR_URL = "https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip"
  private const val PREFS = "kin_voices"

  @Volatile private var spk: SpeakerModel? = null
  @Volatile private var asr: Model? = null

  data class Voice(val name: String, val role: String, val vec: FloatArray)
  data class Match(val name: String, val role: String, val score: Double)

  @Synchronized fun speakerModel(ctx: Context): SpeakerModel {
    spk?.let { return it }
    val dir = File(ctx.filesDir, SPK_DIR)
    if (!File(dir, "final.ext.raw").exists() && !File(dir, "mfcc.conf").exists()) unzip(SPK_URL, ctx.filesDir)
    return SpeakerModel(dir.absolutePath).also { spk = it }
  }

  @Synchronized fun asrModel(ctx: Context): Model {
    asr?.let { return it }
    val dir = File(ctx.filesDir, ASR_DIR)
    if (!File(dir, "am").exists()) unzip(ASR_URL, ctx.filesDir)
    return Model(dir.absolutePath).also { asr = it }
  }

  fun hasModels(ctx: Context) = spk != null || File(ctx.filesDir, SPK_DIR).exists()

  /** Records a few seconds and gives the voice fingerprint, or null if too little speech was heard. */
  fun sample(ctx: Context, seconds: Double): FloatArray? {
    val model = asrModel(ctx)
    val speaker = speakerModel(ctx)
    val pcm = VoiceClip.samples(seconds)
    Recognizer(model, 16000f, speaker).use { rec ->
      rec.acceptWaveForm(pcm, pcm.size)
      return vectorOf(rec.finalResult)
    }
  }

  /** The "spk" numbers from a Vosk result, when it heard enough speech (at least ~1 second). */
  fun vectorOf(json: String?): FloatArray? = try {
    val o = JSONObject(json ?: "{}")
    val arr = o.optJSONArray("spk")
    val frames = o.optInt("spk_frames", 0)
    if (arr == null || frames < 80) null else FloatArray(arr.length()) { arr.getDouble(it).toFloat() }
  } catch (_: Exception) {
    null
  }

  fun cosine(a: FloatArray, b: FloatArray): Double {
    if (a.size != b.size || a.isEmpty()) return -1.0
    var dot = 0.0
    var na = 0.0
    var nb = 0.0
    for (i in a.indices) {
      dot += a[i] * b[i]
      na += a[i] * a[i]
      nb += b[i] * b[i]
    }
    return if (na == 0.0 || nb == 0.0) -1.0 else dot / (sqrt(na) * sqrt(nb))
  }

  // ---- The voices Kin knows (saved on the phone only)

  fun save(ctx: Context, json: String) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("voices", json).apply()

  /** Who said "Hey Kin" last, so the app knows whose turn it is (family voices can't touch money). */
  fun noteWake(ctx: Context, who: String?) =
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("last_who", who ?: "").putLong("last_at", System.currentTimeMillis()).apply()

  fun lastWake(ctx: Context): Map<String, Any?> {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    return mapOf("who" to p.getString("last_who", "")?.ifEmpty { null }, "at" to p.getLong("last_at", 0L).toDouble())
  }

  fun clear(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()

  /** { threshold, voices: [{ name, role, vec: [...] }] } */
  fun load(ctx: Context): Pair<Double, List<Voice>> {
    val raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("voices", null) ?: return 0.0 to emptyList()
    return try {
      val o = JSONObject(raw)
      val list = o.optJSONArray("voices") ?: JSONArray()
      val voices = (0 until list.length()).mapNotNull { i ->
        val v = list.getJSONObject(i)
        val vec = v.optJSONArray("vec") ?: return@mapNotNull null
        Voice(v.optString("name", "someone"), v.optString("role", "family"), FloatArray(vec.length()) { vec.getDouble(it).toFloat() })
      }
      o.optDouble("threshold", 0.5) to voices
    } catch (_: Exception) {
      0.0 to emptyList()
    }
  }

  /** The best known voice for a fingerprint, if it's close enough. */
  fun who(ctx: Context, vec: FloatArray): Match? {
    val (threshold, voices) = load(ctx)
    val best = voices.map { Match(it.name, it.role, cosine(vec, it.vec)) }.maxByOrNull { it.score } ?: return null
    return if (best.score >= threshold) best else null
  }

  private fun unzip(url: String, into: File) {
    val conn = URL(url).openConnection() as HttpURLConnection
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
}
