import SwiftUI
import AVFoundation
import WatchKit

struct PocketTodayView: View {
    @EnvironmentObject private var bridge: WatchBridge
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            VStack(spacing: 3) {
                HStack {
                    Text(context.date, style: .time).font(Win98.font(21, bold: true)).foregroundStyle(Win98.navy)
                    Spacer()
                    WinBitmap(name: "start").scaledToFit().frame(width: 20, height: 20)
                }
                Text(context.date, format: .dateTime.weekday(.wide).month(.abbreviated).day())
                    .font(Win98.font(8, bold: true)).frame(maxWidth: .infinity, alignment: .leading)
                Divider().background(Win98.shadow)
                HStack { Text("ActiveSync").font(Win98.font(7, bold: true)); Spacer(); Text(bridge.status).font(Win98.font(6)).foregroundStyle(bridge.status.contains("ONLINE") ? .green : .red) }
                HStack { Text("Partner").font(Win98.font(7)); Spacer(); Text("PANES98 PLUS!").font(Win98.font(6, bold: true)) }
                HStack { Text("Storage").font(Win98.font(7)); Spacer(); Text("CE_Cache ready").font(Win98.font(6)) }
                Spacer(minLength: 0)
                WinButton(title: "SYNC NOW") { bridge.send(action: "sync.now") }
            }.padding(5).foregroundStyle(.black)
        }
    }
}

struct PocketOutlookView: View {
    @AppStorage("ceTaskOne") private var taskOne = false
    @AppStorage("ceTaskTwo") private var taskTwo = false
    @State private var page = 0
    var body: some View {
        VStack(spacing: 2) {
            Picker("Pocket Outlook", selection: $page) {
                Text("CAL").tag(0); Text("TASKS").tag(1); Text("INBOX").tag(2)
            }.labelsHidden().font(Win98.font(6))
            if page == 0 {
                VStack(spacing: 2) {
                    Text(Date(), format: .dateTime.weekday(.wide).month(.wide).day()).font(Win98.font(9, bold: true)).foregroundStyle(Win98.navy)
                    CalendarGrid()
                    Text("No appointments today").font(Win98.font(6)).frame(maxWidth: .infinity, alignment: .leading)
                }
            } else if page == 1 {
                Toggle("Sync Panes CE", isOn: $taskOne).font(Win98.font(7)).tint(Win98.navy)
                Toggle("Review CE_Cache", isOn: $taskTwo).font(Win98.font(7)).tint(Win98.navy)
                Spacer()
            } else {
                Text("Inbox synchronized").font(Win98.font(7, bold: true))
                Text("Connect to Panes98 Plus! to receive system notices.").font(Win98.font(6)).frame(maxWidth: .infinity, alignment: .leading)
                Spacer()
            }
        }.padding(3).foregroundStyle(.black)
    }
}

private struct CalendarGrid: View {
    private let columns = Array(repeating: GridItem(.flexible(), spacing: 1), count: 7)
    private var day: Int { Calendar.current.component(.day, from: Date()) }
    var body: some View {
        LazyVGrid(columns: columns, spacing: 1) {
            ForEach(["S","M","T","W","T","F","S"], id: \.self) { Text($0).font(Win98.font(5, bold: true)) }
            ForEach(1...28, id: \.self) { value in
                Text("\(value)").font(Win98.font(6, bold: value == day)).foregroundStyle(value == day ? .white : .black)
                    .frame(maxWidth: .infinity, minHeight: 10).background(value == day ? Win98.navy : .clear)
            }
        }.padding(2).background(.white).inset98()
    }
}

@MainActor final class CERecorder: NSObject, ObservableObject, AVAudioRecorderDelegate {
    @Published var recording = false
    @Published var elapsed = 0
    @Published var message = "READY"
    private var recorder: AVAudioRecorder?
    private var timer: Timer?

    func toggle() { recording ? stop() : start() }
    private func start() {
        let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("CE_VoiceNote.m4a")
        let settings: [String: Any] = [AVFormatIDKey: Int(kAudioFormatMPEG4AAC), AVSampleRateKey: 12_000, AVNumberOfChannelsKey: 1, AVEncoderAudioQualityKey: AVAudioQuality.medium.rawValue]
        do {
            recorder = try AVAudioRecorder(url: url, settings: settings)
            recorder?.delegate = self
            recorder?.record()
            recording = true; elapsed = 0; message = "RECORDING"
            timer = .scheduledTimer(timeInterval: 1, target: self, selector: #selector(tick), userInfo: nil, repeats: true)
            WKInterfaceDevice.current().play(.start)
        } catch { message = "MIC ERROR" }
    }
    private func stop() {
        recorder?.stop(); timer?.invalidate(); timer = nil; recording = false; message = "SAVED IN MY DOCUMENTS"
        WKInterfaceDevice.current().play(.stop)
    }
    @objc private func tick() { elapsed += 1 }
}

struct VoiceRecorderView: View {
    @StateObject private var recorder = CERecorder()
    var body: some View {
        VStack(spacing: 4) {
            PanelTitleCE(text: "VOICE RECORDER")
            HStack(alignment: .bottom, spacing: 2) {
                ForEach(0..<12, id: \.self) { index in
                    Rectangle().fill(recorder.recording ? (index > 9 ? Color.red : Color.green) : Win98.mid)
                        .frame(width: 5, height: recorder.recording ? CGFloat(5 + ((index * 7 + recorder.elapsed * 3) % 24)) : 5)
                }
            }.frame(maxWidth: .infinity, minHeight: 32).background(.black).inset98()
            Text(String(format: "%02d:%02d", recorder.elapsed / 60, recorder.elapsed % 60)).font(Win98.font(14, bold: true)).foregroundStyle(Win98.navy)
            Text(recorder.message).font(Win98.font(5, bold: true)).lineLimit(1)
            WinButton(title: recorder.recording ? "STOP" : "REC") { recorder.toggle() }
        }.padding(3).foregroundStyle(.black)
    }
}

struct PocketCalculatorView: View {
    @State private var display = "0"
    @State private var stored: Double?
    @State private var operation = ""
    private let keys = ["7","8","9","÷","4","5","6","×","1","2","3","−","C","0","=","+"]
    var body: some View {
        VStack(spacing: 2) {
            Text(display).font(Win98.font(14, bold: true)).foregroundStyle(.black).lineLimit(1).frame(maxWidth: .infinity, alignment: .trailing).padding(3).background(.white).inset98()
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 2), count: 4), spacing: 2) {
                ForEach(keys, id: \.self) { key in WinButton(title: key) { press(key) } }
            }
        }.padding(3)
    }
    private func press(_ key: String) {
        if let number = Int(key) { display = display == "0" ? "\(number)" : display + "\(number)"; return }
        if key == "C" { display = "0"; stored = nil; operation = ""; return }
        if key == "=" { calculate(); return }
        stored = Double(display); operation = key; display = "0"
    }
    private func calculate() {
        guard let left = stored, let right = Double(display) else { return }
        let result: Double = operation == "+" ? left + right : operation == "−" ? left - right : operation == "×" ? left * right : right == 0 ? 0 : left / right
        display = result.rounded() == result ? String(Int(result)) : String(format: "%.2f", result)
        stored = nil; operation = ""
    }
}

