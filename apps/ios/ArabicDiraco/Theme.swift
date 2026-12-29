import SwiftUI

// The app's design system. `apps/ios/DESIGN.md` explains it; screens use these names and no loose numbers.

// MARK: Colours

extension Color {
    /// Headings, prices, icons, primary buttons.
    static let ink = Color(light: 0x121417, dark: 0xF2F3F5)
    static let bodyText = Color(light: 0x23262C, dark: 0xD6D9DE)
    static let muted = Color(light: 0x6B7079, dark: 0x9599A2)
    /// Behind everything.
    static let paper = Color(light: 0xFFFFFF, dark: 0x0B0C0E)
    /// Controls and pictures that are loading. Not for grouping content: use space or a line for that.
    static let fill = Color(light: 0xF4F4F6, dark: 0x1B1D21)
    static let line = Color(light: 0xE6E7EB, dark: 0x26292E)
    /// Links and section names.
    static let palm = Color(light: 0x4D74A4, dark: 0x8DB2DC)
    static let up = Color(light: 0x2E7D4F, dark: 0x4FC58C)
    static let down = Color(light: 0xC62828, dark: 0xFF7069)
    /// Text on a primary button.
    static let onAccent = Color(light: 0xFFFFFF, dark: 0x0B0C0E)

    init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { UIColor(hex: $0.userInterfaceStyle == .dark ? dark : light) })
    }

    init(hex: UInt32) { self.init(uiColor: UIColor(hex: hex)) }

    /// The colour set in the admin, such as #0b5fa5. It is made for white text on it, so in the dark it gets lighter.
    static func accent(_ text: String) -> Color {
        guard let hex = UInt32(text.dropFirst(), radix: 16), hex != 0x121417 else { return .ink }
        // In small steps: as one expression it takes the compiler too long and the build stops.
        func lighter(_ shift: UInt32) -> UInt32 {
            let channel: UInt32 = (hex >> shift) & 0xFF
            let mixed: UInt32 = (channel * 45 + 255 * 55) / 100
            return mixed << shift
        }
        return Color(light: hex, dark: lighter(16) | lighter(8) | lighter(0))
    }
}

private extension UIColor {
    convenience init(hex: UInt32) {
        self.init(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: 1
        )
    }
}

/// The three colours of the wing in the logo, soft, gone before the content starts.
private struct Sky: View {
    @Environment(\.colorSchemeContrast) private var contrast

