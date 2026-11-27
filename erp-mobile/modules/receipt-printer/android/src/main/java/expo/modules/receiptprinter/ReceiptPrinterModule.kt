package expo.modules.receiptprinter

import android.content.Context
import android.net.ConnectivityManager
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.ExecutorCompletionService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

// Network receipt printer (ESC/POS on a raw TCP port, usually 9100):
// send bytes, check one address, scan the Wi-Fi network for it, and remember
// the last address that worked.
class ReceiptPrinterModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  private fun prefs() = context.getSharedPreferences("receipt_printer", Context.MODE_PRIVATE)

  override fun definition() = ModuleDefinition {
    Name("ReceiptPrinter")

    AsyncFunction("send") { host: String, port: Int, base64: String, promise: Promise ->
      // Network work must not run on the main thread.
      Thread {
        try {
          val bytes = Base64.decode(base64, Base64.DEFAULT)
          Socket().use { socket ->
            socket.connect(InetSocketAddress(host, port), 5000)
            socket.soTimeout = 5000
            socket.getOutputStream().use { out ->
              out.write(bytes)
              out.flush()
            }
          }
          promise.resolve(null)
        } catch (e: Exception) {
          promise.reject(CodedException("ERR_PRINT", "Printer $host:$port: ${e.message ?: e.javaClass.simpleName}", e))
        }
      }.start()
    }

    // True when host:port answers like an ESC/POS receipt printer.
    AsyncFunction("probe") { host: String, port: Int, timeoutMs: Int, promise: Promise ->
      Thread { promise.resolve(probeHost(host, port, timeoutMs)) }.start()
    }

    // Scans the /24 network of the device's Wi-Fi address for a receipt printer on
    // `port`; resolves with the first address that answers, or null.
    AsyncFunction("scan") { port: Int, timeoutMs: Int, promise: Promise ->
      Thread {
        try {
          promise.resolve(scanNetwork(port, timeoutMs))
        } catch (e: Exception) {
          promise.reject(CodedException("ERR_SCAN", "Printer scan failed: ${e.message ?: e.javaClass.simpleName}", e))
        }
      }.start()
    }

    Function("getCached") {
      val host = prefs().getString("host", null)
      if (host == null) null else mapOf("host" to host, "port" to prefs().getInt("port", 9100))
    }

    Function("setCached") { host: String, port: Int ->
      prefs().edit().putString("host", host).putInt("port", port).apply()
    }
  }

  // Connects and asks for the real-time status (DLE EOT 1); a receipt printer answers
  // with one byte. Other devices on the port do not, so they are not mistaken for it.
  private fun probeHost(host: String, port: Int, timeoutMs: Int): Boolean =
    try {
      Socket().use { s ->
        s.connect(InetSocketAddress(host, port), timeoutMs)
        s.soTimeout = timeoutMs + 500
        s.getOutputStream().apply {
          write(byteArrayOf(0x10, 0x04, 0x01))
          flush()
        }
        s.getInputStream().read() >= 0
      }
    } catch (e: Exception) {
      false
    }

  private fun ownIPv4(): Inet4Address? {
    val cm = context.getSystemService(ConnectivityManager::class.java) ?: return null
    val lp = cm.getLinkProperties(cm.activeNetwork) ?: return null
    return lp.linkAddresses
      .map { it.address }
      .firstOrNull { it is Inet4Address && !it.isLoopbackAddress } as Inet4Address?
  }

  private fun scanNetwork(port: Int, timeoutMs: Int): String? {
    val own = ownIPv4() ?: throw IllegalStateException("Not connected to Wi-Fi")
    val b = own.address
    val prefix = "${b[0].toInt() and 255}.${b[1].toInt() and 255}.${b[2].toInt() and 255}."
    val self = b[3].toInt() and 255
    val pool = Executors.newFixedThreadPool(48)
    try {
      val done = ExecutorCompletionService<String?>(pool)
      var jobs = 0
      for (i in 1..254) {
        if (i == self) continue
        val host = prefix + i
        done.submit { if (probeHost(host, port, timeoutMs)) host else null }
        jobs++
      }
      // First address that answers wins.
      repeat(jobs) {
        val f = done.poll((timeoutMs + 2000).toLong(), TimeUnit.MILLISECONDS) ?: return null
        val host = f.get()
        if (host != null) return host
      }
      return null
    } finally {
      pool.shutdownNow()
    }
  }
}
