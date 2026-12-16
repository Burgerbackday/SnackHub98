import ExpoModulesCore
import Foundation
import Darwin

public final class AppleLanDiscoveryModule: Module {
  private var sessions: [DiscoverySession] = []

  public func definition() -> ModuleDefinition {
    Name("AppleLanDiscovery")

    AsyncFunction("scan") { [weak self] (serviceTypes: [String], timeoutMs: Int, promise: Promise) in
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        let session = DiscoverySession(serviceTypes: serviceTypes, timeoutMs: timeoutMs) { [weak self] result in
          promise.resolve(result)
          self?.sessions.removeAll { $0.finished }
        }
        self.sessions.append(session)
        session.start()
      }
    }

    Function("cancelAll") { [weak self] in
      DispatchQueue.main.async { [weak self] in
        guard let self else { return }
        let activeSessions = self.sessions
        self.sessions.removeAll()
        activeSessions.forEach { $0.cancel() }
      }
    }

    Function("getLocalAddresses") {
      Self.localAddresses()
    }
  }

  private static func localAddresses() -> [String] {
    var pointer: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&pointer) == 0, let first = pointer else { return [] }
    defer { freeifaddrs(pointer) }
    var values: [String] = []
    var current: UnsafeMutablePointer<ifaddrs>? = first
    while let interface = current {
      defer { current = interface.pointee.ifa_next }
      guard let address = interface.pointee.ifa_addr else { continue }
      let family = Int32(address.pointee.sa_family)
      guard family == AF_INET || family == AF_INET6 else { continue }
      let name = String(cString: interface.pointee.ifa_name)
      guard name != "lo0" && !name.hasPrefix("awdl") && !name.hasPrefix("llw") else { continue }
      var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
      let length = socklen_t(address.pointee.sa_len)
      guard getnameinfo(address, length, &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 else { continue }
      let value = String(cString: host)
      guard !value.hasPrefix("fe80:") else { continue }
      if !values.contains(value) { values.append(value) }
    }
    return values.sorted { left, right in
      let leftV4 = left.contains(".")
      let rightV4 = right.contains(".")
      return leftV4 == rightV4 ? left < right : leftV4
    }
  }
}

private final class DiscoverySession: NSObject, NetServiceBrowserDelegate, NetServiceDelegate {
  private let serviceTypes: [String]
  private let timeoutMs: Int
  private let completion: ([[String: Any]]) -> Void
  private var browsers: [NetServiceBrowser] = []
  private var services: [String: NetService] = [:]
  fileprivate private(set) var finished = false

  init(serviceTypes: [String], timeoutMs: Int, completion: @escaping ([[String: Any]]) -> Void) {
    self.serviceTypes = serviceTypes
    self.timeoutMs = max(800, min(timeoutMs, 10_000))
    self.completion = completion
  }

  func start() {
    for type in serviceTypes {
      let browser = NetServiceBrowser()
      browser.delegate = self
      browsers.append(browser)
      browser.searchForServices(ofType: type, inDomain: "local.")
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(timeoutMs)) { [weak self] in self?.finish() }
  }

  func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
    let key = "\(service.type)|\(service.name)"
    services[key] = service
    service.delegate = self
    service.resolve(withTimeout: Double(timeoutMs) / 1000.0)
  }

  private func finish() {
    guard !finished else { return }
    finished = true
    browsers.forEach { $0.stop() }
    let result = services.values.map { service -> [String: Any] in
      let type = service.type
      let appleTypes = ["_airplay._tcp.", "_raop._tcp.", "_companion-link._tcp.", "_device-info._tcp.", "_apple-mobdev2._tcp."]
      let hostTypes = ["_snackhub._tcp.", "_http._tcp."]
      return [
        "id": "\(type)|\(service.name)",
        "name": service.name,
        "type": type,
        "domain": service.domain,
        "host": (service.hostName ?? "").trimmingCharacters(in: CharacterSet(charactersIn: ".")),
        "port": service.port,
        "addresses": Self.addressStrings(service.addresses),
        "appleDevice": appleTypes.contains(type),
        "hostCapable": hostTypes.contains(type) && service.port > 0
      ]
    }.sorted { (($0["name"] as? String) ?? "") < (($1["name"] as? String) ?? "") }
    completion(result)
  }

  func cancel() {
    finish()
  }

  private static func addressStrings(_ data: [Data]?) -> [String] {
    guard let data else { return [] }
    return data.compactMap { address in
      address.withUnsafeBytes { rawBuffer -> String? in
        guard let base = rawBuffer.baseAddress?.assumingMemoryBound(to: sockaddr.self) else { return nil }
        var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
        let length = socklen_t(address.count)
        guard getnameinfo(base, length, &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 else { return nil }
        return String(cString: host)
      }
    }
  }
}
