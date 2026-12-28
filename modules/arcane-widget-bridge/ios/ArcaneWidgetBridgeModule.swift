import ActivityKit
import CoreSpotlight
import ExpoModulesCore
import Foundation
import Synchronization
import WidgetKit

@Record
struct LiveActivityAttributesRecord {
    var title: String = ""
    var symbolName: String = ""
    var environmentName: String = ""

    var activityAttributes: DeployActivityAttributes {
        .init(
            title: String(title.prefix(120)),
            symbolName: symbolName,
            environmentName: String(environmentName.prefix(120))
        )
    }
}

@Record
struct LiveActivityStateRecord {
    var phase: String = ""
    var progress: Double?
    var state: String = "running"
    var detail: String?

    var contentState: DeployActivityAttributes.ContentState {
        .init(
            phase: String(phase.prefix(120)),
            progress: progress.map { min(max($0, 0), 1) },
            state: DeployActivityAttributes.RunState(rawValue: state) ?? .running,
            detail: detail.map { String($0.prefix(120)) }
        )
    }
}

@Record
struct SpotlightItemRecord {
    var id: String = ""
    var title: String = ""
    var subtitle: String = ""
    var kind: String = ""

    func searchableItem(domain: String) -> CSSearchableItem {
        let attributes = CSSearchableItemAttributeSet(contentType: .content)
        attributes.title = String(title.prefix(200))
        attributes.contentDescription = String(subtitle.prefix(200))
        attributes.keywords = [kind == "project" ? "project" : "container", "arcane"]
        return CSSearchableItem(uniqueIdentifier: id, domainIdentifier: domain, attributeSet: attributes)
    }
}

@Record
struct LinkEvent {
    var url: String
}

@ExpoModule("ArcaneWidgetBridge")
public final class ArcaneWidgetBridgeModule: Module {
    private typealias Deployment = Activity<DeployActivityAttributes>

    private static let appGroupIdentifier = "group.com.getarcaneapp.ios.mobile"
    private static let snapshotFileName = "widget-snapshot.json"
    private static let maximumSnapshotBytes = 512 * 1_024
    private static let staleInterval: TimeInterval = 60
    private static let sharedFileNames: Set<String> = ["shortcut-catalog.json"]
    private static let maximumSharedFileBytes = 1_024 * 1_024
    private static let spotlightDomain = "com.getarcaneapp.ios.mobile.items"

    private let fileQueue = DispatchQueue(label: "com.getarcaneapp.ios.mobile.shared-files", qos: .utility)
    private let linkObserver = Synchronization.Mutex<LinkObserver?>(nil)
    private let tokenObserver = Synchronization.Mutex<Task<Void, Never>?>(nil)

    @Event("onLink")
    var onLink: (LinkEvent) -> Void

    @Event("onActivityToken")
    var onActivityToken: ([String: String]) -> Void

    public override func didStartListening(event: String) {
        switch event {
        case "onLink": observeLinks()
        case "onActivityToken": observeTokens()
        default: break
        }
    }

    public override func didStopListening(event: String) {
        switch event {
        case "onLink": stopObservingLinks()
        case "onActivityToken": stopObservingTokens()
        default: break
        }
    }

    public override func willDestroy() {
        stopObservingLinks()
        stopObservingTokens()
    }

    @JS
    func writeSnapshot(json: String, reload: Bool) async throws {
        try await writeFile(json, to: Self.snapshotFileName, maximumBytes: Self.maximumSnapshotBytes)
        if reload { WidgetCenter.shared.reloadAllTimelines() }
    }

    @JS
    func writeSharedFile(name: String, json: String) async throws {
        guard Self.sharedFileNames.contains(name) else { throw UnknownSharedFileException(name) }
        try await writeFile(json, to: name, maximumBytes: Self.maximumSharedFileBytes)
    }

    @JS
    func takePendingLink() -> String? {
        ArcanePendingLink.take()
    }

    @JS(.concurrent)
    func indexSpotlight(items: [SpotlightItemRecord]) async throws {
        let index = CSSearchableIndex.default()
        try await index.deleteSearchableItems(withDomainIdentifiers: [Self.spotlightDomain])
        guard !items.isEmpty else { return }
        try await index.indexSearchableItems(
            items.prefix(2_000).map { $0.searchableItem(domain: Self.spotlightDomain) })
    }

