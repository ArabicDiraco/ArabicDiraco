import Foundation
import Observation

/// Stories kept on this phone.
@MainActor
@Observable
final class SavedStories {
    private(set) var stories: [Story] = []
    private let key = "savedStories"

    init() {
        if let data = UserDefaults.standard.data(forKey: key),
           let kept = try? API.decoder.decode([Story].self, from: data) {
            stories = kept
        }
    }

    func contains(_ story: Story) -> Bool {
        stories.contains { $0.id == story.id }
    }

    func toggle(_ story: Story) {
        if contains(story) {
            stories.removeAll { $0.id == story.id }
        } else {
            stories.insert(story, at: 0)
        }
        if let data = try? API.encoder.encode(stories) {
            UserDefaults.standard.set(data, forKey: key)
        }
    }
}
