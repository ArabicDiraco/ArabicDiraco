import Foundation

/// Talks to the website's /api/app. The site's own server holds the keys, database and
/// Redis cache; nothing of that is in the app.
enum API {
    static let site: URL = {
        let text = Bundle.main.object(forInfoDictionaryKey: "SiteURL") as? String
        return text.flatMap { URL(string: $0) } ?? URL(string: "https://arabicdiraco.netlify.app")!
    }()

    struct Failure: Error {}
    /// The login has ended.
    struct LoggedOut: Error {}
    struct NotFound: Error {}

    static func page(_ path: String) -> URL {
        URL(string: path, relativeTo: site)?.absoluteURL ?? site
    }

    static func image(_ text: String?) -> URL? {
        guard let text, !text.isEmpty else { return nil }
        return URL(string: text, relativeTo: site)?.absoluteURL
    }

    static func news(section: String = "all", query: String = "", stock: String? = nil, page: Int = 1) async throws -> StoryPage {
        var items = [URLQueryItem(name: "page", value: String(page))]
        if section != "all" { items.append(URLQueryItem(name: "section", value: section)) }
        if !query.isEmpty { items.append(URLQueryItem(name: "q", value: query)) }
        if let stock { items.append(URLQueryItem(name: "stock", value: stock)) }
        return try await get(["news"], items, keep: query.isEmpty && page == 1)
    }

    static func story(_ slug: String) async throws -> StoryDetail { try await get(["article", slug]) }
    static func listening() async throws -> Listening { try await get(["listen"], keep: true) }
    static func podcast(_ slug: String) async throws -> PodcastDetail { try await get(["podcasts", slug]) }
    static func markets() async throws -> Markets { try await get(["markets"], keep: true) }

    static func assets(kind: String, query: String) async throws -> [Asset] {
        let list: AssetList = try await get([kind == "stock" ? "stocks" : "crypto"], [URLQueryItem(name: "q", value: query)])
        return list.rows
    }

    static func asset(kind: String, symbol: String, range: String?) async throws -> AssetPage {
        try await get([kind == "stock" ? "stocks" : "crypto", symbol], range.map { [URLQueryItem(name: "range", value: $0)] } ?? [])
    }

    // MARK: TV, books and meetings

    static func channels() async throws -> [Channel] {
        let list: ChannelList = try await get(["tv"], keep: true)
        return list.channels
    }

    static func channel(_ id: String) async throws -> ChannelPage { try await get(["tv", id]) }

    static func books() async throws -> [Book] {
        let list: BookList = try await get(["books"], keep: true)
        return list.books
    }

    static func book(_ slug: String) async throws -> BookPage { try await get(["books", slug], keep: true) }

    /// Kept on the phone, so a chapter that was opened before can be read without a connection.
    static func chapter(_ position: Int, of slug: String) async throws -> ChapterPage {
        try await get(["books", slug, String(position)], keep: true)
    }

    static func meetings() async throws -> [Meeting] {
        let list: MeetingList = try await get(["meetings"], keep: true)
        return list.meetings
    }

    static func meeting(_ id: String) async throws -> Meeting {
        let page: MeetingPage = try await get(["meetings", id], keep: true)
        return page.meeting
    }

    // MARK: Settings

    static func config() async throws -> AppConfig { try await get(["config"], keep: true) }

    /// The last settings, to start with before the website answers.
    static func keptConfig() -> AppConfig? {
        guard let data = try? Data(contentsOf: cacheFile(for: address(["config"]))) else { return nil }
        return try? decoder.decode(AppConfig.self, from: data)
    }

    // MARK: The person who is logged in

    private struct Me: Codable { let user: Person }
    private struct Stories: Codable { let stories: [Story] }
    private struct LoginBody: Encodable { let code: String, verifier: String }
    private struct SavedBody: Encodable { let path: String, saved: Bool }
    private struct WatchBody: Encodable { let kind: String, symbol: String, name: String, watched: Bool }

    static func logIn(code: String, verifier: String) async throws -> LoginAnswer {
        try decoder.decode(LoginAnswer.self, from: try await send(["session"], body: LoginBody(code: code, verifier: verifier)))
    }

    static func me(_ token: String) async throws -> Person {
        try decoder.decode(Me.self, from: try await send(["me"], token: token)).user
    }

