import EventKit
import ExpoModulesCore

public final class EventKitCalendarModule: Module {
  private let eventStore = EKEventStore()

  public func definition() -> ModuleDefinition {
    Name("EventKitCalendar")

    AsyncFunction("requestAccess") { (promise: Promise) in
      if #available(iOS 17.0, *) {
        self.eventStore.requestFullAccessToEvents { granted, error in
          if let error { promise.reject(error) }
          else { promise.resolve(granted ? "fullAccess" : Self.authorizationLabel()) }
        }
      } else {
        self.eventStore.requestAccess(to: .event) { granted, error in
          if let error { promise.reject(error) }
          else { promise.resolve(granted ? "authorized" : Self.authorizationLabel()) }
        }
      }
    }

    AsyncFunction("authorizationStatus") { () -> String in
      Self.authorizationLabel()
    }

    AsyncFunction("getEvents") { (start: String, end: String) -> [[String: Any]] in
      guard Self.canReadEvents(), let startDate = Self.isoDate(start), let endDate = Self.isoDate(end) else { return [] }
      let predicate = self.eventStore.predicateForEvents(withStart: startDate, end: endDate, calendars: nil)
      return self.eventStore.events(matching: predicate).map(Self.serialize)
    }

    AsyncFunction("createEvent") { (title: String, start: String, end: String, notes: String, location: String) -> String in
      guard Self.canWriteEvents(), let startDate = Self.isoDate(start), let endDate = Self.isoDate(end) else {
        throw CalendarAccessException()
      }
      guard let calendar = self.eventStore.defaultCalendarForNewEvents else { throw CalendarUnavailableException() }
      let event = EKEvent(eventStore: self.eventStore)
      event.calendar = calendar
      event.title = title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "New event" : title
      event.startDate = startDate
      event.endDate = max(endDate, startDate.addingTimeInterval(60))
      event.notes = notes.isEmpty ? nil : notes
      event.location = location.isEmpty ? nil : location
      try self.eventStore.save(event, span: .thisEvent, commit: true)
      return event.eventIdentifier
    }

    AsyncFunction("removeEvent") { (identifier: String) in
      guard Self.canWriteEvents() else { throw CalendarAccessException() }
      guard let event = self.eventStore.event(withIdentifier: identifier) else { throw CalendarEventNotFoundException() }
      try self.eventStore.remove(event, span: .thisEvent, commit: true)
    }
  }

  private static func serialize(_ event: EKEvent) -> [String: Any] {
    [
      "id": event.eventIdentifier ?? "",
      "title": event.title ?? "",
      "start": ISO8601DateFormatter().string(from: event.startDate),
      "end": ISO8601DateFormatter().string(from: event.endDate),
      "allDay": event.isAllDay,
      "calendar": event.calendar.title,
      "location": event.location ?? "",
      "notes": event.notes ?? ""
    ]
  }

  private static func isoDate(_ value: String) -> Date? {
    // JavaScript Date.toISOString() always includes fractional seconds. The
    // default ISO8601DateFormatter options do not reliably accept them on all
    // supported iOS versions, which made valid month ranges silently become
    // nil and therefore returned an empty EventKit result.
    let fractional = ISO8601DateFormatter()
    fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let date = fractional.date(from: value) { return date }

    let standard = ISO8601DateFormatter()
    standard.formatOptions = [.withInternetDateTime]
    return standard.date(from: value)
  }

  private static func canReadEvents() -> Bool {
    let status = EKEventStore.authorizationStatus(for: .event)
    if #available(iOS 17.0, *) { return status == .fullAccess }
    return status == .authorized
  }

  private static func canWriteEvents() -> Bool {
    let status = EKEventStore.authorizationStatus(for: .event)
    if #available(iOS 17.0, *) { return status == .fullAccess || status == .writeOnly }
    return status == .authorized
  }

  private static func authorizationLabel() -> String {
    switch EKEventStore.authorizationStatus(for: .event) {
    case .notDetermined: return "notDetermined"
    case .restricted: return "restricted"
    case .denied: return "denied"
    case .authorized: return "authorized"
    case .writeOnly: return "writeOnly"
    case .fullAccess: return "fullAccess"
    @unknown default: return "unknown"
    }
  }
}

private final class CalendarAccessException: Exception {
  override var reason: String { "Calendar access has not been granted." }
}

private final class CalendarUnavailableException: Exception {
  override var reason: String { "No writable calendar is available." }
}

private final class CalendarEventNotFoundException: Exception {
  override var reason: String { "The selected calendar event no longer exists." }
}
