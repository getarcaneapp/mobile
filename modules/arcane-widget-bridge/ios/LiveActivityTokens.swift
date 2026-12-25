@preconcurrency import ActivityKit
import Foundation

enum LiveActivityTokens {
    private typealias Deployment = Activity<DeployActivityAttributes>
    typealias Send = @Sendable ([String: String]) -> Void

    static func observe(_ send: @escaping Send) async {
        await withDiscardingTaskGroup { group in
            group.addTask {
                let updates = Deployment.pushToStartTokenUpdates
                if let token = Deployment.pushToStartToken {
                    send(["kind": "start", "pushToken": hex(token)])
                }
                for await token in updates {
                    guard !Task.isCancelled else { return }
                    send(["kind": "start", "pushToken": hex(token)])
                }
            }
            let updates = Deployment.activityUpdates
            let existing = Deployment.activities
            for activity in existing {
                group.addTask { await observe(activity, send: send) }
            }
            for await activity in updates {
                guard !Task.isCancelled else { break }
                if existing.contains(where: { $0.id == activity.id }) { continue }
                group.addTask { await observe(activity, send: send) }
            }
            group.cancelAll()
        }
    }

    private static func observe(_ activity: Deployment, send: @escaping Send) async {
        guard let channelId = activity.attributes.channelId, let activityId = activity.attributes.activityId else { return }
        let target = ["kind": "activity", "channelId": channelId, "activityId": activityId]
        await withTaskGroup(of: Void.self) { group in
            let states = activity.activityStateUpdates
            guard activity.activityState != .ended, activity.activityState != .dismissed else { return }
            group.addTask {
                let updates = activity.pushTokenUpdates
                if let token = activity.pushToken {
                    send(target.merging(["pushToken": hex(token)]) { _, new in new })
                }
                for await token in updates {
                    guard !Task.isCancelled else { return }
                    send(target.merging(["pushToken": hex(token)]) { _, new in new })
                }
            }
            for await state in states {
                if state == .ended || state == .dismissed { break }
            }
            group.cancelAll()
        }
        if !Task.isCancelled { send(target) }
    }

    private static func hex(_ token: Data) -> String {
        token.map { String(format: "%02x", $0) }.joined()
    }
}
