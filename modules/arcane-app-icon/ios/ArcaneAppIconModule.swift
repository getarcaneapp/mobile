import ExpoModulesCore
import UIKit

@ExpoModule("ArcaneAppIcon")
public final class ArcaneAppIconModule: Module {
  @JS(.cached)
  var alternateIconNames: [String] {
    guard
      let icons = Bundle.main.object(forInfoDictionaryKey: "CFBundleIcons") as? [String: Any],
      let alternates = icons["CFBundleAlternateIcons"] as? [String: Any]
    else { return [] }
    return alternates.keys.sorted()
  }

  @JS
  @MainActor
  func getSupportsAlternateIcons() async -> Bool {
    UIApplication.shared.supportsAlternateIcons
  }

  @JS
  @MainActor
  func getAlternateIconName() async -> String? {
    UIApplication.shared.alternateIconName
  }

  @JS
  @MainActor
  func setAlternateIconName(name: String?) async throws {
    do {
      try await UIApplication.shared.setAlternateIconName(name)
    } catch {
      throw SetAlternateIconException(error.localizedDescription)
    }
  }
}

private final class SetAlternateIconException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_SET_ALTERNATE_ICON" }
  override var reason: String { param }
}
