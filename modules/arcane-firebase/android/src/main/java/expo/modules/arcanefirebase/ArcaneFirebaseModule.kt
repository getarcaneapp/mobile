package expo.modules.arcanefirebase

import expo.modules.kotlin.exception.CodedException
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@ExpoModule("ArcaneFirebase")
class ArcaneFirebaseModule : Module() {
  @JS
  fun getOptions(): ArcaneFirebaseOptions? = ArcaneFirebase.read(androidContext)

  @JS
  fun isInitialized(): Boolean = ArcaneFirebase.isInitialized(androidContext)

  @JS
  suspend fun setOptions(
    projectId: String,
    applicationId: String,
    apiKey: String,
    senderId: String
  ): FirebaseApplyResult = withContext(Dispatchers.IO) {
    val options = ArcaneFirebaseOptions(projectId.trim(), applicationId.trim(), apiKey.trim(), senderId.trim())
    if (!options.isComplete()) throw CodedException("ERR_INCOMPLETE", "All four Firebase values are required", null)
    ArcaneFirebase.apply(androidContext, options)
  }

  @JS
  suspend fun clearOptions(): FirebaseApplyResult = withContext(Dispatchers.IO) {
    ArcaneFirebase.apply(androidContext, null)
  }

  @JS
  fun restart() = ArcaneFirebase.restart(androidContext)
}
