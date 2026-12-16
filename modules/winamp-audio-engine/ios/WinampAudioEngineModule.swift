import AVFoundation
import ExpoModulesCore
import Foundation

public final class WinampAudioEngineModule: Module {
  private let engine = AVAudioEngine()
  private let player = AVAudioPlayerNode()
  private let equalizer = AVAudioUnitEQ(numberOfBands: 10)
  private let analysisQueue = DispatchQueue(label: "com.backday.snackhub.winamp.analysis", qos: .userInteractive)
  private let frequencies: [Float] = [60, 170, 310, 600, 1_000, 3_000, 6_000, 12_000, 14_000, 16_000]
  private var file: AVAudioFile?
  private var fileURL: URL?
  private var startFrame: AVAudioFramePosition = 0
  private var pausedFrame: AVAudioFramePosition = 0
  private var scheduled = false
  private var playbackGeneration = 0
  private var ended = false
  private var lastAnalysisTime: TimeInterval = 0
  private var observing = false

  public required init(appContext: AppContext) {
    super.init(appContext: appContext)
    configureGraph()
  }

  public func definition() -> ModuleDefinition {
    Name("WinampAudioEngine")
    Events("onSpectrum", "onPlaybackEnded")

    AsyncFunction("load") { (uri: String) -> [String: Any] in
      try await self.onAudioQueue {
        try self.loadFile(uri)
        return self.snapshot()
      }
    }

    AsyncFunction("play") {
      try await self.onAudioQueue { try self.playAudio() }
    }

    AsyncFunction("pause") {
      await self.onAudioQueue { self.pauseAudio() }
    }

    AsyncFunction("stop") {
      await self.onAudioQueue { self.stopAudio() }
    }

    AsyncFunction("unload") {
      await self.onAudioQueue { self.unloadAudio() }
    }

    AsyncFunction("seek") { (seconds: Double) in
      try await self.onAudioQueue { try self.seekAudio(seconds) }
    }

    AsyncFunction("getState") { () -> [String: Any] in
      self.snapshot()
    }

    Function("setEqualizer") { (enabled: Bool, values: [Double]) in
      self.applyEqualizer(enabled: enabled, values: values)
    }

    Function("setVolume") { (volume: Double, muted: Bool) in
      self.player.volume = muted ? 0 : Float(max(0, min(1, volume)))
    }

    Function("setBalance") { (balance: Double) in
      self.player.pan = Float(max(-1, min(1, balance * 2 - 1)))
    }

    OnStartObserving { self.observing = true }
    OnStopObserving { self.observing = false }
    OnDestroy {
      self.unloadAudio()
      self.engine.mainMixerNode.removeTap(onBus: 0)
      self.engine.stop()
    }
  }

  private func configureGraph() {
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .default, policy: .longFormAudio, options: [.allowAirPlay, .allowBluetoothA2DP])
    try? session.setActive(true)

    engine.attach(player)
    engine.attach(equalizer)
    engine.connect(player, to: equalizer, format: nil)
    engine.connect(equalizer, to: engine.mainMixerNode, format: nil)

    for (index, frequency) in frequencies.enumerated() {
      let band = equalizer.bands[index]
      band.filterType = .parametric
      band.frequency = frequency
      band.bandwidth = index < 2 ? 1.0 : 0.72
      band.gain = 0
      band.bypass = false
    }
    equalizer.globalGain = 0
    equalizer.bypass = false

