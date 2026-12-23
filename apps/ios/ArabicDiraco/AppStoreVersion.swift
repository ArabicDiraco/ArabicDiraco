import Foundation

/// The version for the App Store leaves out what Apple doesn't accept yet. The Release build sets `APP_STORE`; a build from
/// Xcode on your own iPhone (Debug) has everything. What each part needs before it can come back: `apps/ios/APP_STORE.md`.
enum AppStoreVersion {
    #if APP_STORE
    static let isOn = true
    #else
    static let isOn = false
    #endif

    /// Services that would be turned down: a page about an app that can't be installed yet, and chat without reporting and blocking.
    static func allows(_ service: AppConfig.Tile, payAppUrl: String?) -> Bool {
        guard isOn else { return true }
        if Place(path: service.href) == .pay { return payAppUrl != nil }
        return !service.href.lowercased().hasPrefix("/messages")
    }
}

#if APP_STORE
// The wallet only has test coins, so its code isn't in this version. These stand in for it, and show nothing.
import Observation
import SwiftUI

@MainActor
@Observable
final class Wallet {
    let address: String? = nil
    func isShown(_ config: AppConfig) -> Bool { false }
}

struct Coin: Hashable { let symbol: String }

enum Networks {
    static let isRealMoney = false
    static func tradable(marketName: String) -> Coin? { nil }
}

struct WalletView: View { var body: some View { EmptyView() } }
struct EarnView: View { var body: some View { EmptyView() } }

struct SwapEntry: View {
    let coin: Coin
    var body: some View { EmptyView() }
}
#endif
