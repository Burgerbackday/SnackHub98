import ExpoModulesCore
import Foundation
import Darwin
import Network

public final class AppleLanDiscoveryModule: Module {
  private var sessions: [DiscoverySession] = []
  private var host: SnackHubLANHost?
  private var observing = false

  public func definition() -> ModuleDefinition {
    Name("AppleLanDiscovery")
    Events("onHostRequest", "onHostState", "onHostActivity")

    OnStartObserving { self.observing = true; self.emitHostState() }
    OnStopObserving { self.observing = false }
    OnDestroy { self.host?.stop(); self.host = nil }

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

    AsyncFunction("startHost") { [weak self] (options: [String: Any], promise: Promise) in
      guard let self else { promise.reject("ERR_HOST", "Host module was released."); return }
      DispatchQueue.main.async {
        self.host?.stop()
        let host = SnackHubLANHost(options: options)
        host.onRequest = { [weak self] request in
          DispatchQueue.main.async { self?.sendEvent("onHostRequest", request) }
        }
        host.onActivity = { [weak self] activity in
          DispatchQueue.main.async { self?.sendEvent("onHostActivity", activity) }
        }
        host.onState = { [weak self] _ in DispatchQueue.main.async { self?.emitHostState() } }
        self.host = host
        host.start { result in
          DispatchQueue.main.async {
            switch result {
            case .success(let state): promise.resolve(state)
            case .failure(let error): promise.reject("ERR_HOST_START", error.localizedDescription)
            }
          }
        }
      }
    }

    Function("respondToHostRequest") { [weak self] (id: String, status: Int, body: String) in
      self?.host?.respond(id: id, status: status, body: body)
    }

    Function("stopHost") { [weak self] in self?.host?.stop(); self?.host = nil; self?.emitHostState() }

    Function("getHostState") { [weak self] in self?.host?.stateSnapshot() ?? ["running": false] }
  }

