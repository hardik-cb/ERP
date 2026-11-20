package expo.modules.bhavlive

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// JS bridge (modules/bhav-live/index.js): start / stop / isEnabled.
class BhavLiveModule : Module() {
  private val context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  override fun definition() = ModuleDefinition {
    Name("BhavLive")

    Function("start") {
      BhavService.start(context)
    }

    Function("stop") {
      BhavService.stop(context)
    }

    Function("isEnabled") {
      BhavState.isEnabled(context)
    }
  }
}
