import AVFoundation
import CoreImage
import ExpoModulesCore
import UIKit

public final class RetroCameraProcessorModule: Module {
  private static let context = CIContext(options: [.cacheIntermediates: true])

  public func definition() -> ModuleDefinition {
    Name("RetroCameraProcessor")

    AsyncFunction("setFrameRate") { (facing: String, fps: Int) -> Bool in
      let position: AVCaptureDevice.Position = facing == "front" ? .front : .back
      let discovery = AVCaptureDevice.DiscoverySession(
        deviceTypes: [.builtInWideAngleCamera],
        mediaType: .video,
        position: position
      )
      guard let device = discovery.devices.first else { return false }
      let requested = Double(max(1, fps))
      guard device.activeFormat.videoSupportedFrameRateRanges.contains(where: {
        requested >= $0.minFrameRate && requested <= $0.maxFrameRate
      }) else { return false }
      try device.lockForConfiguration()
      let duration = CMTime(value: 1, timescale: CMTimeScale(max(1, fps)))
      device.activeVideoMinFrameDuration = duration
      device.activeVideoMaxFrameDuration = duration
      device.unlockForConfiguration()
      return true
    }

    AsyncFunction("processPhoto") { (inputUri: String, outputUri: String, effect: String) -> String in
      let input = try Self.fileURL(inputUri)
      let output = try Self.fileURL(outputUri)
      guard let image = UIImage(contentsOfFile: input.path),
            let source = CIImage(image: image, options: [.applyOrientationProperty: true]) else {
        throw RetroCameraInputException()
      }

      let filtered: CIImage
      switch effect {
      case "vintage":
        filtered = Self.vintage(source).cropped(to: source.extent)
      case "vhs":
        filtered = try VHSEffectProcessor().process(source, time: 0).cropped(to: source.extent)
      default:
        throw RetroCameraEffectException(effect)
      }
      guard let cgImage = Self.context.createCGImage(filtered, from: filtered.extent),
            let data = UIImage(cgImage: cgImage).jpegData(compressionQuality: effect == "vhs" ? 0.86 : 0.78) else {
        throw RetroCameraRenderException()
      }
      try data.write(to: output, options: .atomic)
      return output.absoluteString
    }

    AsyncFunction("processVideo") { (inputUri: String, outputUri: String, effect: String, promise: Promise) in
      do {
        let input = try Self.fileURL(inputUri)
        let output = try Self.fileURL(outputUri)
        try? FileManager.default.removeItem(at: output)
        let asset = AVURLAsset(url: input)
        let vhsProcessor: VHSEffectProcessor?
        switch effect {
        case "vintage": vhsProcessor = nil
        case "vhs": vhsProcessor = try VHSEffectProcessor()
        default: throw RetroCameraEffectException(effect)
        }
        let filteredComposition = AVVideoComposition(asset: asset) { request in
          let source = request.sourceImage.clampedToExtent()
          do {
            let filtered: CIImage
            if let vhsProcessor {
              filtered = try vhsProcessor.process(source, time: CMTimeGetSeconds(request.compositionTime))
            } else {
              filtered = Self.vintage(source)
            }
            request.finish(with: filtered.cropped(to: request.sourceImage.extent), context: Self.context)
          } catch {
            request.finish(with: error)
          }
        }
        guard let composition = filteredComposition.mutableCopy() as? AVMutableVideoComposition else {
          throw RetroCameraExportException("Unable to configure the vintage frame rate.")
        }
        // A period consumer camera cadence without making motion unusably choppy.
        composition.frameDuration = CMTime(value: 1, timescale: effect == "vintage" ? 15 : 30)

        guard let export = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetMediumQuality) else {
          throw RetroCameraExportException("Unable to create the video exporter.")
        }
        export.outputURL = output
        export.outputFileType = .mov
        export.shouldOptimizeForNetworkUse = false
        export.videoComposition = composition
        export.exportAsynchronously {
          switch export.status {
          case .completed:
            promise.resolve(output.absoluteString)
          case .failed, .cancelled:
            promise.reject(RetroCameraExportException(export.error?.localizedDescription ?? "Vintage video export failed."))
          default:
            promise.reject(RetroCameraExportException("Vintage video export ended unexpectedly."))
          }
        }
      } catch {
        promise.reject(error)
      }
    }
  }

  private static func vintage(_ source: CIImage) -> CIImage {
    let color = source.applyingFilter("CIColorControls", parameters: [
      kCIInputSaturationKey: 0.68,
      kCIInputContrastKey: 1.14,
      kCIInputBrightnessKey: -0.025
    ])
    let warm = color.applyingFilter("CISepiaTone", parameters: [kCIInputIntensityKey: 0.18])
    return warm.applyingFilter("CIVignette", parameters: [
      kCIInputIntensityKey: 0.52,
      kCIInputRadiusKey: 1.15
    ])
  }

  private static func fileURL(_ value: String) throws -> URL {
    if let url = URL(string: value), url.isFileURL { return url }
    if value.hasPrefix("/") { return URL(fileURLWithPath: value) }
    throw RetroCameraPathException()
  }
}

private final class RetroCameraInputException: Exception {
  override var reason: String { "The camera image could not be read." }
}

private final class RetroCameraRenderException: Exception {
  override var reason: String { "The vintage camera image could not be rendered." }
}

private final class RetroCameraPathException: Exception {
  override var reason: String { "The camera supplied an invalid local file path." }
}

private final class RetroCameraEffectException: Exception {
  private let effect: String
  init(_ effect: String) { self.effect = effect; super.init() }
  override var reason: String { "Unknown camera effect: \(effect)." }
}

private final class RetroCameraExportException: Exception {
  private let detail: String
  init(_ detail: String) { self.detail = detail; super.init() }
  override var reason: String { detail }
}