  private func emitHostState() {
    guard observing else { return }
    sendEvent("onHostState", host?.stateSnapshot() ?? ["running": false])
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

private final class SnackHubLANHost {
  private let queue = DispatchQueue(label: "SnackHub.LLMHost", qos: .userInitiated)
  private let token = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
  private let options: [String: Any]
  private var listener: NWListener?
  private var pending: [String: NWConnection] = [:]
  private var port: UInt16 = 0
  private var ready = false
  private var startCompletionResolved = false
  var onRequest: (([String: Any]) -> Void)?
  var onState: (([String: Any]) -> Void)?
  var onActivity: (([String: Any]) -> Void)?

  init(options: [String: Any]) { self.options = options }

  func start(completion: @escaping (Result<[String: Any], Error>) -> Void) {
    queue.async {
      do {
        let listener = try NWListener(using: .tcp, on: .any)
        let serviceName = (self.options["name"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        listener.service = NWListener.Service(name: serviceName?.isEmpty == false ? serviceName : "Panes98 Plus! LLM", type: "_snackhub._tcp")
        listener.newConnectionHandler = { [weak self] in self?.accept($0) }
        listener.stateUpdateHandler = { [weak self] state in
          guard let self else { return }
          switch state {
          case .ready:
            self.ready = true; self.port = listener.port?.rawValue ?? 0
            let snapshot = self.stateSnapshot(); self.onState?(snapshot)
            if !self.startCompletionResolved { self.startCompletionResolved = true; completion(.success(snapshot)) }
          case .failed(let error):
            self.ready = false; self.onState?(self.stateSnapshot())
            self.onActivity?(["kind": "error", "detail": error.localizedDescription])
            if !self.startCompletionResolved { self.startCompletionResolved = true; completion(.failure(error)) }
            listener.cancel()
          case .cancelled:
            self.ready = false; self.onState?(self.stateSnapshot())
          default: break
          }
        }
        self.listener = listener
        listener.start(queue: self.queue)
      } catch { completion(.failure(error)) }
    }
  }

  func stop() {
    queue.async {
      self.listener?.cancel(); self.listener = nil; self.ready = false
      self.pending.values.forEach { $0.cancel() }; self.pending.removeAll(); self.onState?(self.stateSnapshot())
    }
  }

  func stateSnapshot() -> [String: Any] {
    ["running": ready, "port": Int(port), "service": "_snackhub._tcp.", "protocolVersion": 1,
      "model": options["model"] as? String ?? "Panes98 Plus! Local LLM"]
  }

  private func accept(_ connection: NWConnection) {
    connection.start(queue: queue)
    receive(connection, buffer: Data())
  }

  private func receive(_ connection: NWConnection, buffer: Data) {
    connection.receive(minimumIncompleteLength: 1, maximumLength: 1_048_576) { [weak self] data, _, complete, error in
      guard let self else { connection.cancel(); return }
      var next = buffer; if let data { next.append(data) }
      if next.count > 1_048_576 { self.send(connection, status: 413, body: self.json(["error": "Request too large"])); return }
      if let request = self.parse(next) { self.route(connection, request: request); return }
      if complete || error != nil { connection.cancel(); return }
      self.receive(connection, buffer: next)
    }
  }

  private struct Request { let method: String, path: String, headers: [String: String], body: Data }
  private func parse(_ data: Data) -> Request? {
    let marker = Data("\r\n\r\n".utf8)
    guard let boundary = data.range(of: marker),
      let head = String(data: data[..<boundary.lowerBound], encoding: .utf8) else { return nil }
    let lines = head.components(separatedBy: "\r\n")
    let first = lines.first?.split(separator: " ").map(String.init) ?? []
    guard first.count >= 2 else { return nil }
    var headers: [String: String] = [:]
    for line in lines.dropFirst() {
      let pair = line.split(separator: ":", maxSplits: 1).map(String.init)
      if pair.count == 2 { headers[pair[0].lowercased()] = pair[1].trimmingCharacters(in: .whitespaces) }
    }
    let bodyStart = boundary.upperBound, expected = Int(headers["content-length"] ?? "0") ?? 0
    guard data.count - bodyStart >= expected else { return nil }
    return Request(method: first[0].uppercased(), path: first[1].components(separatedBy: "?")[0], headers: headers,
      body: data.subdata(in: bodyStart..<(bodyStart + expected)))
  }

  private func route(_ connection: NWConnection, request: Request) {
    if request.method == "OPTIONS" { send(connection, status: 204, body: ""); return }
    if request.method == "GET" && (request.path == "/api/handshake" || request.path == "/.well-known/snackhub") {
      onActivity?(["kind": "handshake", "path": request.path])
      send(connection, status: 200, body: json([
        "ok": true, "product": "Panes98 Plus!", "edition": "plus", "role": "llm-host", "protocol": "snackhub-lan",
        "protocolVersion": 1, "minClientVersion": 1, "sessionToken": token,
        "model": options["model"] as? String ?? "Panes98 Plus! Local LLM",
        "capabilities": ["chat", "generate", "text", "legacy-api-chat"],
        "endpoints": ["chat": "/api/chat", "generate": "/api/generate", "health": "/api/health"]
      ])); return
    }
    if request.method == "GET" && request.path == "/api/health" {
      send(connection, status: 200, body: json(["ok": true, "installed": true, "shared": true,
        "model": options["model"] as? String ?? "Panes98 Plus! Local LLM", "protocolVersion": 1])); return
    }
    guard request.method == "POST", request.path == "/api/chat" || request.path == "/api/generate" else {
      send(connection, status: 404, body: json(["error": "Not found"])); return
    }
    let headerToken = request.headers["x-snackhub-session"] ?? request.headers["x-snackhub-token"]
    let object = (try? JSONSerialization.jsonObject(with: request.body)) as? [String: Any]
    let bodyToken = object?["sessionToken"] as? String
    guard headerToken == token || bodyToken == token else {
      onActivity?(["kind": "unauthorized", "path": request.path])
      send(connection, status: 401, body: json(["error": "Handshake required", "handshake": "/api/handshake"])); return
    }
    let id = UUID().uuidString
    pending[id] = connection
    onRequest?(["id": id, "path": request.path, "method": request.method,
      "body": String(data: request.body, encoding: .utf8) ?? "{}"])
    queue.asyncAfter(deadline: .now() + 150) { [weak self] in
      guard let self, let waiting = self.pending.removeValue(forKey: id) else { return }
      self.send(waiting, status: 504, body: self.json(["error": "Local model timed out"]), removePending: false)
    }
  }

  func respond(id: String, status: Int, body: String) {
    queue.async {
      guard let connection = self.pending.removeValue(forKey: id) else { return }
      self.send(connection, status: status, body: body, removePending: false)
    }
  }

  private func json(_ value: Any) -> String {
    guard JSONSerialization.isValidJSONObject(value), let data = try? JSONSerialization.data(withJSONObject: value) else { return "{}" }
    return String(data: data, encoding: .utf8) ?? "{}"
  }
  private func send(_ connection: NWConnection, status: Int, body: String, removePending: Bool = true) {
    if removePending, let match = pending.first(where: { $0.value === connection }) { pending.removeValue(forKey: match.key) }
    let reason = status == 200 ? "OK" : status == 204 ? "No Content" : status == 401 ? "Unauthorized" : status == 404 ? "Not Found" : status == 413 ? "Payload Too Large" : "Error"
    let data = Data(body.utf8)
    let header = "HTTP/1.1 \(status) \(reason)\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: \(data.count)\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type, X-SnackHub-Session\r\nConnection: close\r\n\r\n"
    connection.send(content: Data(header.utf8) + data, completion: .contentProcessed { _ in connection.cancel() })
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
