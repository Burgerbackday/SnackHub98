import Foundation
import WatchConnectivity

@MainActor
final class WatchBridge: NSObject, ObservableObject {
    static let shared = WatchBridge()
    @Published var status = "PHONE OFFLINE"
    @Published var lastReply = ""
    @Published var lastError = ""
    @Published var trackTitle = "NO TRACK"
    @Published var trackArtist = ""
    @Published var musicPlaying = false
    @Published var musicPosition = 0.0
    @Published var musicDuration = 0.0
    @Published var playlistCount = 0
    @Published var playlistIndex = 0

    private override init() {
        super.init()
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    func send(action: String, payload: [String: Any] = [:]) {
        guard WCSession.default.activationState == .activated else {
            status = "LINK STARTING"
            WCSession.default.activate()
            return
        }
        var message = payload
        message["action"] = action
        if WCSession.default.isReachable {
            WCSession.default.sendMessage(message) { [weak self] reply in
                Task { @MainActor in
                    self?.status = "PHONE ONLINE"
                    self?.lastError = ""
                    self?.lastReply = reply["text"] as? String ?? "OK"
                    if let title = reply["title"] as? String, !title.isEmpty { self?.trackTitle = title }
                    if let artist = reply["artist"] as? String { self?.trackArtist = artist }
                    if let playing = reply["playing"] as? Bool { self?.musicPlaying = playing }
                    if let position = reply["position"] as? Double { self?.musicPosition = position }
                    if let duration = reply["duration"] as? Double { self?.musicDuration = duration }
                    if let count = reply["playlistCount"] as? Int { self?.playlistCount = count }
                    if let index = reply["playlistIndex"] as? Int { self?.playlistIndex = index }
                }
            } errorHandler: { [weak self] error in
                Task { @MainActor in
                    self?.status = "PHONE OFFLINE"
                    self?.lastError = error.localizedDescription
                }
            }
        } else {
            WCSession.default.transferUserInfo(message)
            status = "REQUEST QUEUED"
        }
    }

    func refreshMusic() { send(action: "music.state") }

}

extension WatchBridge: WCSessionDelegate {
    nonisolated func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        let reachable = session.isReachable
        Task { @MainActor in
            status = activationState == .activated && reachable ? "PHONE ONLINE" : "PHONE OFFLINE"
        }
    }

    nonisolated func sessionReachabilityDidChange(_ session: WCSession) {
        let reachable = session.isReachable
        Task { @MainActor in status = reachable ? "PHONE ONLINE" : "PHONE OFFLINE" }
    }

    nonisolated func session(_ session: WCSession, didReceiveMessage message: [String : Any]) {
        let text = message["text"] as? String ?? ""
        let title = message["title"] as? String
        let artist = message["artist"] as? String
        let playing = message["playing"] as? Bool
        Task { @MainActor in
            lastReply = text
            if let title, !title.isEmpty { trackTitle = title }
            if let artist { trackArtist = artist }
            if let playing { musicPlaying = playing }
        }
    }

    nonisolated func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String : Any]) {
        let title = applicationContext["title"] as? String
        let artist = applicationContext["artist"] as? String
        let playing = applicationContext["playing"] as? Bool
        let position = applicationContext["position"] as? Double
        let duration = applicationContext["duration"] as? Double
        let count = applicationContext["playlistCount"] as? Int
        let index = applicationContext["playlistIndex"] as? Int
        let reachable = session.isReachable
        Task { @MainActor in
            if let title, !title.isEmpty { trackTitle = title }
            if let artist { trackArtist = artist }
            if let playing { musicPlaying = playing }
            if let position { musicPosition = position }
            if let duration { musicDuration = duration }
            if let count { playlistCount = count }
            if let index { playlistIndex = index }
            status = reachable ? "PHONE ONLINE" : "PHONE SYNCED"
        }
    }
}
