import SwiftUI
import WatchKit

enum MiniApp: String, CaseIterable, Identifiable {
    case today, files, outlook, recorder, calculator, clock, notes, music, find, tasks, terminal, games, system, settings
    var id: String { rawValue }
    var title: String {
        switch self {
        case .today: "Pocket Today"
        case .files: "CE Explorer"
        case .outlook: "Pocket Outlook"
        case .recorder: "Voice Recorder"
        case .calculator: "Calculator"
        case .clock: "World Clock"
        case .notes: "Notes"
        case .music: "Pocket Winamp"
        case .find: "Find Files"
        case .tasks: "TASKMAN.EXE"
        case .terminal: "CMD.EXE"
        case .games: "Pocket Games"
        case .system: "System"
        case .settings: "Control Panel"
        }
    }
    var icon: String {
        switch self {
        case .today: "start"
        case .files: "computer"
        case .outlook: "calendar"
        case .recorder: "sound-recorder"
        case .calculator: "calculator"
        case .clock: "clock"
        case .notes: "notepad"
        case .music: "winamp"
        case .find: "find"
        case .tasks: "task-manager"
        case .terminal: "ms-dos"
        case .games: "minesweeper"
        case .system: "system"
        case .settings: "control-panel"
        }
    }
}

struct WindowState: Identifiable {
    let id = UUID()
    let app: MiniApp
    var frame: CGRect
    var restoreFrame: CGRect?
    var minimized = false
    var maximized = false
    var z: Int
}

struct DesktopView: View {
    @State private var windows: [WindowState] = []
    @State private var startOpen = false
    @State private var topZ = 1
    @State private var desktopPage = 0
    @EnvironmentObject private var bridge: WatchBridge
    @AppStorage("ceTheme") private var ceTheme = "Standard CE"

    private let taskbarHeight: CGFloat = 23

    var body: some View {
        GeometryReader { proxy in
            // GeometryReader is already laid out below watchOS' status area.
            // Adding safeAreaInsets.top again created a large blank band and
            // pushed the desktop pager underneath the taskbar on-device.
            let topInset: CGFloat = 3
            let bottomInset: CGFloat = 5
            let sideInset: CGFloat = 4
            let desktopSize = CGSize(
                width: max(120, proxy.size.width - sideInset * 2),
                height: max(120, proxy.size.height - topInset - bottomInset)
            )

            ZStack {
                Win98.desktop.ignoresSafeArea()
                ZStack(alignment: .topLeading) {
                    desktopIcons(size: desktopSize)

                    ForEach(Array(windows.indices), id: \.self) { index in
                        if !windows[index].minimized {
                            FloatingWindow(
                                state: $windows[index],
                                desktopSize: desktopSize,
                                taskbarHeight: taskbarHeight,
                                focus: { focus(windows[index].id) },
                                close: { close(windows[index].id) },
                                minimize: { minimize(windows[index].id) },
                                maximize: { maximize(windows[index].id, in: desktopSize) }
                            )
                            .zIndex(Double(windows[index].z))
                        }
                    }

                    if startOpen { startMenu(size: desktopSize).zIndex(900) }
                    taskbar(size: desktopSize).zIndex(1000)
                }
                .frame(width: desktopSize.width, height: desktopSize.height)
                .clipped()
                .position(x: proxy.size.width / 2, y: topInset + desktopSize.height / 2)
            }
            .frame(width: proxy.size.width, height: proxy.size.height)
            .onTapGesture { startOpen = false }
        }
        .id(ceTheme)
        .containerBackground(Win98.desktop.gradient, for: .navigation)
    }

