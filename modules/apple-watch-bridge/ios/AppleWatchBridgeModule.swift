import ExpoModulesCore
import WatchConnectivity

public final class AppleWatchBridgeModule: Module {
  private var hasListeners = false
  private var pendingMessages: [[String: Any]] = []

  public func definition() -> ModuleDefinition {
    Name("AppleWatchBridge")
    Events("onWatchAction", "onWatchStatus")

    OnCreate { [weak self] in
      WatchSessionManager.shared.onAction = { [weak self] message, queued in self?.emitAction(message, queued: queued) }
      WatchSessionManager.shared.onStatus = { [weak self] in self?.emitStatus() }
      self?.activate()
    }
    OnStartObserving {
      self.hasListeners = true
      self.flushPendingMessages()
      self.emitStatus()
    }
    OnStopObserving { self.hasListeners = false }

    AsyncFunction("activate") { [weak self] in
      self?.activate()
      return self?.statusSnapshot() ?? ["supported": false]
    }

    Function("getStatus") { [weak self] in
      self?.statusSnapshot() ?? ["supported": false]
    }

    Function("updateMusicState") { (state: [String: Any]) in
      WatchSessionManager.shared.updateMusicState(state)
    }
  }

  private func activate() {
    WatchSessionManager.shared.activate()
  }

  private func statusSnapshot() -> [String: Any] {
    guard WCSession.isSupported() else { return ["supported": false, "state": "unsupported"] }
    let session = WCSession.default
    return [
      "supported": true,
      "state": session.activationState == .activated ? "activated" : "inactive",
      "reachable": session.isReachable,
      "paired": session.isPaired,
      "watchAppInstalled": session.isWatchAppInstalled
    ]
  }

  private func emitStatus() {
    guard hasListeners else { return }
    sendEvent("onWatchStatus", statusSnapshot())
  }

  private func emitAction(_ message: [String: Any], queued: Bool) {
    var payload = message
    payload["queued"] = queued
    if hasListeners {
      sendEvent("onWatchAction", payload)
    } else {
      pendingMessages.append(payload)
    }
  }

  private func flushPendingMessages() {
    guard hasListeners else { return }
    let messages = pendingMessages
    pendingMessages.removeAll()
    messages.forEach { sendEvent("onWatchAction", $0) }
  }

}

private final class WatchSessionManager: NSObject, WCSessionDelegate {
  static let shared = WatchSessionManager()
  var onAction: (([String: Any], Bool) -> Void)?
  var onStatus: (() -> Void)?
  private var musicState: [String: Any] = [
    "title": "NO TRACK", "artist": "", "playing": false,
    "position": 0.0, "duration": 0.0, "playlistCount": 0, "playlistIndex": 0
  ]

  func activate() {
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  private func handle(_ message: [String: Any], queued: Bool) -> [String: Any] {
    let action = message["action"] as? String ?? ""
    switch action {
    case "ping":
      return ["ok": true, "text": "PHONE ONLINE", "action": action]
    case "music.state":
      return musicReply(action: action)
    case "music.play", "music.pause", "music.stop", "music.next", "music.previous":
      onAction?(message, queued)
      return musicReply(action: action)
    case "files.open", "gpt.prompt", "terminal.command", "council.start",
         "sync.now", "system.reboot", "system.memory", "task.refresh", "task.end":
      onAction?(message, queued)
      return ["ok": true, "text": queued ? "REQUEST QUEUED" : "OPENING ON IPHONE", "action": action]
    default:
      return ["ok": false, "text": "UNKNOWN ACTION", "action": action]
    }
  }

  private func musicReply(action: String) -> [String: Any] {
    var reply = musicState
    reply.merge([
      "ok": true,
      "text": (musicState["playing"] as? Bool) == true ? "PLAYING" : "PAUSED",
      "action": action
    ]) { _, new in new }
    return reply
  }

  func updateMusicState(_ state: [String: Any]) {
    musicState.merge(state) { _, new in new }
    let session = WCSession.default
    guard session.activationState == .activated else { return }
    try? session.updateApplicationContext(musicState)
  }

  public func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    DispatchQueue.main.async { [weak self] in self?.onStatus?() }
  }

  func sessionDidBecomeInactive(_ session: WCSession) { onStatus?() }
  func sessionDidDeactivate(_ session: WCSession) { session.activate(); onStatus?() }
  func sessionReachabilityDidChange(_ session: WCSession) { onStatus?() }

  public func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
    DispatchQueue.main.async { [weak self] in
      replyHandler(self?.handle(message, queued: false) ?? ["ok": false, "text": "BRIDGE UNAVAILABLE"])
    }
  }

  public func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    DispatchQueue.main.async { [weak self] in _ = self?.handle(message, queued: false) }
  }

  public func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    DispatchQueue.main.async { [weak self] in _ = self?.handle(userInfo, queued: true) }
  }
}
