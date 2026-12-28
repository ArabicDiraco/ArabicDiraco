#if DEBUG
import SwiftUI

/// Opens one screen straight away, for `apps/ios/screenshots.sh`: launch the app with `-shot stock`.
/// The screens are the real ones with real content. This is not in the App Store version.
enum Shot {
    static let name = UserDefaults.standard.string(forKey: "shot")

    /// The tab the screen belongs to.
    static func tab(_ name: String) -> String {
        switch name {
        case "stock", "coin": "markets"
        case "pay", "stickers", "wallet": "more"
        case "story": "news"
        default: name
        }
    }

    /// Screens that open from a tab. The tabs show themselves.
    @ViewBuilder static func screen(_ name: String) -> some View {
        switch name {
        case "stock": NavigationStack { AssetView(kind: "stock", symbol: "AAPL").places() }
        case "coin": NavigationStack { AssetView(kind: "crypto", symbol: "bitcoin").places() }
        case "pay": NavigationStack { PayView().places() }
        case "stickers": NavigationStack { StickersView().places() }
        case "wallet": NavigationStack { WalletView().places() }
        case "story": FirstStory()
        default: EmptyView()
        }
    }

    private struct FirstStory: View {
        @State private var story: Story?

        var body: some View {
            NavigationStack {
                Group {
                    if let story { StoryView(story: story) } else { ProgressView() }
                }
                .places()
            }
            .task { story = try? await API.news().stories.first { $0.image != nil } }
        }
    }
}
#endif
