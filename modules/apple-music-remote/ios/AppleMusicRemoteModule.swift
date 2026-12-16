import ExpoModulesCore
import MediaPlayer
import UIKit

public final class AppleMusicRemoteModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AppleMusicRemote")

    AsyncFunction("requestAuthorization") { (promise: Promise) in
      MPMediaLibrary.requestAuthorization { status in
        promise.resolve(Self.authorizationLabel(status))
      }
    }

    AsyncFunction("getState") { (promise: Promise) in
      DispatchQueue.main.async {
        promise.resolve(Self.snapshot())
      }
    }

    AsyncFunction("play") { (promise: Promise) in
      DispatchQueue.main.async {
        MPMusicPlayerController.systemMusicPlayer.play()
        promise.resolve(nil)
      }
    }

    AsyncFunction("pause") { (promise: Promise) in
      DispatchQueue.main.async {
        MPMusicPlayerController.systemMusicPlayer.pause()
        promise.resolve(nil)
      }
    }

    AsyncFunction("skipToNext") { (promise: Promise) in
      DispatchQueue.main.async {
        MPMusicPlayerController.systemMusicPlayer.skipToNextItem()
        promise.resolve(nil)
      }
    }

    AsyncFunction("skipToPrevious") { (promise: Promise) in
      DispatchQueue.main.async {
        MPMusicPlayerController.systemMusicPlayer.skipToPreviousItem()
        promise.resolve(nil)
      }
    }

    AsyncFunction("seek") { (position: Double, promise: Promise) in
      DispatchQueue.main.async {
        MPMusicPlayerController.systemMusicPlayer.currentPlaybackTime = max(0, position)
        promise.resolve(nil)
      }
    }
  }

  private static func snapshot() -> [String: Any] {
    let authorization = MPMediaLibrary.authorizationStatus()
    let player = MPMusicPlayerController.systemMusicPlayer
    let item = player.nowPlayingItem
    var result: [String: Any] = [
      "available": true,
      "authorization": authorizationLabel(authorization),
      "playing": player.playbackState == .playing,
      "title": item?.title ?? "",
      "artist": item?.artist ?? "",
      "album": item?.albumTitle ?? "",
      "duration": item?.playbackDuration ?? 0,
      "position": max(0, player.currentPlaybackTime)
    ]

    if let artwork = item?.artwork?.image(at: CGSize(width: 256, height: 256)),
       let data = artwork.jpegData(compressionQuality: 0.82) {
      result["artworkDataUrl"] = "data:image/jpeg;base64,\(data.base64EncodedString())"
    }
    return result
  }

  private static func authorizationLabel(_ status: MPMediaLibraryAuthorizationStatus) -> String {
    switch status {
    case .notDetermined: return "notDetermined"
    case .denied: return "denied"
    case .restricted: return "restricted"
    case .authorized: return "authorized"
    @unknown default: return "unknown"
    }
  }
}
