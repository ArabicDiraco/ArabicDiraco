import Foundation
import Observation

// What administrators set in the site's admin ("iPhone app"). Matches `MobileAppModel.cs` in the API.

struct AppConfig: Codable, Equatable {
    struct Item: Codable, Equatable, Identifiable {
        let key: String
        let label: String
        let visible: Bool
        var id: String { key }
    }

    struct Tile: Codable, Equatable, Identifiable {
        let id: String
        let label: String
        let arabic: String?
        let sticker: String
        let href: String
        let visible: Bool
    }

    struct Features: Codable, Equatable {
        var login = true
        var radio = true
        var podcasts = true
        var stocks = true
        var crypto = true
        var stickers = true
    }

    struct Notice: Codable, Equatable {
        let visible: Bool
        let text: String
        let href: String?
    }

    struct Maintenance: Codable, Equatable {
        let on: Bool
        let message: String
    }

    let tabs: [Item]
    let sections: [Item]
    let tiles: [Tile]
    let features: Features
    let notice: Notice
    let maintenance: Maintenance
    let accentColor: String
    let minimumVersion: String?
    let updateUrl: String?
    let payAppUrl: String?

    /// Used until the first answer of the website. The same as the default in the API.
    static let standard = AppConfig(
        tabs: ["news", "listen", "markets", "saved", "more"].map { Item(key: $0, label: $0.capitalized, visible: true) },
        sections: ["all", "world", "business", "technology", "science", "culture", "opinion"].map { Item(key: $0, label: $0.capitalized, visible: true) },
        tiles: [
            Tile(id: "tv", label: "TV", arabic: "تلفزيون", sticker: "tv", href: "/tv", visible: true),
            Tile(id: "books", label: "Books", arabic: "كتب", sticker: "books", href: "/books", visible: true),
            Tile(id: "audio", label: "Audio", arabic: "صوتيات", sticker: "oud", href: "/audio", visible: true),
            Tile(id: "messages", label: "Messages", arabic: "رسائل", sticker: "hello", href: "/messages", visible: true),
            Tile(id: "banking", label: "Diraco Pay", arabic: "درعكو باي", sticker: "bank", href: "/Banking", visible: true),
            Tile(id: "homenet", label: "HomeNet", arabic: "هوم نت", sticker: "home", href: "/homenet", visible: true),
            Tile(id: "meetings", label: "Meetings", arabic: "لقاءات", sticker: "meetings", href: "/meetings", visible: true),
            Tile(id: "creators", label: "Creators", arabic: "صنّاع المحتوى", sticker: "creators", href: "/creators", visible: true)
        ],
        features: Features(),
        notice: Notice(visible: false, text: "", href: nil),
        maintenance: Maintenance(on: false, message: ""),
        accentColor: "#121417",
        minimumVersion: nil,
        updateUrl: nil,
        payAppUrl: nil
    )
}

@MainActor
@Observable
final class AppSettings {
    private(set) var config = API.keptConfig() ?? .standard

    func load() async {
        if let fresh = try? await API.config(), fresh != config { config = fresh }
    }

    var needsUpdate: Bool {
        guard let minimum = config.minimumVersion, config.updateUrl != nil,
              let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
        else { return false }
        return isVersion(version, olderThan: minimum)
    }
}

/// 1.2 and 1.2.0 are the same version; 1.10 is newer than 1.9.
func isVersion(_ version: String, olderThan minimum: String) -> Bool {
    let parts = [version, minimum].map { $0.split(separator: ".").map { Int($0) ?? 0 } }
    for index in 0..<max(parts[0].count, parts[1].count) {
        let mine = index < parts[0].count ? parts[0][index] : 0
        let needed = index < parts[1].count ? parts[1][index] : 0
        if mine != needed { return mine < needed }
    }
    return false
}
