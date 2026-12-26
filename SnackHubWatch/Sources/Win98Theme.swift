import SwiftUI
import UIKit
import WatchKit

/// Loads original bitmap resources copied directly into the watch bundle.
/// SwiftUI's `Image(name)` only searches the asset catalog on watchOS, which
/// made loose Winamp/Windows PNGs appear missing on the physical watch.
struct WinBitmap: View {
    let name: String

    var body: some View {
        Group {
            if let image = Self.image(named: name) {
                Image(uiImage: image).resizable().interpolation(.none)
            } else {
                Image(name).resizable().interpolation(.none)
            }
        }
    }

    private static func image(named name: String) -> UIImage? {
        guard let url = Bundle.main.url(forResource: name, withExtension: "png") else { return nil }
        return UIImage(contentsOfFile: url.path)
    }
}

enum Win98 {
    private static var selectedTheme: String { UserDefaults.standard.string(forKey: "ceTheme") ?? "Standard CE" }
    static var desktop: Color {
        switch selectedTheme {
        case "Classic LCD": Color(red: 0.49, green: 0.55, blue: 0.43)
        case "Pocket PC": Color(red: 0.22, green: 0.56, blue: 0.83)
        case "Matrix": .black
        case "High Contrast": Color(red: 0.16, green: 0.08, blue: 0.24)
        default: Color(red: 0.17, green: 0.36, blue: 0.56)
        }
    }
    static var surface: Color { selectedTheme == "Classic LCD" ? Color(red: 0.68, green: 0.72, blue: 0.61) : Color(red: 0.75, green: 0.75, blue: 0.75) }
    static var navy: Color { selectedTheme == "Matrix" ? Color(red: 0, green: 0.28, blue: 0) : Color(red: 0, green: 0, blue: 0.50) }
    static let shadow = Color(red: 0.25, green: 0.25, blue: 0.25)
    static let mid = Color(red: 0.50, green: 0.50, blue: 0.50)
    static let white = Color.white
    static let black = Color.black

    static func font(_ size: CGFloat, bold: Bool = false) -> Font {
        .custom(bold ? "MSW98UI-Bold" : "MSW98UI-Regular", size: size)
    }
}

struct RaisedModifier: ViewModifier {
    var pressed = false
    func body(content: Content) -> some View {
        content
            .background(Win98.surface)
            .overlay(alignment: .top) { Rectangle().fill(pressed ? Win98.shadow : Win98.white).frame(height: 1) }
            .overlay(alignment: .leading) { Rectangle().fill(pressed ? Win98.shadow : Win98.white).frame(width: 1) }
            .overlay(alignment: .bottom) { Rectangle().fill(pressed ? Win98.white : Win98.shadow).frame(height: 1) }
            .overlay(alignment: .trailing) { Rectangle().fill(pressed ? Win98.white : Win98.shadow).frame(width: 1) }
    }
}

struct InsetModifier: ViewModifier {
    func body(content: Content) -> some View {
        content
            .overlay(alignment: .top) { Rectangle().fill(Win98.shadow).frame(height: 1) }
            .overlay(alignment: .leading) { Rectangle().fill(Win98.shadow).frame(width: 1) }
            .overlay(alignment: .bottom) { Rectangle().fill(Win98.white).frame(height: 1) }
            .overlay(alignment: .trailing) { Rectangle().fill(Win98.white).frame(width: 1) }
    }
}

extension View {
    func raised(_ pressed: Bool = false) -> some View { modifier(RaisedModifier(pressed: pressed)) }
    func inset98() -> some View { modifier(InsetModifier()) }
}

struct WinButton: View {
    let title: String
    var action: () -> Void
    @State private var pressed = false

    var body: some View {
        Text(title)
            .font(Win98.font(8, bold: true))
            .foregroundStyle(Win98.black)
            .frame(minWidth: 18, minHeight: 16)
            .padding(.horizontal, 2)
            .raised(pressed)
            .scaleEffect(pressed ? 0.98 : 1)
            .onTapGesture { WKInterfaceDevice.current().play(.click); action() }
            .onLongPressGesture(minimumDuration: 0, maximumDistance: 12, pressing: { pressed = $0 }, perform: {})
    }
}

enum WinGlyph {
    case start, previous, next, play, pause, minimize, maximize, restore, close, resize, enter
}

/// Pixel-like controls drawn with SwiftUI geometry so watchOS never substitutes emoji.
struct WinGlyphView: View {
    let glyph: WinGlyph

