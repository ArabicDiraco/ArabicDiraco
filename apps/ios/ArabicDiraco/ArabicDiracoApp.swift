import SwiftUI

@main
struct ArabicDiracoApp: App {
    @State private var settings = AppSettings()
    @State private var account = Account()
    @State private var saved = SavedStories()
    @State private var watchlist = Watchlist()
    @State private var player = Player()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(settings)
                .environment(account)
                .environment(saved)
                .environment(watchlist)
                .environment(player)
                .tint(Color(hexText: settings.config.accentColor))
                .preferredColorScheme(.light)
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
            FullNote(sticker: "yalla", title: "Time for an update", text: "This version of Arabic Diraco no longer works.", button: "Open the App Store") {
                openURL(url)
            }
        } else {
            #if DEBUG
            if let shot = Shot.name {
                TabView(selection: .constant(Shot.tab(shot))) { tabs(config) }
            } else {
                TabView { tabs(config) }.shrinksTabBarOnScroll()
            }
            #else
            TabView { tabs(config) }.shrinksTabBarOnScroll()
            #endif
        }
    }

    private func tabs(_ config: AppConfig) -> some View {
        ForEach(config.tabs.filter(\.visible)) { tab in
            page(tab).tabItem { Label(tab.label, systemImage: icon(tab.key)) }.tag(tab.key)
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
        case "listen": ListenView(title: tab.label)
        case "markets": MarketsView(title: tab.label)
        case "saved": SavedView(title: tab.label)
        case "more": MoreView(title: tab.label)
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
    let title: String
    let text: String
    let button: String
    let action: () -> Void

    var body: some View {
        VStack(spacing: 10) {
            Sticker(name: sticker, size: 148)
            Text(title).font(.heading(27, relativeTo: .title)).foregroundStyle(Color.ink)
            Text(text).foregroundStyle(Color.muted)
            Button(button, action: action).buttonStyle(InkButton()).padding(.top, 14)
        }
        .multilineTextAlignment(.center)
        .padding(40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.white)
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