    var body: some View {
        ZStack(alignment: .top) {
            Color.paper
            if contrast != .increased {
                LinearGradient(
                    colors: [Color(light: 0xCFE3F8, dark: 0x16304A), Color(light: 0xE2DFF4, dark: 0x232240), Color(light: 0xFDE3D6, dark: 0x38231F)],
                    startPoint: .leading,
                    endPoint: .trailing
                )
                .frame(height: 260)
                .mask { LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom) }
            }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

// MARK: Measures

/// Text, cards and controls all start on this line.
let gutter: CGFloat = 20

enum Space {
    static let xs: CGFloat = 4
    static let s: CGFloat = 8
    static let m: CGFloat = 12
    static let l: CGFloat = 16
    static let xl: CGFloat = 24
    static let xxl: CGFloat = 40
}

enum Radius {
    /// Small pictures.
    static let small: CGFloat = 8
    /// Buttons, fields, large pictures.
    static let medium: CGFloat = 12
    /// Panels.
    static let large: CGFloat = 18
}

// MARK: Type

/// Every text style of the app. All of them grow with the reader's text size.
enum TypeStyle {
    /// A price or a headline that has the screen to itself.
    case display
    /// The headline of a story or screen.
    case title
    /// The heading of a part of a screen.
    case section
    /// Headline in a list.
    case row
    /// Buttons, tabs and names.
    case label
    /// Section names above a headline.
    case eyebrow
    /// The paragraph under a headline.
    case lead
    /// The text of a story.
    case reading
    /// Ordinary text.
    case text
    /// Sources, dates and other small print.
    case meta

    fileprivate func font(arabic: Bool) -> Font {
        let heavy = arabic ? "IBMPlexSansArabic-Bold" : "PlusJakartaSans-ExtraBold"
        let strong = arabic ? "IBMPlexSansArabic-Bold" : "PlusJakartaSans-SemiBold"
        switch self {
        case .display: return .custom(heavy, size: 36, relativeTo: .largeTitle)
        case .title: return .custom(heavy, size: 28, relativeTo: .title)
        case .section: return .custom(heavy, size: 21, relativeTo: .title2)
        case .row: return .custom(strong, size: 17, relativeTo: .headline)
        case .label: return .custom(strong, size: 15, relativeTo: .subheadline)
        case .eyebrow: return .custom(strong, size: 13, relativeTo: .footnote)
        case .lead: return .system(.title3)
        // New York is made for long reading; it has no Arabic, so Arabic stays in San Francisco.
        case .reading: return .system(.title3, design: arabic ? .default : .serif)
        case .text: return .system(.subheadline)
        case .meta: return .system(.footnote)
        }
    }

    /// Large Latin headings are set a little tighter. Arabic letters join, so they never are.
    fileprivate var tracking: CGFloat {
        switch self {
        case .display: -0.8
        case .title: -0.5
        case .section: -0.3
        default: 0
        }
    }

    fileprivate func leading(arabic: Bool) -> CGFloat {
        switch self {
        case .reading: arabic ? 10 : 7
        case .lead: arabic ? 7 : 4
        case .text: 3
        case .title, .row: arabic ? 4 : 1
        default: 0
        }
    }
}

extension View {
    func textStyle(_ style: TypeStyle, arabic: Bool = isArabicApp) -> some View {
        font(style.font(arabic: arabic))
            .tracking(arabic ? 0 : style.tracking)
            .lineSpacing(style.leading(arabic: arabic))
    }

    /// For content in its own language: an Arabic story reads from right to left in an English app, and the other way round.
    func reads(_ arabic: Bool) -> some View {
        environment(\.layoutDirection, arabic ? .rightToLeft : .leftToRight)
    }

    /// Pages, behind the content.
    func paper() -> some View { background(Color.paper) }

    /// The page with a morning sky at the top: the first screens of a tab and of the wallet. Not under a photo.
    func sky() -> some View { background { Sky() } }
}

extension String {
    /// Mostly Arabic letters, going by the start of the text.
    var isArabic: Bool {
        var arabic = 0
        var other = 0
        for letter in unicodeScalars.prefix(120) where letter.properties.isAlphabetic {
            if (0x0600...0x08FF).contains(letter.value) || (0xFB50...0xFEFF).contains(letter.value) { arabic += 1 } else { other += 1 }
        }
        return arabic > other
    }

    /// A name from the admin or the website in the app's language, when the app knows it. Otherwise as it is.
    var translated: String { Bundle.main.localizedString(forKey: self, value: self, table: nil) }
}

// MARK: Buttons

/// The one main action of a screen.
struct PrimaryButton: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .textStyle(.label)
            .foregroundStyle(Color.onAccent)
            .padding(.horizontal, Space.xl)
            .frame(minHeight: 50)
            .background(.tint, in: RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
            .opacity(isEnabled ? 1 : 0.5)
            .pressed(configuration.isPressed)
    }
}

struct SecondaryButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .textStyle(.label)
            .foregroundStyle(Color.ink)
            .padding(.horizontal, Space.xl)
            .frame(minHeight: 50)
            .background(Color.fill, in: RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
            .pressed(configuration.isPressed)
    }
}

/// Rows and pictures that open something.
struct RowButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(Rectangle())
            .opacity(configuration.isPressed ? 0.55 : 1)
            .animation(.easeOut(duration: configuration.isPressed ? 0.05 : 0.25), value: configuration.isPressed)
    }
}

private extension View {
    func pressed(_ isPressed: Bool) -> some View {
        scaleEffect(isPressed ? 0.98 : 1)
            .opacity(isPressed ? 0.85 : 1)
            .animation(.easeOut(duration: 0.15), value: isPressed)
    }
}