    installSpectrumTap()
    engine.prepare()
  }

  private func installSpectrumTap() {
    let mixer = engine.mainMixerNode
    mixer.removeTap(onBus: 0)
    let format = mixer.outputFormat(forBus: 0)
    mixer.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
      guard let self, self.observing, self.player.isPlaying else { return }
      let now = ProcessInfo.processInfo.systemUptime
      guard now - self.lastAnalysisTime >= 0.045 else { return }
      self.lastAnalysisTime = now
      guard let channel = buffer.floatChannelData?.pointee else { return }
      let count = min(Int(buffer.frameLength), 512)
      guard count > 32 else { return }
      let samples = Array(UnsafeBufferPointer(start: channel, count: count))
      let sampleRate = buffer.format.sampleRate
      self.analysisQueue.async { [weak self] in self?.analyze(samples: samples, sampleRate: sampleRate) }
    }
  }

  private func analyze(samples: [Float], sampleRate: Double) {
    let centers: [Double] = [45, 70, 110, 170, 260, 400, 620, 950, 1_450, 2_200, 3_300, 4_800, 6_500, 8_200, 10_000, 12_000, 14_000, 16_000, 18_000, 20_000]
    let count = Double(samples.count)
    var magnitudes = centers.map { frequency -> Double in
      guard frequency < sampleRate * 0.49 else { return 0 }
      var real = 0.0, imaginary = 0.0
      for (index, sample) in samples.enumerated() {
        let window = 0.5 - 0.5 * cos(2 * Double.pi * Double(index) / max(1, count - 1))
        let phase = 2 * Double.pi * frequency * Double(index) / sampleRate
        real += Double(sample) * window * cos(phase)
        imaginary -= Double(sample) * window * sin(phase)
      }
      return sqrt(real * real + imaginary * imaginary) / max(1, count * 0.5)
    }
    let peak = max(0.000_01, magnitudes.max() ?? 0)
    magnitudes = magnitudes.map { min(1, pow($0 / peak, 0.58)) }
    DispatchQueue.main.async { [weak self] in
      guard let self, self.observing else { return }
      self.sendEvent("onSpectrum", ["bands": magnitudes, "peak": peak])
    }
  }

  private func loadFile(_ value: String) throws {
    let url = try Self.fileURL(value)
    let nextFile = try AVAudioFile(forReading: url)
    playbackGeneration += 1
    player.stop()
    file = nextFile
    fileURL = url
    startFrame = 0
    pausedFrame = 0
    scheduled = false
    ended = false
    try ensureEngineRunning()
    schedule(from: 0)
  }

  private func playAudio() throws {
    guard file != nil else { throw WinampNoTrackException() }
    try ensureEngineRunning()
    if !scheduled { schedule(from: pausedFrame) }
    player.play()
    ended = false
  }

  private func pauseAudio() {
    guard file != nil else { return }
    pausedFrame = currentFrame()
    playbackGeneration += 1
    player.stop()
    scheduled = false
  }

  private func stopAudio() {
    playbackGeneration += 1
    player.stop()
    startFrame = 0
    pausedFrame = 0
    scheduled = false
    ended = false
    if file != nil { schedule(from: 0) }
  }

  private func unloadAudio() {
    playbackGeneration += 1
    player.stop()
    file = nil
    fileURL = nil
    startFrame = 0
    pausedFrame = 0
    scheduled = false
    ended = false
  }

  private func seekAudio(_ seconds: Double) throws {
    guard let file else { return }
    let wasPlaying = player.isPlaying
    playbackGeneration += 1
    player.stop()
    let desired = AVAudioFramePosition(max(0, min(Double(file.length), seconds * file.processingFormat.sampleRate)))
    pausedFrame = desired
    scheduled = false
    ended = false
    schedule(from: desired)
    if wasPlaying {
      try ensureEngineRunning()
      player.play()
    }
  }

  private func schedule(from frame: AVAudioFramePosition) {
    guard let file else { return }
    let safeFrame = max(0, min(frame, file.length))
    let remaining = AVAudioFrameCount(max(0, min(Int64(UInt32.max), file.length - safeFrame)))
    startFrame = safeFrame
    pausedFrame = safeFrame
    scheduled = remaining > 0
    playbackGeneration += 1
    let generation = playbackGeneration
    guard remaining > 0 else { return }
    player.scheduleSegment(file, startingFrame: safeFrame, frameCount: remaining, at: nil) { [weak self] in
      DispatchQueue.main.async {
        guard let self, generation == self.playbackGeneration else { return }
        self.pausedFrame = self.file?.length ?? 0
        self.scheduled = false
        self.ended = true
        self.sendEvent("onPlaybackEnded", ["ended": true])
      }
    }
  }

  private func currentFrame() -> AVAudioFramePosition {
    guard player.isPlaying, let nodeTime = player.lastRenderTime, let playTime = player.playerTime(forNodeTime: nodeTime) else { return pausedFrame }
    return min(file?.length ?? 0, max(0, startFrame + playTime.sampleTime))
  }

  private func snapshot() -> [String: Any] {
    guard let file else {
      return ["loaded": false, "playing": false, "ended": false, "duration": 0.0, "currentTime": 0.0, "sampleRate": 0.0, "channels": 0, "format": ""]
    }
    let rate = file.processingFormat.sampleRate
    let position = Double(currentFrame()) / max(1, rate)
    return [
      "loaded": true,
      "playing": player.isPlaying,
      "ended": ended,
      "duration": Double(file.length) / max(1, rate),
      "currentTime": position,
      "sampleRate": rate,
      "channels": Int(file.processingFormat.channelCount),
      "format": fileURL?.pathExtension.lowercased() ?? ""
    ]
  }

  private func applyEqualizer(enabled: Bool, values: [Double]) {
    equalizer.bypass = !enabled
    let normalized = Array(values.prefix(11)) + Array(repeating: 0.5, count: max(0, 11 - values.count))
    let requestedPreamp = max(-12, min(12, (0.5 - normalized[0]) * 24))
    let gains = (0..<10).map { max(-12, min(12, (0.5 - normalized[$0 + 1]) * 24)) }
    // Preserve headroom when several filters are boosted. This behaves like
    // Winamp's preamp while preventing a boosted FLAC from clipping the output.
    let headroom = max(0, gains.max() ?? 0) * 0.72
    equalizer.globalGain = Float(max(-24, requestedPreamp - headroom))
    for index in 0..<10 {
      equalizer.bands[index].gain = Float(gains[index])
    }
  }

  private func ensureEngineRunning() throws {
    let session = AVAudioSession.sharedInstance()
    try session.setActive(true)
    if !engine.isRunning { try engine.start() }
  }

  private func onAudioQueue<T>(_ operation: @escaping () throws -> T) async throws -> T {
    try await withCheckedThrowingContinuation { continuation in
      DispatchQueue.main.async {
        do { continuation.resume(returning: try operation()) }
        catch { continuation.resume(throwing: error) }
      }
    }
  }

  private func onAudioQueue<T>(_ operation: @escaping () -> T) async -> T {
    await withCheckedContinuation { continuation in
      DispatchQueue.main.async { continuation.resume(returning: operation()) }
    }
  }

  private static func fileURL(_ value: String) throws -> URL {
    if let url = URL(string: value), url.isFileURL { return url }
    if value.hasPrefix("/") { return URL(fileURLWithPath: value) }
    throw WinampPathException()
  }
}

private final class WinampPathException: Exception, @unchecked Sendable {
  override var reason: String { "Winamp received an invalid local audio path." }
}

private final class WinampNoTrackException: Exception, @unchecked Sendable {
  override var reason: String { "Winamp has no loaded track." }
}