    @JS(.concurrent)
    func clearSpotlight() async throws {
        try await CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [Self.spotlightDomain])
    }

    @JS
    func areActivitiesEnabled() -> Bool {
        ActivityAuthorizationInfo().areActivitiesEnabled
    }

    @JS(.concurrent)
    func startActivity(attributes: LiveActivityAttributesRecord, state: LiveActivityStateRecord) async throws -> String?
    {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return nil }
        return try Deployment.request(
            attributes: attributes.activityAttributes, content: Self.runningContent(state)
        ).id
    }

    @JS(.concurrent)
    func updateActivity(id: String, state: LiveActivityStateRecord) async {
        await Self.activity(id: id)?.update(Self.runningContent(state))
    }

    @JS(.concurrent)
    func endActivity(id: String, state: LiveActivityStateRecord?, lingerSeconds: Double) async {
        guard let activity = Self.activity(id: id) else { return }
        let content = state.map { ActivityContent(state: $0.contentState, staleDate: nil) }
        let policy: ActivityUIDismissalPolicy =
            lingerSeconds > 0 ? .after(Date().addingTimeInterval(lingerSeconds)) : .immediate
        await activity.end(content ?? activity.content, dismissalPolicy: policy)
    }

    @JS(.concurrent)
    func endLocalActivities() async {
        for activity in Deployment.activities where activity.attributes.channelId == nil {
            await activity.end(activity.content, dismissalPolicy: .immediate)
        }
    }

    @JS(.concurrent)
    func endUnpairedActivities(channelIds: [String]) async {
        for activity in Deployment.activities {
            guard let channelId = activity.attributes.channelId, !channelIds.contains(channelId) else { continue }
            await activity.end(activity.content, dismissalPolicy: .immediate)
        }
    }

    private func observeTokens() {
        let task = Task { [weak self] in
            await LiveActivityTokens.observe { [weak self] event in
                guard !Task.isCancelled else { return }
                self?.onActivityToken(event)
            }
        }
        tokenObserver.withLock { current in
            current?.cancel()
            current = task
        }
    }

    private func stopObservingTokens() {
        tokenObserver.withLock { current in
            current?.cancel()
            current = nil
        }
    }

    private func observeLinks() {
        let observer = LinkObserver { [weak self] in
            guard let self, let url = ArcanePendingLink.take() else { return }
            self.onLink(LinkEvent(url: url))
        }
        linkObserver.withLock { $0 = observer }
    }

    private func stopObservingLinks() {
        linkObserver.withLock { $0 = nil }
    }

    @JavaScriptActor
    private func writeFile(_ json: String, to name: String, maximumBytes: Int) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, any Error>) in
            fileQueue.async {
                continuation.resume(
                    with: Swift.Result { try Self.write(json, to: name, maximumBytes: maximumBytes) })
            }
        }
    }

    private static func runningContent(
        _ state: LiveActivityStateRecord
    ) -> ActivityContent<DeployActivityAttributes.ContentState> {
        .init(state: state.contentState, staleDate: Date().addingTimeInterval(staleInterval))
    }

    private static func write(_ json: String, to name: String, maximumBytes: Int) throws {
        guard
            let directory = FileManager.default.containerURL(
                forSecurityApplicationGroupIdentifier: appGroupIdentifier)
        else { throw AppGroupUnavailableException() }
        var url = directory.appendingPathComponent(name)
        let data = Data(json.utf8)
        guard data.count <= maximumBytes else {
            try? FileManager.default.removeItem(at: url)
            throw SharedFileTooLargeException(name)
        }
        try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? url.setResourceValues(values)
    }

    private static func activity(id: String) -> Deployment? {
        Deployment.activities.first { $0.id == id }
    }
}

private final class LinkObserver: @unchecked Sendable {
    private let token: any NSObjectProtocol

    init(_ onLink: @escaping @Sendable () -> Void) {
        token = NotificationCenter.default.addObserver(
            forName: ArcanePendingLink.notification, object: nil, queue: .main
        ) { _ in onLink() }
    }

    deinit { NotificationCenter.default.removeObserver(token) }
}

private final class AppGroupUnavailableException: Exception, @unchecked Sendable {
    override var code: String { "ERR_APP_GROUP_UNAVAILABLE" }
    override var reason: String { "The app group container isn't available in this build" }
}

private final class SharedFileTooLargeException: GenericException<String>, @unchecked Sendable {
    override var code: String { "ERR_SHARED_FILE_TOO_LARGE" }
    override var reason: String { "'\(param)' is over the size limit" }
}

private final class UnknownSharedFileException: GenericException<String>, @unchecked Sendable {
    override var code: String { "ERR_UNKNOWN_SHARED_FILE" }
    override var reason: String { "'\(param)' isn't a shared file" }
}
