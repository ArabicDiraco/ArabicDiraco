import SwiftUI

/// The account and the rest of Diraco, under headings. The services are set in the admin; most open on the website.
struct MoreView: View {
    let title: String
    @Environment(AppSettings.self) private var settings
    @Environment(Account.self) private var account
    @Environment(Wallet.self) private var wallet
    @AppStorage("appearance") private var appearance = Appearance.system
    @Environment(\.openURL) private var openURL
    @State private var showsAccount = false
    @State private var diro = DiroShortcut()
    @State private var webPage: WebPage?

    var body: some View {
        let services = settings.config.tiles.filter { $0.visible && AppStoreVersion.allows($0, payAppUrl: settings.config.payAppUrl) }
        let pay = services.first { Place(path: $0.href) == .pay }
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 32) {
                    accountRow
                    if let pay { PathLink(href: pay.href) { PayBanner(service: pay) } }
                    ForEach(ServiceGroup.allCases) { group in
                        let members = services.filter { $0.id != pay?.id && $0.place == group }
                        let hasStickers = group == .communication && settings.config.features.stickers
                        let hasWallet = group == .finance && wallet.isShown(settings.config)
                        let hasDiro = group == .finance && pay != nil
                        if !members.isEmpty || hasStickers || hasWallet || hasDiro {
                            VStack(alignment: .leading, spacing: Space.xs) {
                                SectionTitle(group.title)
                                if hasWallet {
                                    NavigationLink(value: Place.wallet) {
                                        ServiceRow(sticker: "wallet", name: "Wallet".translated, text: "Keep, send and swap your own crypto".translated, opensWeb: false)
                                    }
                                    .buttonStyle(RowButton())
                                }
                                if hasDiro {
                                    Button { diro.open() } label: {
                                        ServiceRow(sticker: "bank", name: "Diro", text: "Send money and manage your card in the Diro app".translated, opensWeb: true)
                                    }
                                    .buttonStyle(RowButton())
                                }
                                ForEach(members) { service in
                                    PathLink(href: service.href) {
                                        ServiceRow(sticker: service.sticker, name: service.name, text: service.line, opensWeb: Place(path: service.href) == nil)
                                    }
                                }
                                if hasStickers {
                                    NavigationLink(value: Place.stickers) {
                                        ServiceRow(sticker: "like", name: "Stickers".translated, text: "The Diraco pack, to share with friends".translated, opensWeb: false)
                                    }
                                    .buttonStyle(RowButton())
                                }
                            }
                        }
                    }
                    preferences
                    links
                }
                .padding(.horizontal, gutter)
                .padding(.vertical, Space.m)
            }
            .sky()
            .navigationTitle(title)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AccountButton() } }
            .places()
        }
        .miniPlayer()
        .webPage($webPage)
        .diroShortcut($diro)
        .sheet(isPresented: $showsAccount) { AccountView() }
    }

    private var canLogIn: Bool { settings.config.features.login }

    private var accountRow: some View {
        Button { showsAccount = true } label: {
            HStack(spacing: Space.l) {
                Avatar(person: account.person, size: 56)
                VStack(alignment: .leading, spacing: 3) {
                    Text(account.person?.name ?? (canLogIn ? "Log in" : "Your account").translated).textStyle(.row).foregroundStyle(Color.ink)
                    Text(account.person.map { "@\($0.username)" } ?? (canLogIn ? "Keep your saved stories and watchlist" : "Logging in isn't available yet").translated)
                        .textStyle(.meta)
                        .foregroundStyle(Color.muted)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                Chevron()
            }
        }
        .buttonStyle(RowButton())
    }

    private var preferences: some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            SectionTitle("Settings")
            HStack {
                Text("Appearance").textStyle(.text).foregroundStyle(Color.ink)
                Spacer()
                Picker("Appearance", selection: $appearance) {
                    ForEach(Appearance.allCases) { Text($0.title).tag($0) }
                }
                .tint(Color.muted)
            }
            .frame(minHeight: 52)
            .overlay(alignment: .bottom) { Hairline() }
            Button {
                if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
            } label: {
                HStack(spacing: Space.s) {
                    Text("Language").textStyle(.text).foregroundStyle(Color.ink)
                    Spacer()
                    Text(isArabicApp ? "العربية" : "English").textStyle(.text).foregroundStyle(Color.muted)
                    Chevron()
                }
                .frame(minHeight: 52)
            }
            .buttonStyle(RowButton())
        }
    }

    private var links: some View {
        HStack(spacing: Space.xl) {
            Button("About") { webPage = WebPage(url: API.page("/about")) }
            Button("Privacy") { webPage = WebPage(url: API.page("/privacy")) }
            Button("Contact") { webPage = WebPage(url: API.page("/contact")) }
        }
        .textStyle(.meta)
        .foregroundStyle(Color.muted)
        .frame(maxWidth: .infinity, minHeight: 44)
    }
}

enum Appearance: String, CaseIterable, Identifiable {
    case system, light, dark

    var id: String { rawValue }
    var title: LocalizedStringKey {
        switch self {
        case .system: "Same as iPhone"
        case .light: "Light"
        case .dark: "Dark"
        }
    }
    var scheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}

extension ServiceGroup {
    var title: LocalizedStringKey {
        switch self {
        case .finance: "Finance"
        case .entertainment: "Entertainment"
        case .reading: "Reading"
        case .communication: "Communication"
        case .lifestyle: "Lifestyle"
        }
    }
}

private struct ServiceRow: View {
    let sticker: String
    let name: String
    let text: String?
    let opensWeb: Bool

    var body: some View {
        HStack(spacing: Space.l) {
            Sticker(name: sticker, size: 46)
            VStack(alignment: .leading, spacing: 2) {
                Text(name).textStyle(.row).foregroundStyle(Color.ink)
                if let text { Text(text).textStyle(.meta).foregroundStyle(Color.muted) }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            // A page of the website opens over the app; the rest is a screen of the app.
            if opensWeb {
                Image(systemName: "arrow.up.forward").font(.footnote.weight(.semibold)).foregroundStyle(Color.muted.opacity(0.7)).accessibilityHidden(true)
            } else {
                Chevron()
            }
        }
        .frame(minHeight: 68)
    }
}

/// Diraco Pay in its own colours, on top of the services.
private struct PayBanner: View {
    let service: AppConfig.Tile

    var body: some View {
        HStack(spacing: Space.l) {
            VStack(alignment: .leading, spacing: Space.xs) {
                Text(service.name).textStyle(.section).foregroundStyle(.white)
                if let line = service.line { Text(line).textStyle(.meta).foregroundStyle(Color.payText) }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            PayCard().frame(width: 104).textStyle(.meta)
        }
        .padding(20)
        .background(Color.payNavy, in: RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
    }
}