    var body: some View {
        Canvas { context, size in
            let color = Color.black
            let rect = CGRect(origin: .zero, size: size)
            func fill(_ path: Path) { context.fill(path, with: .color(color)) }
            func box(_ value: CGRect) { fill(Path(value)) }

            switch glyph {
            case .start:
                let gap: CGFloat = 1
                let cell = (min(size.width, size.height) - gap) / 2
                for row in 0..<2 { for column in 0..<2 {
                    box(CGRect(x: CGFloat(column) * (cell + gap), y: CGFloat(row) * (cell + gap), width: cell, height: cell))
                }}
            case .previous, .next:
                let points = glyph == .previous
                    ? [CGPoint(x: size.width, y: 0), CGPoint(x: 2, y: size.height / 2), CGPoint(x: size.width, y: size.height)]
                    : [CGPoint(x: 0, y: 0), CGPoint(x: size.width - 2, y: size.height / 2), CGPoint(x: 0, y: size.height)]
                var path = Path(); path.move(to: points[0]); path.addLine(to: points[1]); path.addLine(to: points[2]); path.closeSubpath(); fill(path)
                let x: CGFloat = glyph == .previous ? 0 : size.width - 2
                box(CGRect(x: x, y: 0, width: 2, height: size.height))
            case .play:
                var path = Path(); path.move(to: .zero); path.addLine(to: CGPoint(x: size.width, y: size.height / 2)); path.addLine(to: CGPoint(x: 0, y: size.height)); path.closeSubpath(); fill(path)
            case .pause:
                box(CGRect(x: 0, y: 0, width: 3, height: size.height)); box(CGRect(x: size.width - 3, y: 0, width: 3, height: size.height))
            case .minimize:
                box(CGRect(x: 1, y: size.height - 2, width: size.width - 2, height: 2))
            case .maximize:
                context.stroke(Path(rect.insetBy(dx: 1, dy: 1)), with: .color(color), lineWidth: 1); box(CGRect(x: 1, y: 1, width: size.width - 2, height: 2))
            case .restore:
                context.stroke(Path(CGRect(x: 3, y: 0, width: size.width - 3, height: size.height - 3)), with: .color(color), lineWidth: 1)
                context.stroke(Path(CGRect(x: 0, y: 3, width: size.width - 3, height: size.height - 3)), with: .color(color), lineWidth: 1)
            case .close:
                var first = Path(); first.move(to: .zero); first.addLine(to: CGPoint(x: size.width, y: size.height)); context.stroke(first, with: .color(color), lineWidth: 2)
                var second = Path(); second.move(to: CGPoint(x: size.width, y: 0)); second.addLine(to: CGPoint(x: 0, y: size.height)); context.stroke(second, with: .color(color), lineWidth: 2)
            case .resize:
                for offset in stride(from: CGFloat(0), through: min(size.width, size.height) - 2, by: 3) {
                    var line = Path(); line.move(to: CGPoint(x: size.width - offset, y: size.height)); line.addLine(to: CGPoint(x: size.width, y: size.height - offset)); context.stroke(line, with: .color(color), lineWidth: 1)
                }
            case .enter:
                var path = Path(); path.move(to: CGPoint(x: size.width, y: 0)); path.addLine(to: CGPoint(x: size.width, y: size.height / 2)); path.addLine(to: CGPoint(x: 2, y: size.height / 2)); context.stroke(path, with: .color(color), lineWidth: 1.5)
                var arrow = Path(); arrow.move(to: CGPoint(x: 4, y: 1)); arrow.addLine(to: CGPoint(x: 0, y: size.height / 2)); arrow.addLine(to: CGPoint(x: 4, y: size.height - 1)); fill(arrow)
            }
        }
    }
}

struct WinIconButton: View {
    let glyph: WinGlyph
    var size: CGFloat = 16
    var action: () -> Void
    @State private var pressed = false

    var body: some View {
        WinGlyphView(glyph: glyph)
            .frame(width: max(7, size - 8), height: max(7, size - 8))
            .frame(width: size, height: size)
            .raised(pressed)
            .contentShape(Rectangle())
            .onTapGesture { WKInterfaceDevice.current().play(.click); action() }
            .onLongPressGesture(minimumDuration: 0, maximumDistance: 12, pressing: { pressed = $0 }, perform: {})
            .accessibilityAddTraits(.isButton)
    }
}

