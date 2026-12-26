import SwiftUI
import Combine
import AVFoundation
import WatchKit

struct MiniAppContent: View {
    let app: MiniApp
    var body: some View {
        switch app {
        case .today: PocketTodayView()
        case .files: MiniFilesView()
        case .outlook: PocketOutlookView()
        case .recorder: VoiceRecorderView()
        case .calculator: PocketCalculatorView()
        case .clock: MiniTimerView()
        case .terminal: MiniTerminalView()
        case .notes: MiniNotesView()
        case .music: MiniMusicView()
        case .find: FindFilesView()
        case .tasks: TaskManagerView()
        case .games: PocketGamesView()
        case .system: SystemPropertiesView()
        case .settings: MiniSettingsView()
        }
    }
}

private struct PanelTitle: View {
    let text: String
    var body: some View { Text(text).font(Win98.font(7, bold: true)).foregroundStyle(.black).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 3).frame(height: 13).background(Color(white: 0.86)) }
}

struct MiniFilesView: View {
    @EnvironmentObject private var bridge: WatchBridge
    private let items = [("folder", "My Documents"), ("folder", "CE_Cache"), ("folder", "Windows"), ("recycle", "Recycled"), ("document", "welcome.txt")]
    var body: some View {
        VStack(spacing: 0) {
            PanelTitle(text: "Address  C:\\")
            ScrollView {
                VStack(alignment: .leading, spacing: 1) {
                    ForEach(items, id: \.1) { icon, name in
                        Button { bridge.send(action: "files.open", payload: ["path": name]) } label: {
                            HStack(spacing: 3) { Image(icon).resizable().interpolation(.none).scaledToFit().frame(width: 12, height: 12); Text(name).font(Win98.font(7)).foregroundStyle(.black); Spacer() }.frame(height: 17).padding(.horizontal, 3)
                        }.buttonStyle(.plain)
                    }
                }
            }.background(.white)
            Text("5 object(s) · C:\\My Documents").font(Win98.font(6)).foregroundStyle(.black).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 3).frame(height: 12).inset98()
        }
    }
}

