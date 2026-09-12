import Foundation

public struct W1ApiError: Error, Decodable {
    public let code: String
    public let message: String
    public let requestId: String?
}

public struct Article: Codable, Identifiable {
    public let id: String
    public let title: String
    public let slug: String
    public let summary: String?
    public let publishedAtUtc: String
}

public struct Podcast: Codable, Identifiable {
    public let id: String
    public let title: String
    public let slug: String
    public let description: String?
    public let subscriberCount: Int
}

public class W1Client {
    public let baseUrl: URL
    public var apiKey: String?
    public var accessToken: String?

    public init(baseUrl: URL = URL(string: "https://api.w1.com")!, apiKey: String? = nil, accessToken: String? = nil) {
        self.baseUrl = baseUrl
        self.apiKey = apiKey
        self.accessToken = accessToken
    }

    public func fetchArticles(page: Int = 1, pageSize: Int = 20) async throws -> [Article] {
        var components = URLComponents(url: baseUrl.appendingPathComponent("api/v1/news"), resolvingAgainstBaseURL: false)!
        components.queryItems = [
            URLQueryItem(name: "page", value: String(page)),
            URLQueryItem(name: "pageSize", value: String(pageSize))
        ]

        var request = URLRequest(url: components.url!)
        if let key = apiKey {
            request.setValue(key, forHTTPHeaderField: "X-API-Key")
        } else if let token = accessToken {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }

        let (data, response) = try await URLSession.shared.data(for: request)
        guard let httpResponse = response as? HTTPURLResponse, (200...299).contains(httpResponse.statusCode) else {
            throw try? JSONDecoder().decode(W1ApiError.self, from: data) ?? W1ApiError(code: "UNKNOWN", message: "Network error", requestId: nil)
        }

        struct ItemsResponse: Decodable {
            let items: [Article]
        }
        let decoded = try JSONDecoder().decode(ItemsResponse.self, from: data)
        return decoded.items
    }
}