    private func desktopIcons(size: CGSize) -> some View {
        let pageSize = 4
        let start = desktopPage * pageSize
        let apps = Array(MiniApp.allCases.dropFirst(start).prefix(pageSize))
        return ZStack(alignment: .bottomLeading) {
            VStack(alignment: .leading, spacing: 3) {
                LazyVGrid(columns: [GridItem(.fixed(48)), GridItem(.fixed(48))], alignment: .leading, spacing: 3) {
                    ForEach(apps) { app in
                        DesktopIcon(app: app) { open(app, in: size) }
                    }
                }
                Spacer()
            }
            if MiniApp.allCases.count > pageSize {
                HStack(spacing: 4) {
                    WinIconButton(glyph: .previous) { desktopPage = max(0, desktopPage - 1) }
                    Text("DESKTOP \(desktopPage + 1)").font(Win98.font(7)).foregroundStyle(.white)
                    WinIconButton(glyph: .next) { desktopPage = min((MiniApp.allCases.count - 1) / pageSize, desktopPage + 1) }
                }
                .padding(.bottom, taskbarHeight + 4)
            }
        }
        .padding(.top, 3)
        .padding(.leading, 5)
    }

    private func taskbar(size: CGSize) -> some View {
        HStack(spacing: 2) {
                Button { startOpen.toggle() } label: {
                    HStack(spacing: 3) {
                        WinBitmap(name: "start").scaledToFit().frame(width: 11, height: 11)
                        Text("Start").font(Win98.font(8, bold: true)).foregroundStyle(.black)
                    }.padding(.horizontal, 3).frame(height: 17).raised()
                }.buttonStyle(.plain)
                ScrollView(.horizontal) {
                    HStack(spacing: 2) {
                        ForEach(windows) { window in
                            Button {
                                window.minimized ? restore(window.id) : focus(window.id)
                            } label: {
                                HStack(spacing: 2) {
                                    WinBitmap(name: window.app.icon).scaledToFit().frame(width: 12, height: 12)
                                    Text(window.app.title).lineLimit(1)
                                }
                                .font(Win98.font(7, bold: true)).foregroundStyle(.black)
                                .padding(.horizontal, 3).frame(height: 17).raised()
                            }.buttonStyle(.plain)
                        }
                    }
                }.scrollIndicators(.hidden)
                Text(Date(), style: .time).font(Win98.font(7)).foregroundStyle(.black).frame(width: 28, height: 17).inset98()
        }
        .padding(2)
        .frame(width: size.width, height: taskbarHeight)
        .background(Win98.surface.ignoresSafeArea(edges: .bottom))
        .overlay(alignment: .top) { Rectangle().fill(.white).frame(height: 1) }
        .position(x: size.width / 2, y: size.height - taskbarHeight / 2)
    }

    private func startMenu(size: CGSize) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 4) {
                Text("98").font(Win98.font(12, bold: true)).foregroundStyle(.white).frame(width: 22, height: 22).background(Win98.navy)
                VStack(alignment: .leading, spacing: 0) {
                    Text("Panes CE").font(Win98.font(9, bold: true))
                    Text("ACTIVESYNC: \(bridge.status)").font(Win98.font(6)).foregroundStyle(.gray)
                }
            }.padding(2)
            ScrollView {
                ForEach(MiniApp.allCases) { app in
                    Button {
                        open(app, in: size); startOpen = false
                    } label: {
                        HStack(spacing: 5) {
                            WinBitmap(name: app.icon).scaledToFit().frame(width: 18, height: 18)
                            Text(app.title).font(Win98.font(8)).foregroundStyle(.black)
                            Spacer()
                        }.frame(height: 23).padding(.horizontal, 3)
                    }.buttonStyle(.plain)
                }
            }.frame(maxHeight: min(140, size.height - 48))
        }
        .frame(width: min(124, size.width - 8))
        .background(Win98.surface).raised()
        .frame(maxHeight: size.height - taskbarHeight - 3, alignment: .bottom)
        .position(x: min(64, size.width / 2), y: (size.height - taskbarHeight) / 2)
    }

    private func open(_ app: MiniApp, in size: CGSize) {
        if let existing = windows.first(where: { $0.app == app }) { restore(existing.id); return }
        topZ += 1
        let width = min(148, size.width - 8)
        let height = min(116, size.height - taskbarHeight - 7)
        let offset = CGFloat(windows.count % 3) * 5
        windows.append(WindowState(app: app, frame: CGRect(x: 4 + offset, y: 4 + offset, width: width, height: height), z: topZ))
    }

    private func focus(_ id: UUID) { topZ += 1; mutate(id) { $0.z = topZ } }
    private func close(_ id: UUID) { windows.removeAll { $0.id == id } }
    private func minimize(_ id: UUID) { mutate(id) { $0.minimized = true } }
    private func restore(_ id: UUID) { focus(id); mutate(id) { $0.minimized = false } }
    private func maximize(_ id: UUID, in size: CGSize) {
        mutate(id) { window in
            if window.maximized, let restore = window.restoreFrame {
                window.frame = restore; window.restoreFrame = nil; window.maximized = false
            } else {
                window.restoreFrame = window.frame
                window.frame = CGRect(x: 1, y: 1, width: size.width - 2, height: size.height - taskbarHeight - 2)
                window.maximized = true
            }
        }
        focus(id)
    }
    private func mutate(_ id: UUID, _ body: (inout WindowState) -> Void) { if let index = windows.firstIndex(where: { $0.id == id }) { body(&windows[index]) } }
}

