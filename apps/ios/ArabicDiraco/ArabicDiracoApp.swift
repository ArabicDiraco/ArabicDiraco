import SwiftUI

@main
struct ArabicDiracoApp: App {
    @State private var settings = AppSettings()
    @State private var account = Account()
    @State private var saved = SavedStories()
    @State private var watchlist = Watchlist()
    @State private var player = Player()
    @State private var wallet = Wallet()
    @AppStorage("appearance") private var appearance = Appearance.system

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(settings)
                .environment(account)
                .environment(saved)
                .environment(watchlist)
                .environment(player)
                .environment(wallet)
                .tint(Color.accent(settings.config.accentColor))
                .preferredColorScheme(appearance.scheme)
        }
    }
}

struct RootView: View {
    @Environment(AppSettings.self) private var settings
    @Environment(Account.self) private var account
    @Environment(SavedStories.self) private var saved
    @Environment(Watchlist.self) private var watchlist
    @Environment(\.scenePhase) private var phase
    @Environment(\.openURL) private var openURL

    private struct SyncKey: Equatable {
        let token: String?
        let changes: Int
        let isActive: Bool
    }
    /// The open tab. Nil until somebody chooses one.
    @State private var tab: String?

    var body: some View {
        content
            .task(id: phase) {
                guard phase == .active else { return }
                await settings.load()
                await account.refresh()
            }
            // A new change stops the running sync and starts one that includes it.
            .task(id: SyncKey(token: account.token, changes: saved.changes, isActive: phase == .active)) {
                if phase == .active, let token = account.token { await saved.sync(token) }
            }
            .task(id: account.token) {
                if let token = account.token { await watchlist.load(token) }
            }
    }

    @ViewBuilder private var content: some View {
        let config = settings.config
        if config.maintenance.on {
            FullNote(sticker: "sleepy", title: "Back soon", text: config.maintenance.message, button: "Try again") {
                Task { await settings.load() }
            }
        } else if settings.needsUpdate, let url = config.updateUrl.flatMap({ URL(string: $0) }) {
            FullNote(sticker: "yalla", title: "Time for an update", text: "This version of Arabic Diraco no longer works.".translated, button: "Open the App Store") {
                openURL(url)
            }
        } else {
            #if DEBUG
            if let shot = Shot.name {
                TabView(selection: .constant(Shot.tab(shot))) { tabs(config) }
            } else {
                TabView(selection: selection(config)) { tabs(config) }.shrinksTabBarOnScroll()
            }
            #else
            TabView(selection: selection(config)) { tabs(config) }.shrinksTabBarOnScroll()
            #endif
        }
    }

    private func selection(_ config: AppConfig) -> Binding<String> {
        Binding(get: { tab ?? config.tabs.first(where: \.visible)?.key ?? "news" }, set: { tab = $0 })
    }

    private func tabs(_ config: AppConfig) -> some View {
        ForEach(config.tabs.filter(\.visible)) { tab in
            page(tab).environment(\.openTab) { self.tab = $0 }.tabItem { Label(tab.label.translated, systemImage: icon(tab.key)) }.tag(tab.key)
        }
    }

    @ViewBuilder private func page(_ tab: AppConfig.Item) -> some View {
        #if DEBUG
        if let shot = Shot.name, shot != tab.key, Shot.tab(shot) == tab.key { Shot.screen(shot) } else { screen(tab) }
        #else
        screen(tab)
        #endif
    }

    @ViewBuilder private func screen(_ tab: AppConfig.Item) -> some View {
        switch tab.key {
        case "listen": ListenView(title: tab.label.translated)
        case "markets": MarketsView(title: tab.label.translated)
        case "saved": SavedView(title: tab.label.translated)
        case "more": MoreView(title: tab.label.translated)
        default: NewsView()
        }
    }

    private func icon(_ key: String) -> String {
        switch key {
        case "listen": "headphones"
        case "markets": "chart.xyaxis.line"
        case "saved": "bookmark"
        case "more": "square.grid.2x2"
        default: "newspaper"
        }
    }
}

private struct FullNote: View {
    let sticker: String
    let title: LocalizedStringKey
    let text: String
    let button: LocalizedStringKey
    let action: () -> Void

    var body: some View {
        VStack(spacing: Space.s) {
            Sticker(name: sticker, size: 148)
            Text(title).textStyle(.title).foregroundStyle(Color.ink)
            Text(text).textStyle(.text).foregroundStyle(Color.muted)
            Button(button, action: action).buttonStyle(PrimaryButton()).padding(.top, Space.m)
        }
        .multilineTextAlignment(.center)
        .padding(Space.xxl)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .paper()
    }
}

private extension View {
    /// iOS 26 draws the tab bar as floating glass by itself; this also makes it shrink while reading.
    @ViewBuilder func shrinksTabBarOnScroll() -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            tabBarMinimizeBehavior(.onScrollDown)
        } else {
            self
        }
        #else
        self
        #endif
    }
}
