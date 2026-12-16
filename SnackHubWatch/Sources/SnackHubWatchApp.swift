import SwiftUI

@main
struct SnackHubWatchApp: App {
    @StateObject private var bridge = WatchBridge.shared

    var body: some Scene {
        WindowGroup {
            DesktopView()
                .environmentObject(bridge)
        }
    }
}

