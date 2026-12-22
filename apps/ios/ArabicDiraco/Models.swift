import Foundation

// These match `apps/web/src/lib/server/appFeed.ts`.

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
    let ticker: String
    let name: String
    let image: String?
    let price: Double?
    let change: Double?
    let spark: [Double]
    let path: String
}

struct Markets: Codable {
    let asOf: String?
    let indices: [Asset]
    let stocks: [Asset]
    let coins: [Asset]
}

enum NewsSection: String, CaseIterable, Identifiable {
    case all = ""
    case world, business, technology, science, culture, opinion

    var id: String { rawValue }
    var name: String { self == .all ? "All" : rawValue.capitalized }
}
