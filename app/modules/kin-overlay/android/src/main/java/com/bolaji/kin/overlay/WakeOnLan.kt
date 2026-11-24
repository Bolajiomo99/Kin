package com.bolaji.kin.overlay

import android.content.Context
import android.net.wifi.WifiManager
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress

/** Wakes a sleeping laptop on the same network: 6 bytes of 0xFF, then its MAC address 16 times. */
internal object WakeOnLan {
  fun packet(mac: String): ByteArray? {
    val bytes = mac.split(':', '-').mapNotNull { it.toIntOrNull(16)?.toByte() }
    if (bytes.size != 6) return null
    return ByteArray(6) { 0xFF.toByte() } + (0 until 16).flatMap { bytes }.toByteArray()
  }

  /** The phone's own Wi-Fi broadcast address, when the laptop didn't tell us one. */
  private fun wifiBroadcast(context: Context): String? = try {
    @Suppress("DEPRECATION")
    val dhcp = (context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager).dhcpInfo
    if (dhcp == null || dhcp.ipAddress == 0) null else {
      val b = (dhcp.ipAddress and dhcp.netmask) or dhcp.netmask.inv()
      (0..3).joinToString(".") { ((b shr (it * 8)) and 0xFF).toString() }
    }
  } catch (_: Exception) { null }

  fun send(context: Context, macs: List<String>, broadcast: String?): Map<String, Any?> {
    val targets = listOfNotNull(broadcast, wifiBroadcast(context), "255.255.255.255").distinct()
    var sent = 0
    try {
      DatagramSocket().use { socket ->
        socket.broadcast = true
        for (mac in macs) {
          val p = packet(mac) ?: continue
          for (t in targets) for (port in listOf(9, 7)) {
            try {
              socket.send(DatagramPacket(p, p.size, InetAddress.getByName(t), port))
              sent++
            } catch (_: Exception) {}
          }
        }
      }
    } catch (e: Exception) {
      return mapOf("ok" to false, "detail" to e.message)
    }
    return mapOf("ok" to (sent > 0), "detail" to if (sent > 0) null else "no network")
  }
}
