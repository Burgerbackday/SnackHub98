import ExpoModulesCore
import Foundation

public final class DeviceTelemetryModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DeviceTelemetry")

    Function("getSystemSnapshot") { () -> [String: Any] in
      let info = ProcessInfo.processInfo
      return [
        "thermalState": Self.thermalLabel(info.thermalState),
        "processorCount": info.processorCount,
        "activeProcessorCount": info.activeProcessorCount,
        "physicalMemory": Double(info.physicalMemory),
        "systemUptime": info.systemUptime,
        "lowPowerMode": info.isLowPowerModeEnabled
      ]
    }
  }

  private static func thermalLabel(_ state: ProcessInfo.ThermalState) -> String {
    switch state {
    case .nominal: return "nominal"
    case .fair: return "fair"
    case .serious: return "serious"
    case .critical: return "critical"
    @unknown default: return "unknown"
    }
  }
}
