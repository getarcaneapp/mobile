package expo.modules.arcaneappicon

import android.content.ComponentName
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import io.github.expo.modules.v2.Constant
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@ExpoModule("ArcaneAppIcon")
class ArcaneAppIconModule : Module() {
  @JS
  @Constant
  val alternateIconNames: List<String>
    get() = runCatching { aliases().mapNotNull { iconName(it) }.sorted() }.getOrDefault(emptyList())

  @JS
  suspend fun getSupportsAlternateIcons(): Boolean = withContext(Dispatchers.IO) {
    aliases().isNotEmpty()
  }

  @JS
  suspend fun getAlternateIconName(): String? = withContext(Dispatchers.IO) {
    aliases().firstOrNull { isEnabled(it) }?.let { iconName(it) }
  }

  @JS
  suspend fun setAlternateIconName(name: String?): Unit = withContext(Dispatchers.IO) {
    val all = aliases()
    val target = all.firstOrNull { iconName(it) == name }
      ?: throw IconNotFoundException(name ?: PRIMARY)
    setState(target, PackageManager.COMPONENT_ENABLED_STATE_ENABLED)
    for (alias in all) {
      if (alias.name != target.name) setState(alias, PackageManager.COMPONENT_ENABLED_STATE_DISABLED)
    }
  }

  private fun setState(alias: ActivityInfo, state: Int) =
    androidContext.packageManager.setComponentEnabledSetting(
      ComponentName(androidContext.packageName, alias.name),
      state,
      PackageManager.DONT_KILL_APP,
    )

  @Suppress("DEPRECATION")
  private fun aliases(): List<ActivityInfo> {
    val pm = androidContext.packageManager
    val flags = PackageManager.GET_ACTIVITIES or PackageManager.GET_META_DATA or PackageManager.MATCH_DISABLED_COMPONENTS
    val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      pm.getPackageInfo(androidContext.packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
    } else {
      pm.getPackageInfo(androidContext.packageName, flags)
    }
    return info.activities.orEmpty().filter { it.metaData?.getString(META_KEY) != null }
  }

  private fun iconName(alias: ActivityInfo): String? =
    alias.metaData?.getString(META_KEY)?.takeUnless { it == PRIMARY }

  private fun isEnabled(alias: ActivityInfo): Boolean =
    when (androidContext.packageManager.getComponentEnabledSetting(ComponentName(androidContext.packageName, alias.name))) {
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
      PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> alias.enabled
      else -> false
    }

  private class IconNotFoundException(name: String) :
    CodedException("ERR_SET_ALTERNATE_ICON", "The icon \"$name\" isn't in this build.", null)

  companion object {
    private const val META_KEY = "app.getarcane.appIcon"
    private const val PRIMARY = "AppIcon"
  }
}
