import AppIntents
import SwiftUI
import WidgetKit

struct EnvironmentsEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot?
    var selectedIDs: [String] = []
}

struct EnvironmentsProvider: TimelineProvider {
    func placeholder(in _: Context) -> EnvironmentsEntry {
        EnvironmentsEntry(date: Date(), snapshot: StatusEntry.placeholderEntry().snapshot)
    }

    func getSnapshot(in context: Context, completion: @escaping (EnvironmentsEntry) -> Void) {
        if context.isPreview {
            completion(placeholder(in: context))
        } else {
            completion(EnvironmentsEntry(date: Date(), snapshot: WidgetSnapshotStore.load()))
        }
    }

    func getTimeline(in _: Context, completion: @escaping (Timeline<EnvironmentsEntry>) -> Void) {
        let entry = EnvironmentsEntry(date: Date(), snapshot: WidgetSnapshotStore.load())
        completion(Timeline(entries: [entry], policy: .next(for: entry.snapshot)))
    }
}

struct EnvironmentsWidgetConfigurationIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Agents"
    static let description = IntentDescription("Pick up to 4 agents to show; leave empty for the first 4.")

    @Parameter(title: "Agents", size: 4)
    var environments: [EnvironmentEntity]?
}

struct ConfiguredEnvironmentsProvider: AppIntentTimelineProvider {
    func placeholder(in _: Context) -> EnvironmentsEntry {
        EnvironmentsEntry(date: Date(), snapshot: StatusEntry.placeholderEntry().snapshot)
    }

    func snapshot(for configuration: EnvironmentsWidgetConfigurationIntent, in context: Context) async
        -> EnvironmentsEntry
    {
        if context.isPreview { return placeholder(in: context) }
        return entry(for: configuration)
    }

    func timeline(for configuration: EnvironmentsWidgetConfigurationIntent, in _: Context) async -> Timeline<
        EnvironmentsEntry
    > {
        let entry = entry(for: configuration)
        return Timeline(entries: [entry], policy: .next(for: entry.snapshot))
    }

    private func entry(for configuration: EnvironmentsWidgetConfigurationIntent) -> EnvironmentsEntry {
        EnvironmentsEntry(
            date: Date(),
            snapshot: WidgetSnapshotStore.load(),
            selectedIDs: (configuration.environments ?? []).map(\.id)
        )
    }
}

struct EnvironmentsWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(
            kind: "com.getarcaneapp.ios.mobile.environments",
            intent: EnvironmentsWidgetConfigurationIntent.self,
            provider: ConfiguredEnvironmentsProvider()
        ) { entry in
            EnvironmentsWidgetView(entry: entry)
        }
        .configurationDisplayName("Agents")
        .description("Container counts across your agents.")
        .supportedFamilies([.systemMedium])
    }
}

struct EnvironmentsWidgetView: View {
    let entry: EnvironmentsEntry

    private var accent: Color { WidgetTheme.accent(from: entry.snapshot) }

    private var environments: [WidgetSnapshot.EnvSummary] {
        let all = entry.snapshot?.environments ?? []
        guard !entry.selectedIDs.isEmpty else { return Array(all.prefix(4)) }
        return Array(entry.selectedIDs.compactMap { id in all.first(where: { $0.id == id }) }.prefix(4))
    }

    var body: some View {
        Group {
            if entry.snapshot?.serverConfigured == true {
                if environments.isEmpty {
                    Text("No agents")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                } else {
                    VStack(spacing: 0) {
                        ForEach(environments) { env in
                            Link(destination: deepLink(for: env)) {
                                row(env)
                            }
                            .frame(maxHeight: .infinity)
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            } else {
                WidgetUnconfiguredView(hasSnapshot: entry.snapshot != nil)
            }
        }
        .widgetContainerBackground()
    }

    private func deepLink(for env: WidgetSnapshot.EnvSummary) -> URL {
        WidgetLink.open(tab: "containers", environmentID: env.id, environmentName: env.name)
    }

    private func row(_ env: WidgetSnapshot.EnvSummary) -> some View {
        HStack(spacing: 10) {
            StatusDot(online: env.online)
                .accessibilityHidden(true)
            Text(env.name)
                .font(.footnote.weight(.medium))
                .lineLimit(1)
            Spacer(minLength: 8)
            if env.updatesAvailable > 0 {
                WidgetCountChip(
                    count: env.updatesAvailable,
                    systemImage: "arrow.triangle.2.circlepath",
                    label: "\(env.updatesAvailable) update\(env.updatesAvailable == 1 ? "" : "s")",
                    tint: .secondary
                )
            }
            Text(env.online ? "\(env.running)/\(env.total)" : "offline")
                .font(.system(.footnote, design: .rounded).weight(.bold))
                .monospacedDigit()
                .foregroundStyle(env.online ? AnyShapeStyle(accent) : AnyShapeStyle(.secondary))
                .widgetAccentable()
                .accessibilityLabel(env.online ? "\(env.running) of \(env.total) running" : "Offline")
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
