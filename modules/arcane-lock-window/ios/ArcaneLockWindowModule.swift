import ExpoModulesCore
import SwiftUI
import UIKit

struct LockWindowOptions: Record {
    @Field var enabled: Bool = false
    @Field var locked: Bool = false
    @Field var canRetry: Bool = false
    @Field var buttonTitle: String = "Unlock"
    @Field var symbol: String = "lock.open.fill"
    @Field var tintHex: String?
    @Field var colorScheme: String?
}

@MainActor
final class LockWindowState: ObservableObject {
    @Published var showsButton = false
    @Published var buttonTitle = "Unlock"
    @Published var symbol = "lock.open.fill"
    @Published var tint: Color?
    var onUnlock: () -> Void = {}
}

struct LockWindowView: View {
    private static let logo = Path("""
        4 83 m 32 19 l 37 6 50 6 q 56 6 l 69 6 74 18 q 80 32 l 84 40 75 40 q 65 40 l 59 40 57 35 q 53 28 l 28 90 l 25 97 17 97 q 12 97 l -2 97 4 83 q h
        49 61 m 49 55 54 53 q 62 50 l 67 48 67 54 q 67 64 l 49 69 l h
        72 51 m 72 46 77 46 q 85 46 l 90 46 90 51 q 90 58 l 72 63 l h
        42 76 m 101 60 l 111 57 107 67 q 102 77 l 98 84 88 84 q 72 83 62 92 49 88 c 42 86 39 81 q 37 77 42 76 q h
        44 93 m 62 100 77 84 96 90 c 101 92 97 96 q 92 101 85 96 75 98 c 61 101 49 104 43 96 c 40 92 44 93 q h
        """)

    @ObservedObject var state: LockWindowState

    var body: some View {
        VStack(spacing: 16) {
            if let logo = Self.logo {
                logo.applying(CGAffineTransform(scaleX: 0.75, y: 0.75))
                    .fill(state.tint ?? .accentColor)
                    .frame(width: 84, height: 78)
                    .accessibilityHidden(true)
            }
            Text("Arcane Is Locked")
                .font(.title2.weight(.semibold))
            if state.showsButton {
                Button {
                    state.onUnlock()
                } label: {
                    Label(state.buttonTitle, systemImage: state.symbol)
                }
                .buttonStyle(.glassProminent)
                .controlSize(.large)
                .padding(.top, 8)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(uiColor: .systemBackground))
        .tint(state.tint)
    }
}

public class ArcaneLockWindowModule: Module, @unchecked Sendable {
    private let controller = LockWindowController()

    public func definition() -> ModuleDefinition {
        Name("ArcaneLockWindow")

        Events("onUnlockPress")

        OnCreate {
            DispatchQueue.main.async { self.start() }
        }

        OnDestroy {
            let controller = self.controller
            DispatchQueue.main.async { controller.stop() }
        }

        AsyncFunction("resume") { (locked: Bool) in
            MainActor.assumeIsolated { self.controller.resume(locked: locked) }
        }.runOnQueue(.main)

        AsyncFunction("update") { (options: LockWindowOptions) in
            MainActor.assumeIsolated { self.controller.update(options) }
        }.runOnQueue(.main)
    }

    @MainActor
    private func start() {
        controller.start { [weak self] in self?.sendEvent("onUnlockPress") }
    }
}

@MainActor
private final class LockWindowController {
    private lazy var state = LockWindowState()
    private var window: UIWindow?
    private var coveredWindows: [UIWindow] = []
    private var enabled = false
    private var locked = false
    private var isActive = true
    private var awaitingResume = false
    private var interfaceStyle: UIUserInterfaceStyle = .unspecified
    private var observers: [NSObjectProtocol] = []

    nonisolated init() {}

    func start(onUnlock: @escaping () -> Void) {
        state.onUnlock = onUnlock
        observeScenes()
    }

    func stop() {
        for observer in observers { NotificationCenter.default.removeObserver(observer) }
        observers = []
        hide()
    }

    func resume(locked: Bool) {
        awaitingResume = false
        self.locked = locked
        render()
    }

    func update(_ options: LockWindowOptions) {
        enabled = options.enabled
        locked = options.enabled && options.locked
        state.showsButton = locked && options.canRetry
        state.buttonTitle = options.buttonTitle
        state.symbol = options.symbol
        state.tint = options.tintHex.flatMap(Self.color(hex:))
        interfaceStyle =
            switch options.colorScheme {
            case "light": .light
            case "dark": .dark
            default: .unspecified
            }
        window?.overrideUserInterfaceStyle = interfaceStyle
        render()
    }

    private func observeScenes() {
        let center = NotificationCenter.default
        observers.append(
            center.addObserver(forName: UIScene.willDeactivateNotification, object: nil, queue: .main) {
                [weak self] _ in
                MainActor.assumeIsolated {
                    self?.isActive = false
                    self?.render()
                }
            })
        observers.append(
            center.addObserver(forName: UIScene.didEnterBackgroundNotification, object: nil, queue: .main) {
                [weak self] _ in
                MainActor.assumeIsolated {
                    self?.awaitingResume = true
                    self?.state.showsButton = false
                    self?.render()
                }
            })
        observers.append(
            center.addObserver(forName: UIScene.didActivateNotification, object: nil, queue: .main) {
                [weak self] _ in
                MainActor.assumeIsolated {
                    self?.isActive = true
                    self?.render()
                }
            })
    }

    private func render() {
        let covers = enabled && (locked || !isActive || awaitingResume)
        guard covers else {
            hide()
            return
        }
        show()
        if locked { dismissKeyboard() }
    }

    private func dismissKeyboard() {
        for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
            for window in scene.windows { window.endEditing(true) }
        }
    }

    private func show() {
        if let scene = window?.windowScene, scene.activationState != .unattached { return }
        hide()
        guard
            let scene = UIApplication.shared.connectedScenes
                .compactMap({ $0 as? UIWindowScene })
                .first(where: { $0.activationState != .unattached })
        else { return }
        let window = UIWindow(windowScene: scene)
        window.windowLevel = .alert + 1
        window.overrideUserInterfaceStyle = interfaceStyle
        let controller = UIHostingController(rootView: LockWindowView(state: state))
        controller.view.backgroundColor = .systemBackground
        window.rootViewController = controller
        coveredWindows = scene.windows.filter { $0 !== window && !$0.accessibilityElementsHidden }
        for covered in coveredWindows { covered.accessibilityElementsHidden = true }
        window.isHidden = false
        self.window = window
    }

    private func hide() {
        window?.isHidden = true
        window = nil
        for covered in coveredWindows { covered.accessibilityElementsHidden = false }
        coveredWindows = []
    }

    private static func color(hex: String) -> Color? {
        var value = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if value.hasPrefix("#") { value.removeFirst() }
        guard value.count == 6, let rgb = UInt64(value, radix: 16) else { return nil }
        return Color(
            red: Double((rgb >> 16) & 0xFF) / 255,
            green: Double((rgb >> 8) & 0xFF) / 255,
            blue: Double(rgb & 0xFF) / 255)
    }
}
