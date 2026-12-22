import Foundation

/// Talks to the website's /api/app. The site's own server holds the keys, database and
/// Redis cache; nothing of that is in the app.
enum API {
    static let site: URL = {
        let text = Bundle.main.object(forInfoDictionaryKey: "SiteURL") as? String
        return text.flatMap { URL(string: $0) } ?? URL(string: "https://arabicdiraco.netlify.app")!
    }()

    struct Failure: Error {}

    static func page(_ path: String) -> URL {
        URL(string: path, relativeTo: site)?.absoluteURL ?? site
    }

    static func image(_ text: String?) -> URL? {
        guard let text, !text.isEmpty else { return nil }
        return URL(string: text, relativeTo: site)?.absoluteURL
    }

    static func news(section: NewsSection = .all, query: String = "", page: Int = 1) async throws -> StoryPage {
        var items = [URLQueryItem(name: "page", value: String(page))]
        if section != .all { items.append(URLQueryItem(name: "section", value: section.rawValue)) }
        if !query.isEmpty { items.append(URLQueryItem(name: "q", value: query)) }
        return try await get(["news"], items, keep: query.isEmpty && page == 1)
    }

    static func story(_ slug: String) async throws -> StoryDetail { try await get(["article", slug]) }
    static func listening() async throws -> Listening { try await get(["listen"], keep: true) }
    static func podcast(_ slug: String) async throws -> PodcastDetail { try await get(["podcasts", slug]) }
    static func markets() async throws -> Markets { try await get(["markets"], keep: true) }

    /// `keep` stores the last good answer, shown when the phone is offline or the site is down.
    private static func get<T: Decodable>(_ path: [String], _ query: [URLQueryItem] = [], keep: Bool = false) async throws -> T {
        var url = site.appending(path: "api").appending(path: "app")
        for part in path { url.append(path: part) }
        if !query.isEmpty { url.append(queryItems: query) }
        let file = keep ? cacheFile(for: url) : nil

        do {
            let (data, response) = try await URLSession.shared.data(for: URLRequest(url: url, timeoutInterval: 20))
            guard let http = response as? HTTPURLResponse, http.statusCode == 200 else { throw Failure() }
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
