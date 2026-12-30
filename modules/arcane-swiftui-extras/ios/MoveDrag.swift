import ExpoModulesCore
import ExpoUI
import SwiftUI
import UIKit

private let moveDragTypeIdentifier = "app.getarcane.move-drag"

private struct MoveDragPayload {
  let scope: String
  let itemID: String

  init(scope: String, itemID: String) {
    self.scope = scope
    self.itemID = itemID
  }

  init?(_ session: UIDropSession) {
    guard let provider = session.localDragSession?.items.first?.itemProvider,
      provider.hasItemConformingToTypeIdentifier(moveDragTypeIdentifier),
      let parts = provider.suggestedName?.split(separator: "\n", maxSplits: 1), parts.count == 2
    else { return nil }
    self.init(scope: String(parts[0]), itemID: String(parts[1]))
  }

  var itemProvider: NSItemProvider {
    let provider = NSItemProvider()
    provider.suggestedName = "\(scope)\n\(itemID)"
    provider.registerDataRepresentation(
      forTypeIdentifier: moveDragTypeIdentifier, visibility: .ownProcess
    ) { completion in
      completion(Data(), nil)
      return nil
    }
    return provider
  }
}

@MainActor
private final class MoveDragCoordinator: NSObject, UIDropInteractionDelegate {
  static let shared = MoveDragCoordinator()

  private var scope: String?
  private var hoveredID: String?
  private let sessions = NSHashTable<MoveDragSessionUIView>.weakObjects()
  private let targets = NSHashTable<MoveDropTargetUIView>.weakObjects()

  func add(session: MoveDragSessionUIView) {
    sessions.add(session)
  }

  func add(target: MoveDropTargetUIView) {
    targets.add(target)
  }

  func cancel(scope: String) {
    if scope == self.scope { finish() }
  }

  private func send(_ event: [String: Any]) {
    sessions.allObjects.first { $0.scope == scope && $0.window != nil }?.onEvent(event)
  }

  private func targetID(for session: UIDropSession) -> String? {
    targets.allObjects.first { target in
      target.scope == scope && target.window != nil
        && target.bounds.insetBy(dx: -4, dy: -4).contains(session.location(in: target))
    }?.targetID
  }

  private func hover(_ targetID: String?) {
    guard scope != nil, hoveredID != targetID else { return }
    hoveredID = targetID
    var event: [String: Any] = ["phase": "moved"]
    if let targetID { event["targetID"] = targetID }
    send(event)
  }

  private func finish() {
    guard scope != nil else { return }
    send(["phase": "ended"])
    reset()
  }

  private func reset() {
    scope = nil
    hoveredID = nil
  }

  func dropInteraction(_: UIDropInteraction, canHandle session: UIDropSession) -> Bool {
    MoveDragPayload(session) != nil
  }

  func dropInteraction(_ interaction: UIDropInteraction, sessionDidEnter session: UIDropSession) {
    guard scope == nil, let payload = MoveDragPayload(session),
      let window = interaction.view?.window
    else { return }
    scope = payload.scope
    send([
      "phase": "began",
      "itemID": payload.itemID,
      "position": Double(session.location(in: window).y),
      "height": Double(window.bounds.height),
    ])
  }

  func dropInteraction(_: UIDropInteraction, sessionDidUpdate session: UIDropSession)
    -> UIDropProposal
  {
    let targetID = targetID(for: session)
    hover(targetID)
    return UIDropProposal(operation: targetID == nil ? .cancel : .move)
  }

  func dropInteraction(_: UIDropInteraction, sessionDidExit session: UIDropSession) {
    hover(targetID(for: session))
  }

  func dropInteraction(_: UIDropInteraction, performDrop session: UIDropSession) {
    guard scope != nil, let targetID = targetID(for: session) else { return }
    send(["phase": "dropped", "targetID": targetID])
    reset()
  }

  func dropInteraction(_: UIDropInteraction, sessionDidEnd _: UIDropSession) {
    finish()
  }
}

internal struct MoveDragSourceModifier: ViewModifier, Record {
  @Field var scope: String = ""
  @Field var itemID: String = ""
  @Field var title: String = ""

