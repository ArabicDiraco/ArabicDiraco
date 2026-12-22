import SwiftUI

@main
struct ArabicDiracoApp: App {
    @State private var saved = SavedStories()
    @State private var player = Player()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(saved)
                .environment(player)
                .tint(Color.ink)
                .preferredColorScheme(.light)
        }
    }
}

struct RootView: View {
    var body: some View {
        TabView {
            NewsView()
                .tabItem { Label("News", systemImage: "newspaper") }
            ListenView()
                .tabItem { Label("Listen", systemImage: "headphones") }
            MarketsView()
                .tabItem { Label("Markets", systemImage: "chart.xyaxis.line") }
            SavedView()
                .tabItem { Label("Saved", systemImage: "bookmark") }
            MoreView()
                .tabItem { Label("More", systemImage: "square.grid.2x2") }
        }
        .shrinksTabBarOnScroll()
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
