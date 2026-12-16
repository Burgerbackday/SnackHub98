import CoreImage
import CoreVideo
import Metal

enum VHSEffectProcessorError: Error {
  case metalUnavailable
  case shaderUnavailable
  case renderFailed(String)
}

private struct VHSUniforms {
  var time: Float
  var intensity: Float
  var width: Float
  var height: Float
}

final class VHSEffectProcessor {
  private let device: MTLDevice
  private let queue: MTLCommandQueue
  private let pipeline: MTLRenderPipelineState
  private let textureCache: CVMetalTextureCache
  private let context: CIContext
  private let renderLock = NSLock()

  init() throws {
    guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue() else {
      throw VHSEffectProcessorError.metalUnavailable
    }
    self.device = device
    self.queue = queue
    self.context = CIContext(mtlDevice: device)

    let library: MTLLibrary
    if let bundled = try? device.makeDefaultLibrary(bundle: Bundle(for: VHSEffectProcessor.self)) {
      library = bundled
    } else if let main = device.makeDefaultLibrary() {
      library = main
    } else {
      throw VHSEffectProcessorError.shaderUnavailable
    }
    guard let vertex = library.makeFunction(name: "vhs_vertex"),
          let fragment = library.makeFunction(name: "vhs_fragment") else {
      throw VHSEffectProcessorError.shaderUnavailable
    }
    let descriptor = MTLRenderPipelineDescriptor()
    descriptor.vertexFunction = vertex
    descriptor.fragmentFunction = fragment
    descriptor.colorAttachments[0].pixelFormat = .bgra8Unorm
    self.pipeline = try device.makeRenderPipelineState(descriptor: descriptor)

    var cache: CVMetalTextureCache?
    guard CVMetalTextureCacheCreate(kCFAllocatorDefault, nil, device, nil, &cache) == kCVReturnSuccess,
          let cache else {
      throw VHSEffectProcessorError.metalUnavailable
    }
    self.textureCache = cache
  }

  func process(_ source: CIImage, time: Double, intensity: Float = 0.85) throws -> CIImage {
    renderLock.lock()
    defer { renderLock.unlock() }

    let originalExtent = source.extent
    let width = Int(originalExtent.width.rounded())
    let height = Int(originalExtent.height.rounded())
    guard width > 0, height > 0 else {
      throw VHSEffectProcessorError.renderFailed("The source image is empty.")
    }
    let normalized = source.transformed(by: CGAffineTransform(
      translationX: -originalExtent.origin.x,
      y: -originalExtent.origin.y))
    let inputBuffer = try makePixelBuffer(width: width, height: height)
    context.render(normalized, to: inputBuffer, bounds: CGRect(x: 0, y: 0, width: width, height: height), colorSpace: CGColorSpaceCreateDeviceRGB())
    guard let inputTexture = makeTexture(from: inputBuffer, width: width, height: height) else {
      throw VHSEffectProcessorError.renderFailed("Unable to create the input texture.")
    }

    let outputDescriptor = MTLTextureDescriptor.texture2DDescriptor(
      pixelFormat: .bgra8Unorm, width: width, height: height, mipmapped: false)
    outputDescriptor.usage = [.renderTarget, .shaderRead]
    outputDescriptor.storageMode = .shared
    guard let outputTexture = device.makeTexture(descriptor: outputDescriptor),
          let commandBuffer = queue.makeCommandBuffer() else {
      throw VHSEffectProcessorError.renderFailed("Unable to allocate the output texture.")
    }
    let pass = MTLRenderPassDescriptor()
    pass.colorAttachments[0].texture = outputTexture
    pass.colorAttachments[0].loadAction = .dontCare
    pass.colorAttachments[0].storeAction = .store
    guard let encoder = commandBuffer.makeRenderCommandEncoder(descriptor: pass) else {
      throw VHSEffectProcessorError.renderFailed("Unable to create the Metal encoder.")
    }
    var uniforms = VHSUniforms(
      time: Float(time.isFinite ? time : 0),
      intensity: min(1, max(0, intensity)),
      width: Float(width),
      height: Float(height))
    encoder.setRenderPipelineState(pipeline)
    encoder.setFragmentTexture(inputTexture, index: 0)
    encoder.setFragmentBytes(&uniforms, length: MemoryLayout<VHSUniforms>.stride, index: 0)
    encoder.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
    encoder.endEncoding()
    commandBuffer.commit()
    commandBuffer.waitUntilCompleted()
    if let error = commandBuffer.error {
      throw VHSEffectProcessorError.renderFailed(error.localizedDescription)
    }
    guard let rendered = CIImage(mtlTexture: outputTexture, options: [.colorSpace: CGColorSpaceCreateDeviceRGB()]) else {
      throw VHSEffectProcessorError.renderFailed("Unable to create the rendered image.")
    }
    let upright = rendered.transformed(by: CGAffineTransform(scaleX: 1, y: -1)
      .translatedBy(x: 0, y: -CGFloat(height)))
    return upright
      .cropped(to: CGRect(x: 0, y: 0, width: width, height: height))
      .transformed(by: CGAffineTransform(translationX: originalExtent.origin.x, y: originalExtent.origin.y))
      .cropped(to: originalExtent)
  }

  private func makePixelBuffer(width: Int, height: Int) throws -> CVPixelBuffer {
    var buffer: CVPixelBuffer?
    let attributes: [String: Any] = [
      kCVPixelBufferMetalCompatibilityKey as String: true,
      kCVPixelBufferIOSurfacePropertiesKey as String: [:]
    ]
    let status = CVPixelBufferCreate(kCFAllocatorDefault, width, height,
      kCVPixelFormatType_32BGRA, attributes as CFDictionary, &buffer)
    guard status == kCVReturnSuccess, let buffer else {
      throw VHSEffectProcessorError.renderFailed("Unable to allocate a pixel buffer (\(status)).")
    }
    return buffer
  }

  private func makeTexture(from buffer: CVPixelBuffer, width: Int, height: Int) -> MTLTexture? {
    var reference: CVMetalTexture?
    let status = CVMetalTextureCacheCreateTextureFromImage(kCFAllocatorDefault,
      textureCache, buffer, nil, .bgra8Unorm, width, height, 0, &reference)
    guard status == kCVReturnSuccess, let reference else { return nil }
    return CVMetalTextureGetTexture(reference)
  }
}
