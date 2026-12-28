import Foundation
import Observation

// What administrators set in the site's admin ("iPhone app"). Matches `MobileAppModel.cs` in the API.

/// Is the app itself shown in Arabic?
let isArabicApp = Bundle.main.preferredLocalizations.first?.hasPrefix("ar") ?? false

/// Headings of the More tab, in their order.
enum ServiceGroup: String, CaseIterable, Identifiable {
    case finance, entertainment, reading, communication, lifestyle
    var id: String { rawValue }
}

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
        /// These three came later; settings kept on the phone or saved before that don't have them.
        var group: String?
        var text: String?
        var textArabic: String?

        var name: String { isArabicApp ? arabic ?? label : label }
        var line: String? { (isArabicApp ? textArabic ?? usual?.textArabic : text ?? usual?.text).flatMap { $0.isEmpty ? nil : $0 } }
        /// The heading of the More tab it stands under.
        var place: ServiceGroup { (group ?? usual?.group).flatMap(ServiceGroup.init) ?? .lifestyle }

        /// The same service in the standard settings.
        private var usual: Tile? { AppConfig.standard.tiles.first { $0.href == href } }
    }

    struct Features: Codable, Equatable {
        var login = true
        var radio = true
        var podcasts = true
        var stocks = true
        var crypto = true
        var stickers = true
        /// Came later: settings from before don't have it. Missing means on.
        var wallet: Bool?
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

    private static func tile(
        _ id: String, _ label: String, _ arabic: String, _ sticker: String, _ href: String,
        _ group: ServiceGroup, _ text: String, _ textArabic: String
    ) -> Tile {
        Tile(id: id, label: label, arabic: arabic, sticker: sticker, href: href, visible: true, group: group.rawValue, text: text, textArabic: textArabic)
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
            tile("tv", "TV", "تلفزيون", "tv", "/tv", .entertainment, "Watch Diraco TV", "شاهد تلفزيون درعكو"),
            tile("books", "Books", "كتب", "books", "/books", .reading, "Books to read online", "كتب للقراءة"),
            tile("audio", "Audio", "صوتيات", "oud", "/audio", .entertainment, "Music and recordings", "موسيقى وتسجيلات"),
            tile("messages", "Messages", "رسائل", "hello", "/messages", .communication, "Chat with other members", "تحدّث مع الأعضاء"),
            tile("banking", "Diraco Pay", "درعكو باي", "bank", "/Banking", .finance, "Accounts, cards and transfers", "حسابات وبطاقات وتحويلات"),
            tile("homenet", "HomeNet", "هوم نت", "home", "/homenet", .lifestyle, "Homes to buy and rent", "منازل للبيع والإيجار"),
            tile("meetings", "Meetings", "لقاءات", "meetings", "/meetings", .lifestyle, "Events in and around Dubai", "فعاليات في دبي وحولها"),
            tile("creators", "Creators", "صنّاع المحتوى", "creators", "/creators", .communication, "The people who make Diraco", "من يصنعون درعكو")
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