  func body(content: Content) -> some View {
    content
      .background(MoveDragRowView().allowsHitTesting(false))
      .onDrag {
        MoveDragPayload(scope: scope, itemID: itemID).itemProvider
      } preview: {
        Label(title, systemImage: "folder.fill")
          .font(.body.weight(.medium))
          .lineLimit(1)
          .padding(.horizontal, 16)
          .padding(.vertical, 12)
          .frame(maxWidth: 280)
          .background(.background, in: .rect(cornerRadius: 16, style: .continuous))
          .contentShape(.dragPreview, .rect(cornerRadius: 16, style: .continuous))
      }
  }
}

internal struct MoveDropTargetModifier: ViewModifier, Record {
  @Field var scope: String = ""
  @Field var targetID: String = ""

  func body(content: Content) -> some View {
    content.background(
      MoveDropTargetView(scope: scope, targetID: targetID).allowsHitTesting(false))
  }
}

internal struct MoveDragSessionModifier: EventDispatchingViewModifier, Record {
  var eventDispatcher: EventDispatcher?
  @Field var scope: String = ""

  func body(content: Content) -> some View {
    content.background(
      MoveDragSessionView(scope: scope) { event in
        eventDispatcher?(["moveDragSession": event])
      }
      .allowsHitTesting(false))
  }
}

private struct MoveDragRowView: UIViewRepresentable {
  func makeUIView(context _: Context) -> MoveDragRowUIView { MoveDragRowUIView() }

  func updateUIView(_: MoveDragRowUIView, context _: Context) {}
}

private struct MoveDropTargetView: UIViewRepresentable {
  let scope: String
  let targetID: String

  func makeUIView(context _: Context) -> MoveDropTargetUIView {
    let view = MoveDropTargetUIView()
    MoveDragCoordinator.shared.add(target: view)
    return view
  }

  func updateUIView(_ view: MoveDropTargetUIView, context _: Context) {
    view.scope = scope
    view.targetID = targetID
  }
}

private struct MoveDragSessionView: UIViewRepresentable {
  let scope: String
  let onEvent: ([String: Any]) -> Void

  func makeUIView(context _: Context) -> MoveDragSessionUIView {
    let view = MoveDragSessionUIView()
    MoveDragCoordinator.shared.add(session: view)
    return view
  }

  func updateUIView(_ view: MoveDragSessionUIView, context _: Context) {
    view.scope = scope
    view.onEvent = onEvent
  }
}

private final class MoveDropTargetUIView: UIView {
  var scope = ""
  var targetID = ""
}

private class MoveDropSurfaceUIView: UIView {
  private weak var surface: UIView?
  private var interaction: UIDropInteraction?

  func isSurfaceParent(_: UIView) -> Bool { false }

  override func willMove(toWindow newWindow: UIWindow?) {
    super.willMove(toWindow: newWindow)
    guard newWindow == nil, let interaction else { return }
    surface?.removeInteraction(interaction)
    self.interaction = nil
    surface = nil
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard window != nil, interaction == nil else { return }
    var candidate: UIView = self
    while let parent = candidate.superview, !isSurfaceParent(parent) { candidate = parent }
    guard candidate.superview != nil else { return }
    let interaction = UIDropInteraction(delegate: MoveDragCoordinator.shared)
    candidate.addInteraction(interaction)
    self.interaction = interaction
    surface = candidate
  }
}

private final class MoveDragRowUIView: MoveDropSurfaceUIView {
  override func isSurfaceParent(_ view: UIView) -> Bool { view is UICollectionView }
}

private final class MoveDragSessionUIView: MoveDropSurfaceUIView {
  var scope = ""
  var onEvent: ([String: Any]) -> Void = { _ in }

  override func isSurfaceParent(_ view: UIView) -> Bool { view is UIWindow }

  override func willMove(toWindow newWindow: UIWindow?) {
    if newWindow == nil { MoveDragCoordinator.shared.cancel(scope: scope) }
    super.willMove(toWindow: newWindow)
  }
}
