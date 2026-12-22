import Foundation

// These match `appFeed.ts` and `appMarkets.ts` in `apps/web/src/lib/server`.

struct Story: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let summary: String?
    let image: String?
    let section: String
    let source: String
    let publishedAt: Date
    let breaking: Bool
    /// Set for Diraco's own stories.
    let slug: String?
    /// Set for outside stories, which are read at the publisher.
    let sourceUrl: String?
    let path: String
}

struct StoryPage: Codable {
    let stories: [Story]
    let hasMore: Bool
}

struct StoryBlock: Codable, Hashable {
    let kind: String
    let text: String
}

struct StoryDetail: Codable {
    let story: Story
    let minutes: Int?
    let blocks: [StoryBlock]
}

struct Station: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let genre: String?
    let program: String?
    let image: String?
    let live: Bool
    let streamUrl: String?
}

struct Podcast: Codable, Identifiable, Hashable {
    let id: String
    let slug: String
    let title: String
    let author: String
    let summary: String?
    let category: String?
    let image: String?
    let episodes: Int
}

struct Episode: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let summary: String?
    let image: String?
    let seconds: Int
    let publishedAt: Date
    let streamUrl: String?
}

struct Listening: Codable {
    let stations: [Station]
    let podcasts: [Podcast]
}

struct PodcastDetail: Codable {
    let podcast: Podcast
    let episodes: [Episode]
}

struct Asset: Codable, Identifiable, Hashable {
    let id: String
    /// "stock" or "crypto".
    let kind: String
    /// Ticker of a stock, the provider's name of a coin.
    let symbol: String
    let ticker: String
    let name: String
    let image: String?
    let price: Double?
    let change: Double?
    let spark: [Double]
    let sector: String?
    let path: String

    var place: Place { .asset(kind: kind, symbol: symbol) }
}

struct AssetList: Codable {
    let rows: [Asset]
}

struct Figure: Codable, Hashable, Identifiable {
    let label: String
    let value: String
    var id: String { label }
}

struct PricePoint: Codable, Hashable, Identifiable {
    /// Milliseconds since 1970.
    let t: Double
    let price: Double
    var id: Double { t }
    var date: Date { Date(timeIntervalSince1970: t / 1000) }
}

struct PriceHistory: Codable {
    let ranges: [String]
    let range: String
    let points: [PricePoint]
    let rangeChange: Double?
}

struct AssetPage: Codable {
    let asset: Asset
    let line: String
    let changeText: String?
    let note: String
    let chart: PriceHistory
    let figures: [Figure]
    let about: String?
    let facts: [Figure]
    let website: String?
    let newsQuery: String
    let source: String
}

struct Markets: Codable {
    let asOf: String?
    let indices: [Asset]
    let stocks: [Asset]
    let coins: [Asset]
}