struct DesktopIcon: View {
    let app: MiniApp
    let action: () -> Void
    var body: some View {
        Button(action: { WKInterfaceDevice.current().play(.click); action() }) {
            VStack(spacing: 1) {
                WinBitmap(name: app.icon).scaledToFit().frame(width: 25, height: 25)
                Text(app.title).font(Win98.font(7)).foregroundStyle(.white).multilineTextAlignment(.center).lineLimit(2).shadow(color: .black, radius: 0, x: 1, y: 1)
            }.frame(width: 47, height: 40)
        }.buttonStyle(.plain)
    }
}

struct FloatingWindow: View {
    @Binding var state: WindowState
    let desktopSize: CGSize
    let taskbarHeight: CGFloat
    let focus: () -> Void
    let close: () -> Void
    let minimize: () -> Void
    let maximize: () -> Void
    @State private var dragOrigin: CGPoint?
    @State private var resizeOrigin: CGSize?

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 2) {
                WinBitmap(name: state.app.icon).scaledToFit().frame(width: 12, height: 12)
                Text(state.app.title).font(Win98.font(8, bold: true)).foregroundStyle(.white).lineLimit(1)
                Spacer(minLength: 1)
                WinIconButton(glyph: .minimize, size: 14) { minimize() }
                WinIconButton(glyph: state.maximized ? .restore : .maximize, size: 14) { maximize() }
                WinIconButton(glyph: .close, size: 14) { close() }
            }
            .padding(.horizontal, 2).frame(height: 18).background(Win98.navy)
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 2).onChanged { value in
                guard !state.maximized else { return }
                if dragOrigin == nil { dragOrigin = state.frame.origin; focus() }
                let start = dragOrigin ?? state.frame.origin
                state.frame.origin.x = min(max(0, start.x + value.translation.width), desktopSize.width - 36)
                state.frame.origin.y = min(max(0, start.y + value.translation.height), desktopSize.height - taskbarHeight - 18)
            }.onEnded { _ in dragOrigin = nil })

            MiniAppContent(app: state.app)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Win98.surface)
                .inset98()
        }
        .padding(2).background(Win98.surface).raised()
        .frame(width: state.frame.width, height: state.frame.height)
        .overlay(alignment: .bottomTrailing) {
            if !state.maximized {
                WinGlyphView(glyph: .resize).frame(width: 9, height: 9).frame(width: 14, height: 14).contentShape(Rectangle())
                    .gesture(DragGesture().onChanged { value in
                        if resizeOrigin == nil { resizeOrigin = state.frame.size; focus() }
                        let start = resizeOrigin ?? state.frame.size
                        state.frame.size.width = min(max(92, start.width + value.translation.width), desktopSize.width - state.frame.minX)
                        state.frame.size.height = min(max(72, start.height + value.translation.height), desktopSize.height - taskbarHeight - state.frame.minY)
                    }.onEnded { _ in resizeOrigin = nil })
            }
        }
        .position(x: state.frame.midX, y: state.frame.midY)
        .onTapGesture { focus() }
    }
}

#Preview("40 mm") {
    DesktopView().environmentObject(WatchBridge.shared)
}
