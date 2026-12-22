import SwiftUI

/// Diraco Pay is its own app, with its own navy look. This screen explains it and sends people to the App Store.
/// It never shows an amount as if it were real: the example screens say what they are.
struct PayView: View {
    @Environment(AppSettings.self) private var settings
    @Environment(\.openURL) private var openURL

    private let features: [(icon: String, title: LocalizedStringKey, text: LocalizedStringKey)] = [
        ("square.stack.3d.up", "Accounts", "Dirham, euro, dollar and pound, each on its own account."),
        ("creditcard", "Cards", "Physical and virtual cards. Freeze one with a tap."),
        ("paperplane", "Transfers", "Send to a contact or abroad. You see the rate and the fee first."),
        ("qrcode", "Get paid", "Share a payment link, or let someone scan your code."),
        ("wallet.pass", "Wallet", "Your cards and currencies in one place."),
        ("faceid", "Security", "Face ID for sensitive steps, and a list of every login.")
    ]
    private let screens: [(name: String, title: LocalizedStringKey)] = [
        ("cards", "Cards"), ("payments", "Payments"), ("send-abroad", "Send abroad"), ("receive-money", "Get paid"), ("security", "Security")
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 48) {
                VStack(alignment: .leading, spacing: Space.xl) {
                    PayCard().padding(.vertical, Space.s)
                    VStack(alignment: .leading, spacing: Space.m) {
                        Text("Diraco Pay").textStyle(.label).foregroundStyle(Color.paySky)
                        Text("Accounts, cards and transfers in one app.").textStyle(.title).foregroundStyle(.white)
                            .accessibilityAddTraits(.isHeader)
                        Text("Diraco Pay is a separate app. You log in there, and your money and cards stay there.")
                            .textStyle(.text)
                            .foregroundStyle(Color.payText)
                    }
                }
                .padding(.horizontal, gutter)
                VStack(spacing: 0) {
                    ForEach(features, id: \.icon) { feature in
                        HStack(alignment: .top, spacing: Space.l) {
                            Image(systemName: feature.icon).font(.system(size: 20)).foregroundStyle(Color.paySky).frame(width: 28, height: 24)
                                .accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(feature.title).textStyle(.row).foregroundStyle(.white)
                                Text(feature.text).textStyle(.text).foregroundStyle(Color.payText)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.vertical, Space.l)
                        .overlay(alignment: .top) { Color.white.opacity(0.1).frame(height: 1) }
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(.horizontal, gutter)
                examples
            }
            .padding(.top, Space.s)
            .padding(.bottom, Space.xxl)
        }
        .background(Color.payNavy)
        .safeAreaInset(edge: .bottom, spacing: 0) { install }
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Color.payNavy, for: .navigationBar)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { ShareLink(item: API.page("/Banking"), subject: Text("Diraco Pay")) } }
    }

    private var examples: some View {
        VStack(alignment: .leading, spacing: Space.l) {
            VStack(alignment: .leading, spacing: Space.xs) {
                Text("A look inside").textStyle(.section).foregroundStyle(.white).accessibilityAddTraits(.isHeader)
                Text("Example screens. The names and amounts are made up.").textStyle(.meta).foregroundStyle(Color.payText)
            }
            .padding(.horizontal, gutter)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: Space.l) {
                    ForEach(screens, id: \.name) { screen in
                        VStack(spacing: Space.m) {
                            WebImage(url: API.page("/banking/app/\(screen.name).webp"), size: 440, mode: .fit) { _ in
                                Color.white.opacity(0.06)
                            }
                            .frame(width: 200, height: 433)
                            .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                            Text(screen.title).textStyle(.label).foregroundStyle(.white)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.viewAligned)
            .contentMargins(.horizontal, gutter, for: .scrollContent)
        }
    }

    /// Always in reach at the bottom.
    private var install: some View {
        Group {
            if let text = settings.config.payAppUrl, let url = URL(string: text) {
                Button { openURL(url) } label: {
                    Label("Install from the App Store", systemImage: "arrow.down.app").frame(maxWidth: .infinity)
                }
                .buttonStyle(PayButton())
            } else {
                Text("Coming soon to the App Store")
                    .textStyle(.label)
                    .foregroundStyle(Color.payText)
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .overlay(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous).stroke(.white.opacity(0.2)))
            }
        }
        .padding(.horizontal, gutter)
        .padding(.vertical, Space.m)
        .background(Color.payNavy)
        .overlay(alignment: .top) { Color.white.opacity(0.1).frame(height: 1) }
    }
}

extension Color {
    static let payNavy = Color(hex: 0x0B1D2C)
    static let payCard = Color(hex: 0x12314A)
    static let paySky = Color(hex: 0x7DB6EA)
    static let payText = Color(hex: 0xA9B8C6)
}

private struct PayButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .textStyle(.label)
            .foregroundStyle(Color.payNavy)
            .frame(minHeight: 50)
            .background(.white, in: RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
            .opacity(configuration.isPressed ? 0.8 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

/// The card as a drawing: no number, no name, no balance.
struct PayCard: View {
    var body: some View {
        ZStack(alignment: .topLeading) {
            Color.payCard
            Wings().environment(\.layoutDirection, .leftToRight)
            Text(verbatim: "Diraco Pay")
                .textStyle(.section, arabic: false)
                .foregroundStyle(.white)
                .padding(Space.xl)
        }
        .aspectRatio(1.586, contentMode: .fit)
        .clipShape(RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Radius.large, style: .continuous).stroke(.white.opacity(0.14)))
        .accessibilityHidden(true)
    }
}

/// The feathers of the logo's wing, in its colours.
private struct Wings: View {
    private let feathers: [(start: CGFloat, top: CGFloat, color: UInt32)] = [
        (0.36, 0.86, 0xFEC9B1), (0.50, 0.66, 0xB8B7D8), (0.66, 0.44, 0x75A5DE), (0.82, 0.20, 0x198FDB)
    ]

    var body: some View {
        Canvas { context, size in
            for feather in feathers {
                var path = Path()
                path.move(to: CGPoint(x: size.width * feather.start, y: size.height))
                path.addLine(to: CGPoint(x: size.width * (feather.start + 0.07), y: size.height * (feather.top + 0.1)))
                path.addLine(to: CGPoint(x: size.width * (feather.start + 0.22), y: size.height * feather.top))
                path.addLine(to: CGPoint(x: size.width * (feather.start + 0.22), y: size.height))
                path.closeSubpath()
                context.fill(path, with: .color(Color(hex: feather.color)))
            }
        }
    }
}