struct MiniCounterView: View {
    @State private var count = 0
    var body: some View {
        VStack(spacing: 4) {
            Text("COUNTER").font(Win98.font(7, bold: true))
            Text("\(count)").font(Win98.font(27, bold: true)).foregroundStyle(Win98.navy)
            HStack(spacing: 3) { WinButton(title: "−") { count -= 1 }; WinButton(title: "RESET") { count = 0 }; WinButton(title: "+") { count += 1 } }
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct MiniTimerView: View {
    @State private var remaining = 300
    @State private var running = false
    private let tick = Timer.publish(every: 1, on: .main, in: .common).autoconnect()
    var body: some View {
        VStack(spacing: 5) {
            Text(String(format: "%02d:%02d", remaining / 60, remaining % 60)).font(Win98.font(24, bold: true)).foregroundStyle(Win98.navy).monospacedDigit()
            HStack(spacing: 3) { WinButton(title: running ? "PAUSE" : "START") { running.toggle() }; WinButton(title: "+1") { remaining += 60 }; WinButton(title: "RESET") { remaining = 300; running = false } }
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
        .onReceive(tick) { _ in if running && remaining > 0 { remaining -= 1 } else if remaining == 0 { running = false } }
    }
}

struct MiniNotesView: View {
    @AppStorage("watchNote") private var note = "Notes from Panes CE..."
    var body: some View {
        VStack(spacing: 2) {
            PanelTitle(text: "File   Edit   Help")
            TextField("Note", text: $note, axis: .vertical).font(Win98.font(8)).foregroundStyle(.black).lineLimit(2...5).padding(3).background(.white).inset98()
            Text("\(note.count) chars").font(Win98.font(6)).foregroundStyle(.black).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 3)
        }
    }
}

struct MiniMusicView: View {
    @EnvironmentObject private var bridge: WatchBridge
    private let refresh = Timer.publish(every: 5, on: .main, in: .common).autoconnect()
    var body: some View {
        GeometryReader { proxy in
            let scale = min(proxy.size.width / 275, proxy.size.height / 116)
            ZStack(alignment: .topLeading) {
                WinBitmap(name: "main").frame(width: 275 * scale, height: 116 * scale)

                WinampSprite(sheet: "titlebar", sheetWidth: 344, sheetHeight: 87, sourceX: 27, sourceY: 0, sourceWidth: 275, sourceHeight: 14, scale: scale)
                    .position(x: 137.5 * scale, y: 7 * scale)

                WinampStateIndicator(playing: bridge.musicPlaying, scale: scale)
                    .position(x: (26 + 4.5) * scale, y: (28 + 4.5) * scale)

                HStack(spacing: 3 * scale) {
                    ForEach(0..<2, id: \.self) { _ in WinampSprite(sheet: "numbers", sheetWidth: 99, sheetHeight: 13, sourceX: 0, sourceY: 0, sourceWidth: 9, sourceHeight: 13, scale: scale) }
                    Spacer().frame(width: 3 * scale)
                    ForEach(2..<4, id: \.self) { _ in WinampSprite(sheet: "numbers", sheetWidth: 99, sheetHeight: 13, sourceX: 0, sourceY: 0, sourceWidth: 9, sourceHeight: 13, scale: scale) }
                }
                .position(x: 72 * scale, y: 32.5 * scale)

                WinampSprite(sheet: "monoster", sheetWidth: 58, sheetHeight: 24, sourceX: 0, sourceY: 0, sourceWidth: 29, sourceHeight: 12, scale: scale)
                    .position(x: 239.5 * scale, y: 47 * scale)
                WinampSprite(sheet: "volume", sheetWidth: 68, sheetHeight: 433, sourceX: 0, sourceY: 210, sourceWidth: 68, sourceHeight: 13, scale: scale)
                    .position(x: 141 * scale, y: 63.5 * scale)
                WinampSprite(sheet: "balance", sheetWidth: 68, sheetHeight: 433, sourceX: 9, sourceY: 210, sourceWidth: 38, sourceHeight: 13, scale: scale)
                    .position(x: 196 * scale, y: 63.5 * scale)
                WinampSprite(sheet: "posbar", sheetWidth: 307, sheetHeight: 10, sourceX: 0, sourceY: 0, sourceWidth: 248, sourceHeight: 10, scale: scale)
                    .position(x: 140 * scale, y: 77 * scale)
                WinampSprite(sheet: "posbar", sheetWidth: 307, sheetHeight: 10, sourceX: 248, sourceY: 0, sourceWidth: 29, sourceHeight: 10, scale: scale)
                    .position(x: 30.5 * scale, y: 77 * scale)

                Text(bridge.trackTitle.uppercased())
                    .font(.system(size: max(4, 6 * scale), weight: .bold, design: .monospaced))
                    .foregroundStyle(Color(red: 0.15, green: 0.95, blue: 0.22))
                    .lineLimit(1)
                    .frame(width: 150 * scale, alignment: .leading)
                    .position(x: (111 + 75) * scale, y: 30 * scale)

                WinampSpriteButton(sheet: "cbuttons", sourceX: 0, sourceY: 0, sourceWidth: 23, sourceHeight: 18, scale: scale) { bridge.send(action: "music.previous") }
                    .position(x: (16 + 11.5) * scale, y: (88 + 9) * scale)
                WinampSpriteButton(sheet: "cbuttons", sourceX: 23, sourceY: 0, sourceWidth: 23, sourceHeight: 18, scale: scale) { bridge.send(action: "music.play") }
                    .position(x: (39 + 11.5) * scale, y: (88 + 9) * scale)
                WinampSpriteButton(sheet: "cbuttons", sourceX: 46, sourceY: 0, sourceWidth: 23, sourceHeight: 18, scale: scale) { bridge.send(action: "music.pause") }
                    .position(x: (62 + 11.5) * scale, y: (88 + 9) * scale)
                WinampSpriteButton(sheet: "cbuttons", sourceX: 69, sourceY: 0, sourceWidth: 23, sourceHeight: 18, scale: scale) { bridge.send(action: "music.stop") }
                    .position(x: (85 + 11.5) * scale, y: (88 + 9) * scale)
                WinampSpriteButton(sheet: "cbuttons", sourceX: 92, sourceY: 0, sourceWidth: 22, sourceHeight: 18, scale: scale) { bridge.send(action: "music.next") }
                    .position(x: (108 + 11) * scale, y: (88 + 9) * scale)
            }
            .frame(width: 275 * scale, height: 116 * scale)
            .position(x: proxy.size.width / 2, y: proxy.size.height / 2)
        }
        .background(.black)
        .onAppear { bridge.refreshMusic() }
        .onReceive(refresh) { _ in bridge.refreshMusic() }
    }
}

private struct WinampStateIndicator: View {
    let playing: Bool
    let scale: CGFloat
    var body: some View {
        WinBitmap(name: "playpaus")
            .frame(width: 42 * scale, height: 9 * scale)
            .offset(x: playing ? 0 : -9 * scale)
            .frame(width: 9 * scale, height: 9 * scale, alignment: .leading)
            .clipped()
    }
}

private struct WinampSprite: View {
    let sheet: String
    let sheetWidth: CGFloat
    let sheetHeight: CGFloat
    let sourceX: CGFloat
    let sourceY: CGFloat
    let sourceWidth: CGFloat
    let sourceHeight: CGFloat
    let scale: CGFloat

    var body: some View {
        WinBitmap(name: sheet)
            .frame(width: sheetWidth * scale, height: sheetHeight * scale)
            .offset(x: -sourceX * scale, y: -sourceY * scale)
            .frame(width: sourceWidth * scale, height: sourceHeight * scale, alignment: .topLeading)
            .clipped()
    }
}

private struct WinampSpriteButton: View {
    let sheet: String
    let sourceX: CGFloat
    let sourceY: CGFloat
    let sourceWidth: CGFloat
    let sourceHeight: CGFloat
    let scale: CGFloat
    let action: () -> Void
    @State private var pressed = false

    var body: some View {
        WinBitmap(name: sheet)
            .frame(width: 136 * scale, height: 36 * scale)
            .offset(x: -sourceX * scale, y: -(sourceY + (pressed ? 18 : 0)) * scale)
            .frame(width: sourceWidth * scale, height: sourceHeight * scale, alignment: .topLeading)
            .clipped()
            .contentShape(Rectangle())
            .onTapGesture { action() }
            .onLongPressGesture(minimumDuration: 0, maximumDistance: 12, pressing: { pressed = $0 }, perform: {})
            .accessibilityAddTraits(.isButton)
    }
}

/// Lightweight technical demo inspired by the classic Windows Media Player
/// visualizations. Rendering is paused by default to avoid unnecessary battery use.
struct MiniVisualizersView: View {
    @State private var running = false
    @State private var mode = 0
    @State private var phase = 0.0
    private let tick = Timer.publish(every: 0.12, on: .main, in: .common).autoconnect()
    private let modeNames = ["BARS", "SCOPE", "RADIAL"]

    var body: some View {
        VStack(spacing: 2) {
            Canvas { context, size in
                let center = CGPoint(x: size.width / 2, y: size.height / 2)
                switch mode {
                case 1:
                    var path = Path()
                    for step in 0...32 {
                        let x = size.width * CGFloat(step) / 32
                        let wave = sin(Double(step) * 0.72 + phase) * 0.34
                        let y = center.y + CGFloat(wave) * size.height
                        if step == 0 {
                            path.move(to: CGPoint(x: x, y: y))
                        } else {
                            path.addLine(to: CGPoint(x: x, y: y))
                        }
                    }
                    context.stroke(path, with: .color(.green), lineWidth: 1.5)
                case 2:
                    for spoke in 0..<18 {
                        let angle = Double(spoke) / 18 * .pi * 2
                        let pulse = 0.45 + 0.22 * sin(phase + Double(spoke) * 0.63)
                        let inner: CGFloat = 7
                        let outer = min(size.width, size.height) * CGFloat(pulse)
                        var path = Path()
                        path.move(to: CGPoint(x: center.x + CGFloat(cos(angle)) * inner, y: center.y + CGFloat(sin(angle)) * inner))
                        path.addLine(to: CGPoint(x: center.x + CGFloat(cos(angle)) * outer, y: center.y + CGFloat(sin(angle)) * outer))
                        context.stroke(path, with: .color(spoke.isMultiple(of: 2) ? .cyan : .blue), lineWidth: 1.5)
                    }
                default:
                    let count = 14
                    let gap: CGFloat = 2
                    let width = max(2, (size.width - gap * CGFloat(count + 1)) / CGFloat(count))
                    for bar in 0..<count {
                        let energy = 0.18 + abs(sin(phase + Double(bar) * 0.58)) * 0.78
                        let height = size.height * CGFloat(energy)
                        let rect = CGRect(x: gap + CGFloat(bar) * (width + gap), y: size.height - height, width: width, height: height)
                        context.fill(Path(rect), with: .color(bar > 10 ? .yellow : .green))
                    }
                }
            }
            .background(Color.black)
            .inset98()

            HStack(spacing: 2) {
                WinButton(title: running ? "STOP" : "PLAY") { running.toggle() }
                WinButton(title: modeNames[mode]) { mode = (mode + 1) % modeNames.count }
            }
        }
        .padding(2)
        .onReceive(tick) { _ in
            guard running else { return }
            phase += 0.32
        }
    }
}

struct MiniCouncilView: View {
    @EnvironmentObject private var bridge: WatchBridge
    @State private var deciding = false
    var body: some View {
        VStack(spacing: 2) {
            ForEach([("PLEROMA", "ANALYSIS"), ("OUROBOROS", "ACTION"), ("SAMSARA", "RISK")], id: \.0) { name, role in
                HStack { Text(name).font(Win98.font(7, bold: true)).foregroundStyle(.white); Spacer(); Text(deciding ? "..." : role).font(Win98.font(5)).foregroundStyle(.white.opacity(0.8)) }.padding(.horizontal, 3).frame(height: 16).background(Win98.navy).raised()
            }
            Spacer(minLength: 1)
            WinButton(title: deciding ? "CONFERENCE..." : "START CONFERENCE") { deciding = true; bridge.send(action: "council.start") }
        }.padding(3)
    }
}

struct MiniGPTView: View {
    @EnvironmentObject private var bridge: WatchBridge
    @State private var draft = ""
    var body: some View {
        VStack(spacing: 2) {
            ScrollView { Text(bridge.lastReply.isEmpty ? "Hello. Mini GPT runs on your iPhone." : bridge.lastReply).font(Win98.font(7)).foregroundStyle(.black).frame(maxWidth: .infinity, alignment: .leading).padding(3) }.background(.white).inset98()
            HStack(spacing: 2) {
                TextField("Message", text: $draft).font(Win98.font(7)).foregroundStyle(.black).padding(.horizontal, 3).frame(height: 18).background(.white).inset98()
                WinButton(title: "SEND") { let message = draft; draft = ""; bridge.send(action: "gpt.prompt", payload: ["prompt": message]) }
            }
            Text(bridge.status).font(Win98.font(6, bold: true)).foregroundStyle(bridge.status == "PHONE ONLINE" ? .green : .red)
        }.padding(3)
    }
}

struct MiniTerminalView: View {
    @EnvironmentObject private var bridge: WatchBridge
    @State private var command = ""
    @State private var output = "Microsoft Windows CE 3.0\nC:\\>"
    var body: some View {
        VStack(spacing: 1) {
            ScrollView { Text(output).font(.system(size: 7, design: .monospaced)).foregroundStyle(Color(white: 0.78)).frame(maxWidth: .infinity, alignment: .leading).padding(3) }.background(.black).inset98()
            HStack(spacing: 2) {
                TextField("COMMAND", text: $command).font(.system(size: 7, design: .monospaced)).foregroundStyle(.green).padding(.horizontal, 3).frame(height: 18).background(.black)
                WinIconButton(glyph: .enter) { run() }
            }
        }.padding(2)
    }
    private func run() {
        let value = command.uppercased(); command = ""
        switch value {
        case "CLS": output = "C:\\>"
        case "VER": output += "\nPanes CE 1.0 (Build 126)\nC:\\>"
        case "DIR": output += "\nMYDOCU~1  <DIR>\nCE_CACHE   <DIR>\nWINDOWS    <DIR>\nWELCOME.TXT\nC:\\>"
        case "HELP": output += "\nDIR VER CLS PING SYSINFO REBOOT\nC:\\>"
        case "PING", "PING IPHONE": output += "\nPinging PANES98... \(bridge.status)\nC:\\>"
        case "SYSINFO": output += "\nPanes ARM CE\n32 MB RAM\nActiveSync: \(bridge.status)\nC:\\>"
        case "REBOOT": output += "\nReboot request queued.\nC:\\>"; bridge.send(action: "system.reboot")
        default: bridge.send(action: "terminal.command", payload: ["command": value]); output += "\nRequest sent to phone.\nC:\\>"
        }
    }
}

struct MiniSettingsView: View {
    @EnvironmentObject private var bridge: WatchBridge
    @AppStorage("classicSound") private var classicSound = true
    @AppStorage("ceTheme") private var ceTheme = "Standard CE"
    private let themes = ["Classic LCD", "Standard CE", "Pocket PC", "Matrix", "High Contrast"]
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("DESKTOP.CPL").font(Win98.font(7, bold: true)).foregroundStyle(.black)
            Picker("Theme", selection: $ceTheme) { ForEach(themes, id: \.self) { Text($0).tag($0) } }.font(Win98.font(7))
            Toggle("Classic sounds", isOn: $classicSound).font(Win98.font(7)).tint(Win98.navy)
            Text("ACTIVESYNC: \(bridge.status)").font(Win98.font(6, bold: true)).foregroundStyle(.black)
            WinButton(title: "PING IPHONE") { bridge.send(action: "ping") }
        }.padding(5).foregroundStyle(.black)
    }
}
