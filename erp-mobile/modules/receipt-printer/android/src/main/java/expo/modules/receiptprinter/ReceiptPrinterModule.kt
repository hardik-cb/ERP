package expo.modules.receiptprinter

import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.InetSocketAddress
import java.net.Socket

// Sends raw bytes (ESC/POS) to a network printer's raw port (usually 9100).
class ReceiptPrinterModule : Module() {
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
  }
}