struct FindFilesView: View {
    @State private var query = ""
    private let files = ["welcome.txt", "CE_Cache", "Voice Notes", "My Documents", "system.log"]
    var body: some View {
        VStack(spacing: 2) {
            TextField("Named:", text: $query).font(Win98.font(7)).foregroundStyle(.black).padding(3).background(.white).inset98()
            ScrollView {
                ForEach(files.filter { query.isEmpty || $0.localizedCaseInsensitiveContains(query) }, id: \.self) { item in
                    HStack { WinBitmap(name: item.contains(".") ? "document" : "folder").scaledToFit().frame(width: 12, height: 12); Text(item).font(Win98.font(7)); Spacer() }.frame(height: 17)
                }
            }.padding(2).background(.white).inset98()
        }.padding(3).foregroundStyle(.black)
    }
}

struct TaskManagerView: View {
    @EnvironmentObject private var bridge: WatchBridge
    @State private var selected = "WINAMP.EXE"
    private let processes = ["SHELL.EXE", "ACTSYNC.EXE", "WINAMP.EXE", "PANES98.EXE"]
    var body: some View {
        VStack(spacing: 2) {
            PanelTitleCE(text: "RUNNING PROGRAMS")
            ForEach(processes, id: \.self) { process in
                Button { selected = process } label: {
                    HStack { Text(process).font(Win98.font(7, bold: true)); Spacer(); Text(process == "SHELL.EXE" ? "8%" : "2%").font(Win98.font(6)) }
                        .padding(.horizontal, 3).frame(height: 16).foregroundStyle(selected == process ? .white : .black).background(selected == process ? Win98.navy : .white)
                }.buttonStyle(.plain)
            }
            HStack { WinButton(title: "REFRESH") { bridge.send(action: "task.refresh") }; WinButton(title: "END TASK") { bridge.send(action: "task.end", payload: ["process": selected]) } }
        }.padding(3)
    }
}

struct PocketGamesView: View {
    @State private var score = 0
    @State private var cells = Array(repeating: false, count: 16)
    var body: some View {
        VStack(spacing: 3) {
            HStack { Text("JAWBREAKER CE").font(Win98.font(7, bold: true)); Spacer(); Text("SCORE \(score)").font(Win98.font(6, bold: true)) }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 2), count: 4), spacing: 2) {
                ForEach(cells.indices, id: \.self) { index in
                    Button { cells[index].toggle(); score += cells[index] ? 10 : -10; WKInterfaceDevice.current().play(.click) } label: {
                        Circle().fill(cells[index] ? Color.yellow : [Color.blue, .green, .red, .purple][index % 4]).overlay(Circle().stroke(.white, lineWidth: 1)).frame(height: 20)
                    }.buttonStyle(.plain)
                }
            }.padding(3).background(.black).inset98()
            WinButton(title: "NEW GAME") { cells = Array(repeating: false, count: 16); score = 0 }
        }.padding(3).foregroundStyle(.black)
    }
}

struct SystemPropertiesView: View {
    @EnvironmentObject private var bridge: WatchBridge
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack { WinBitmap(name: "system").scaledToFit().frame(width: 26, height: 26); Text("Microsoft\nWindows CE").font(Win98.font(9, bold: true)).foregroundStyle(Win98.navy) }
            Text("Panes CE 1.0 (Build 126)").font(Win98.font(7, bold: true))
            Text("Processor: Panes ARM CE").font(Win98.font(7))
            Text("Memory: 32,768 KB (virtual)").font(Win98.font(7))
            Text("Partner PC: PANES98").font(Win98.font(7))
            Text("ActiveSync: \(bridge.status)").font(Win98.font(6, bold: true))
            Spacer(minLength: 0)
            WinButton(title: "MEMORY") { bridge.send(action: "system.memory") }
        }.padding(5).foregroundStyle(.black)
    }
}

private struct PanelTitleCE: View {
    let text: String
    var body: some View { Text(text).font(Win98.font(7, bold: true)).foregroundStyle(.black).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 3).frame(height: 13).background(Color(white: 0.86)) }
}
