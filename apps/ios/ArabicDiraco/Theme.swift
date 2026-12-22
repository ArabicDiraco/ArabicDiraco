import SwiftUI

/// The website's tokens (`DESIGN.md`): near-black ink on white, grey fills, no blue-tinted greys.
extension Color {
    static let ink = Color(hex: 0x121417)
    static let bodyText = Color(hex: 0x1D2026)
    static let muted = Color(hex: 0x6B7079)
    static let fill = Color(hex: 0xF4F4F6)
    static let line = Color(hex: 0xEBECEF)
    static let palm = Color(hex: 0x4D74A4)
    static let up = Color(hex: 0x2E7D4F)
    static let down = Color(hex: 0xC62828)

    /// A colour set in the admin, such as #121417; ink when it can't be read.
    init(hexText: String) {
        self.init(hex: UInt32(hexText.dropFirst(), radix: 16) ?? 0x121417)
    }

    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}

extension Font {
    /// Headings, in the site's Plus Jakarta Sans. Scales with the reader's text size.
    static func heading(_ size: CGFloat, relativeTo style: Font.TextStyle = .title2) -> Font {
        .custom("PlusJakartaSans-ExtraBold", size: size, relativeTo: style)
    }

    static func subheading(_ size: CGFloat, relativeTo style: Font.TextStyle = .headline) -> Font {
        .custom("PlusJakartaSans-SemiBold", size: size, relativeTo: style)
    }
}

/// Text, cards and controls all start on this line.
let gutter: CGFloat = 20