    /// Deletes the account on the website, with everything it keeps about the person.
    static func deleteAccount(_ token: String) async throws { _ = try await send(["me"], method: "DELETE", token: token) }

    static func saved(_ token: String) async throws -> [Story] {
        try decoder.decode(Stories.self, from: try await send(["saved"], token: token)).stories
    }

    static func setSaved(_ path: String, _ saved: Bool, _ token: String) async throws {
        _ = try await send(["saved"], token: token, body: SavedBody(path: path, saved: saved))
    }

    static func watchlist(_ token: String) async throws -> [Asset] {
        try decoder.decode(AssetList.self, from: try await send(["watchlist"], token: token)).rows
    }

    static func setWatched(_ asset: Asset, _ watched: Bool, _ token: String) async throws {
        _ = try await send(["watchlist"], token: token, body: WatchBody(kind: asset.kind, symbol: asset.symbol, name: asset.name, watched: watched))
    }

    /// The person's accounts, cards and payment links at Diraco Pay, to look at.
    static func bank(_ token: String, customer: String?) async throws -> Bank {
        try decoder.decode(Bank.self, from: try await send(["bank"], query: customer.map { [URLQueryItem(name: "customer", value: $0)] } ?? [], token: token))
    }

    static func bankAccount(_ id: String, customer: String, page: Int, _ token: String) async throws -> BankAccountPage {
        let query = [URLQueryItem(name: "customer", value: customer), URLQueryItem(name: "page", value: String(page))]
        return try decoder.decode(BankAccountPage.self, from: try await send(["bank", "accounts", id], query: query, token: token))
    }

    /// Personal requests: never kept on the phone. With a body it is a POST.
    private static func send(_ path: [String], query: [URLQueryItem] = [], method: String? = nil, token: String? = nil, body: (any Encodable)? = nil) async throws -> Data {
        let url = query.isEmpty ? address(path) : address(path).appending(queryItems: query)
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        if let method { request.httpMethod = method }
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body {
            request.httpMethod = "POST"
            request.httpBody = try JSONEncoder().encode(body)
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        switch (response as? HTTPURLResponse)?.statusCode {
        case 200: return data
        case 401: throw LoggedOut()
        case 404: throw NotFound()
        default: throw Failure()
        }
    }

    private static func address(_ path: [String]) -> URL {
        path.reduce(site.appending(path: "api").appending(path: "app")) { $0.appending(path: $1) }
    }

    /// `keep` stores the last good answer, shown when the phone is offline or the site is down.
    private static func get<T: Decodable>(_ path: [String], _ query: [URLQueryItem] = [], keep: Bool = false) async throws -> T {
        var url = address(path)
        if !query.isEmpty { url.append(queryItems: query) }
        let file = keep ? cacheFile(for: url) : nil

        do {
            let (data, response) = try await URLSession.shared.data(for: URLRequest(url: url, timeoutInterval: 20))
            let status = (response as? HTTPURLResponse)?.statusCode
            if status == 404 { throw NotFound() }
            guard status == 200 else { throw Failure() }
            let value = try decoder.decode(T.self, from: data)
            if let file { try? data.write(to: file, options: .atomic) }
            return value
        } catch {
            guard !isCancelled(error), let file, let data = try? Data(contentsOf: file) else { throw error }
            return try decoder.decode(T.self, from: data)
        }
    }

    private static func cacheFile(for url: URL) -> URL {
        let name = (url.path() + "-" + (url.query() ?? ""))
            .map { $0.isLetter || $0.isNumber ? String($0) : "-" }
            .joined()
        return URL.cachesDirectory.appending(path: name + ".json")
    }

    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let text = try decoder.singleValueContainer().decode(String.self)
            let style = Date.ISO8601FormatStyle(includingFractionalSeconds: true)
            return try style.parse(text)
        }
        return decoder
    }()

    static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .custom { date, encoder in
            var container = encoder.singleValueContainer()
            try container.encode(date.formatted(Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
        }
        return encoder
    }()
}

/// Cancelling a load (leaving a page, pulling twice) is not a failure to show.
func isCancelled(_ error: Error) -> Bool {
    error is CancellationError || (error as? URLError)?.code == .cancelled
}

enum LoadState<Value> {
    case loading
    case loaded(Value)
    case failed
}
