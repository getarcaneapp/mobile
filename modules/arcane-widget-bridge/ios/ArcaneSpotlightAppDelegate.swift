import CoreSpotlight
import ExpoModulesCore
import Synchronization

enum ArcanePendingLink {
    static let notification = Notification.Name("ArcanePendingLink")
    private static let pending = Synchronization.Mutex<String?>(nil)

    static func deliver(_ url: String) {
        pending.withLock { $0 = url }
        NotificationCenter.default.post(name: notification, object: nil)
    }

    static func take() -> String? {
        pending.withLock { url in
            defer { url = nil }
            return url
        }
    }
}

public class ArcaneSpotlightAppDelegate: ExpoAppDelegateSubscriber {
    public func application(
        _ application: UIApplication,
        continue userActivity: NSUserActivity,
        restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void
    ) -> Bool {
        guard userActivity.activityType == CSSearchableItemActionType,
            let identifier = userActivity.userInfo?[CSSearchableItemActivityIdentifier] as? String,
            identifier.hasPrefix("arcane-mobile://")
        else { return false }
        ArcanePendingLink.deliver(identifier)
        return true
    }
}
