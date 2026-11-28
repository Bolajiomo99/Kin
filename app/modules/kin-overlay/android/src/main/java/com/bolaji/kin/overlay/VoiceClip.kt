package com.bolaji.kin.overlay

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.util.Base64
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Records a short clip as plain 16 kHz, 16-bit mono sound (what the voiceprint check needs),
 * and gives it back as base64. Nothing is saved on the phone.
 */
object VoiceClip {
  private const val RATE = 16_000

  @SuppressLint("MissingPermission")
  fun samples(seconds: Double): ShortArray {
    val secs = seconds.coerceIn(1.0, 15.0)
    val total = (RATE * secs).toInt()
    val minBuf = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    val rec = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(minBuf, 4096) * 2)
    if (rec.state != AudioRecord.STATE_INITIALIZED) {
      rec.release()
      throw IllegalStateException("microphone_busy")
    }
    val samples = ShortArray(total)
    var read = 0
    try {
      rec.startRecording()
      while (read < total) {
        val n = rec.read(samples, read, minOf(2048, total - read))
        if (n <= 0) break
        read += n
      }
    } finally {
      try { rec.stop() } catch (_: Exception) {}
      rec.release()
    }
    return if (read == total) samples else samples.copyOf(read)
  }

  fun record(seconds: Double): String {
    val samples = samples(seconds)
    val bytes = ByteBuffer.allocate(samples.size * 2).order(ByteOrder.LITTLE_ENDIAN)
    for (s in samples) bytes.putShort(s)
    return Base64.encodeToString(bytes.array(), Base64.NO_WRAP)
  }
}
