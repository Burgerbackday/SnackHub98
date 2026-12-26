import SwiftUI

@main
struct PanesCEApp: App {
    @StateObject private var bridge = WatchBridge.shared

    var body: some Scene {
        WindowGroup {
            DesktopView()
                .environmentObject(bridge)
        }
    }
}

